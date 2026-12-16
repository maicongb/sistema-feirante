#!/bin/sh
# Backup do banco (Arquitetura 3.3). Agendar no servidor às 04:30, depois da anonimização das 03:30, por exemplo:
#   30 4 * * *  cd /opt/feira/deploy && ./scripts/backup.sh >> /var/log/feira/backup.log 2>&1
# (o preparar-servidor.sh agendar escreve isso em /etc/cron.d/feira)
# Gera feira-<data>.dump (pg_dump -Fc) com soma SHA-256, permissão 600, e apaga os mais velhos que a retenção.
# A cópia para fora do servidor (FEIRA_BACKUP_COPIA_COMANDO) sai SEMPRE criptografada com a chave pública GPG de
# FEIRA_BACKUP_CHAVE_PUBLICA (SEG-09): sem a chave, a cópia não é feita. A chave privada fica fora do servidor.
# Sai com erro (e avisa pelo FEIRA_ALERTA_COMANDO) se qualquer etapa falhar.
set -eu
. "$(dirname "$0")/lib.sh"

DESTINO=${FEIRA_BACKUP_DIR:-$(valor_do_env FEIRA_BACKUP_DIR)}
DESTINO=${DESTINO:-$DEPLOY_DIR/backups}
RETENCAO=${FEIRA_BACKUP_RETENCAO_DIAS:-$(valor_do_env FEIRA_BACKUP_RETENCAO_DIAS)}
RETENCAO=${RETENCAO:-14}
COPIA=${FEIRA_BACKUP_COPIA_COMANDO:-$(valor_do_env FEIRA_BACKUP_COPIA_COMANDO)}
CHAVE=${FEIRA_BACKUP_CHAVE_PUBLICA:-$(valor_do_env FEIRA_BACKUP_CHAVE_PUBLICA)}

umask 077
mkdir -p "$DESTINO"
chmod 700 "$DESTINO"
nome="feira-$(date -u +%Y%m%dT%H%M%SZ).dump"
parcial="$DESTINO/$nome.parcial"
cifrado="$DESTINO/$nome.gpg"
chaveiro=""
trap 'rm -f "$parcial" "$cifrado"; [ -z "$chaveiro" ] || rm -rf "$chaveiro"' EXIT

if ! compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$parcial"; then
  alertar "Backup falhou: o pg_dump não terminou."
  exit 1
fi
# O arquivo precisa ser legível pelo pg_restore: um backup que não abre não é backup.
if ! compose exec -T db pg_restore --list < "$parcial" > /dev/null; then
  alertar "Backup inválido: o pg_restore não conseguiu listar $nome."
  exit 1
fi
mv "$parcial" "$DESTINO/$nome"
chmod 600 "$DESTINO/$nome"
(cd "$DESTINO" && sha256sum "$nome" > "$nome.sha256" && chmod 600 "$nome.sha256")
echo "Backup gravado: $DESTINO/$nome ($(wc -c < "$DESTINO/$nome") bytes)"

# Cópia para fora do servidor, criptografada aqui antes de sair (SEG-09). Falhou: o backup local fica, mas o aviso sai.
# O GPG roda num chaveiro temporário: a chave pública vem do arquivo, e nada fica no chaveiro de quem roda o cron.
if [ -n "$COPIA" ]; then
  if [ -z "$CHAVE" ] || [ ! -r "$CHAVE" ]; then
    alertar "Backup $nome gravado, mas a cópia para fora do servidor NÃO foi feita: a cópia sai sempre criptografada e falta a chave pública (FEIRA_BACKUP_CHAVE_PUBLICA)."
    exit 1
  fi
  chaveiro=$(mktemp -d)
  if ! GNUPGHOME="$chaveiro" gpg --batch --yes --quiet --no-tty --trust-model always --recipient-file "$CHAVE" \
      --output "$cifrado" --encrypt "$DESTINO/$nome"; then
    alertar "Backup $nome gravado, mas a criptografia da cópia falhou. Confira a chave em FEIRA_BACKUP_CHAVE_PUBLICA."
    exit 1
  fi
  if ! sh -c "$COPIA" copia "$cifrado"; then
    alertar "Backup $nome gravado, mas a cópia para fora do servidor falhou."
    exit 1
  fi
  rm -f "$cifrado"
fi

# Retenção: só os arquivos deste padrão, mais velhos que o limite.
find "$DESTINO" -maxdepth 1 -type f \( -name 'feira-*.dump' -o -name 'feira-*.dump.sha256' \) -mtime +"$RETENCAO" -print -delete \
  | sed 's/^/Apagado pela retenção: /'
