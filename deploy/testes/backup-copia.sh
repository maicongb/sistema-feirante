#!/bin/sh
# SEG-09: a cópia do backup para fora do servidor sai sempre criptografada, e nenhum backup entra no git.
# Não precisa de Docker: um "docker" falso no PATH faz o papel do pg_dump e do pg_restore. Precisa do gpg.
# Uso: deploy/testes/backup-copia.sh
set -eu
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
falhas=0
ok() { echo "  ok   $1"; }
falha() { echo "  FALHA $1" >&2; falhas=$((falhas + 1)); }

# Docker falso: "pg_dump" devolve um conteúdo conhecido (com um telefone, como um dump de verdade teria);
# "pg_restore --list" só lê a entrada e aceita.
mkdir -p "$DIR/bin"
cat > "$DIR/bin/docker" <<'FIM'
#!/bin/sh
case "$*" in
  *pg_dump*) printf 'DUMP-DE-TESTE telefone 5561987654321\n' ;;
  *pg_restore*) cat > /dev/null ;;
  *) echo "docker falso: comando inesperado: $*" >&2; exit 1 ;;
esac
FIM
chmod +x "$DIR/bin/docker"
export PATH="$DIR/bin:$PATH"
export FEIRA_ENV_FILE="$DIR/.env"
export FEIRA_BACKUP_DIR="$DIR/backups"
export FEIRA_ALERTA_COMANDO=
: > "$FEIRA_ENV_FILE"
mkdir -p "$DIR/fora"

echo "== Sem chave pública, a cópia não sai =="
saida=0
FEIRA_BACKUP_COPIA_COMANDO='cp "$1" '"$DIR/fora/" sh "$RAIZ/deploy/scripts/backup.sh" > "$DIR/saida" 2>&1 || saida=$?
[ "$saida" != 0 ] && ok "backup.sh sai com erro" || falha "backup.sh terminou bem sem a chave"
grep -q "FEIRA_BACKUP_CHAVE_PUBLICA" "$DIR/saida" && ok "o alerta cita a variável" || falha "o alerta não cita a chave"
[ -z "$(ls "$DIR/fora")" ] && ok "nada foi copiado" || falha "a cópia saiu sem criptografia"
ls "$FEIRA_BACKUP_DIR"/feira-*.dump > /dev/null 2>&1 && ok "o backup local ficou" || falha "o backup local sumiu"
rm -rf "$FEIRA_BACKUP_DIR"

echo "== Com a chave pública, a cópia sai criptografada =="
export GNUPGHOME="$DIR/gpg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --passphrase '' --quick-gen-key 'Teste do backup <backup@exemplo.invalid>' default default never 2> /dev/null
gpg --batch --quiet --armor --export backup@exemplo.invalid > "$DIR/chave-publica.asc"
FEIRA_BACKUP_CHAVE_PUBLICA="$DIR/chave-publica.asc" FEIRA_BACKUP_COPIA_COMANDO='cp "$1" '"$DIR/fora/" \
  sh "$RAIZ/deploy/scripts/backup.sh" > "$DIR/saida" 2>&1 || { cat "$DIR/saida" >&2; falha "backup.sh falhou com a chave"; }
local_=$(ls "$FEIRA_BACKUP_DIR"/feira-*.dump | head -n 1)
copia=$(ls "$DIR/fora"/feira-*.dump.gpg 2> /dev/null | head -n 1)
if [ -n "$copia" ]; then
  ok "a cópia chegou como .dump.gpg"
  grep -q "DUMP-DE-TESTE\|5561987654321" "$copia" && falha "a cópia tem o conteúdo aberto" || ok "a cópia não tem o conteúdo aberto"
  gpg --batch --quiet --decrypt "$copia" 2> /dev/null | cmp -s - "$local_" \
    && ok "a chave privada abre a cópia e ela é igual ao backup" || falha "a cópia aberta não é igual ao backup"
else
  falha "nenhuma cópia criptografada chegou"
fi
[ -z "$(ls "$FEIRA_BACKUP_DIR"/*.gpg 2> /dev/null)" ] && ok "o .gpg temporário foi apagado" || falha "sobrou .gpg no servidor"

echo "== Comando de cópia escrito no .env, com e sem aspas em volta =="
# O backup do cron lê o comando do .env (não do ambiente). Com aspas simples em volta, como no exemplo antigo do
# .env.example, o comando virava uma palavra só e falhava com "not found".
for forma in sem-aspas aspas-simples; do
  rm -rf "$FEIRA_BACKUP_DIR" "$DIR/fora" && mkdir -p "$DIR/fora"
  comando='cp "$1" '"$DIR/fora/"
  [ "$forma" = aspas-simples ] && comando="'$comando'"
  printf 'FEIRA_BACKUP_CHAVE_PUBLICA=%s\nFEIRA_BACKUP_COPIA_COMANDO=%s\n' "$DIR/chave-publica.asc" "$comando" > "$FEIRA_ENV_FILE"
  env -u FEIRA_BACKUP_COPIA_COMANDO -u FEIRA_BACKUP_CHAVE_PUBLICA sh "$RAIZ/deploy/scripts/backup.sh" > "$DIR/saida" 2>&1 \
    || { cat "$DIR/saida" >&2; falha "backup.sh falhou com o comando no .env ($forma)"; }
  ls "$DIR/fora"/feira-*.dump.gpg > /dev/null 2>&1 && ok "cópia saiu com o comando no .env ($forma)" \
    || falha "a cópia não saiu com o comando no .env ($forma)"
done
: > "$FEIRA_ENV_FILE"

echo "== Nenhum backup entra no git =="
for arq in deploy/backups/feira-1.dump feira-2.dump deploy/feira-3.dump.gpg feira-4.dump.sha256; do
  git -C "$RAIZ" check-ignore -q "$arq" && ok "$arq ignorado" || falha "$arq não está no .gitignore"
done

if [ "$falhas" -gt 0 ]; then
  echo "$falhas falha(s)." >&2
  exit 1
fi
echo "Cópia do backup criptografada: OK"
