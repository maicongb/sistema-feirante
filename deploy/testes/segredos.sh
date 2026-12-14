#!/bin/sh
# SEG-01: o implantar.sh recusa .env com segredos do repositório ou fracos, antes de qualquer backup ou build.
# Não precisa de Docker: a recusa acontece antes de chamar o compose.
set -eu
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
DIR=$(mktemp -d)
trap 'rm -rf "$DIR"' EXIT
export FEIRA_ENV_FILE="$DIR/.env"
export FEIRA_PERMITE_ENV_ABERTO=1
falhas=0

segredo() { head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

bom() {
  cat <<FIM
FEIRA_DB_USUARIO=feira
FEIRA_DB_SENHA=$(segredo)
FEIRA_JWT_SEGREDO=$(segredo)
FEIRA_PEPPER_PIN=$(segredo)
FEIRA_DIRETORIA_EMAIL=diretoria@exemplo.local
FEIRA_DIRETORIA_SENHA=$(segredo)
FIM
}

# Troca uma variável do .env bom por outro valor.
com() { bom | sed "s|^$1=.*|$1=$2|"; }

espera_recusa() {
  descricao=$1
  saida=0
  sh "$RAIZ/deploy/scripts/implantar.sh" > "$DIR/saida" 2>&1 || saida=$?
  if [ "$saida" = 2 ] && grep -q "FEIRA_" "$DIR/saida"; then
    echo "ok: recusou $descricao"
  else
    echo "FALHOU: esperava recusa (saída 2) para $descricao, veio $saida" >&2
    cat "$DIR/saida" >&2
    falhas=$((falhas + 1))
  fi
}

cp "$RAIZ/deploy/.env.example" "$FEIRA_ENV_FILE"
espera_recusa ".env copiado do .env.example sem mudar nada"

cp "$RAIZ/e2e/.env.e2e" "$FEIRA_ENV_FILE"
espera_recusa "os valores do .env.e2e"

com FEIRA_JWT_SEGREDO "$(sed -n 's/^FEIRA_JWT_SEGREDO=//p' "$RAIZ/deploy/.env.example")" > "$FEIRA_ENV_FILE"
espera_recusa "só o segredo do JWT de exemplo"

com FEIRA_DIRETORIA_SENHA "Troque-isto" > "$FEIRA_ENV_FILE"
espera_recusa "senha que começa com troque"

com FEIRA_PEPPER_PIN "curto-demais" > "$FEIRA_ENV_FILE"
espera_recusa "pepper com menos de 32 caracteres"

bom > "$FEIRA_ENV_FILE"
jwt=$(sed -n 's/^FEIRA_JWT_SEGREDO=//p' "$FEIRA_ENV_FILE")
sed -i "s|^FEIRA_PEPPER_PIN=.*|FEIRA_PEPPER_PIN=$jwt|" "$FEIRA_ENV_FILE"
espera_recusa "pepper igual ao segredo do JWT"

# Com segredos novos, a conferência passa (o resto do implantar não roda aqui).
bom > "$FEIRA_ENV_FILE"
if (. "$RAIZ/deploy/scripts/lib.sh" && conferir_segredos); then
  echo "ok: aceitou segredos novos"
else
  echo "FALHOU: recusou segredos novos e aleatórios" >&2
  falhas=$((falhas + 1))
fi

# SEG-14: depois da troca no primeiro acesso, a senha inicial sai do .env; a conferência não pode travar por isso.
bom | grep -v '^FEIRA_DIRETORIA_SENHA=' > "$FEIRA_ENV_FILE"
if (. "$RAIZ/deploy/scripts/lib.sh" && conferir_segredos); then
  echo "ok: aceitou .env sem FEIRA_DIRETORIA_SENHA"
else
  echo "FALHOU: recusou .env sem FEIRA_DIRETORIA_SENHA" >&2
  falhas=$((falhas + 1))
fi
com FEIRA_DIRETORIA_SENHA "" > "$FEIRA_ENV_FILE"
if (. "$RAIZ/deploy/scripts/lib.sh" && conferir_segredos); then
  echo "ok: aceitou FEIRA_DIRETORIA_SENHA vazia"
else
  echo "FALHOU: recusou FEIRA_DIRETORIA_SENHA vazia" >&2
  falhas=$((falhas + 1))
fi
com FEIRA_JWT_SEGREDO "" > "$FEIRA_ENV_FILE"
espera_recusa "segredo do JWT vazio"

[ "$falhas" = 0 ] || exit 1
echo "Segredos: tudo certo."
