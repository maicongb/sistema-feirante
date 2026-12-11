#!/bin/sh
# Ambiente descartável dos testes de operação (S9): stack de produção (com o proxy TLS) em portas altas, projeto
# próprio ("feira-op") e segredos aleatórios gerados na hora. Nada aqui é segredo real nem serve para produção.
# Vem de `. ambiente.sh`; define as variáveis que os scripts de deploy/scripts/ leem.
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
TESTE_DIR=${FEIRA_TESTE_DIR:-$(mktemp -d)}
export FEIRA_PROJETO=feira-op
export FEIRA_ENV_FILE="$TESTE_DIR/.env"
export FEIRA_BACKUP_DIR="$TESTE_DIR/backups"
export FEIRA_PORTA_HTTP=${FEIRA_PORTA_HTTP:-8081}
export FEIRA_PORTA_HTTPS=${FEIRA_PORTA_HTTPS:-8443}
export FEIRA_URL_BASE="https://localhost:$FEIRA_PORTA_HTTPS"
export FEIRA_VERIFICAR_INSEGURO=1
export FEIRA_PERMITE_ENV_ABERTO=1
export NODE_TLS_REJECT_UNAUTHORIZED=0
export FEIRA_DIRETORIA_EMAIL=diretoria@operacao.local
export FEIRA_DIRETORIA_SENHA=senha-operacao-diretoria

segredo() { head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n'; }

if [ ! -f "$FEIRA_ENV_FILE" ]; then
  umask 077
  cat > "$FEIRA_ENV_FILE" <<EOF
FEIRA_DB_USUARIO=feira
FEIRA_DB_SENHA=$(segredo)
FEIRA_JWT_SEGREDO=$(segredo)
FEIRA_PEPPER_PIN=$(segredo)
FEIRA_DIRETORIA_EMAIL=$FEIRA_DIRETORIA_EMAIL
FEIRA_DIRETORIA_SENHA=$FEIRA_DIRETORIA_SENHA
FEIRA_PORTA=8080
FEIRA_HSTS=true
FEIRA_DOMINIO=localhost
FEIRA_PORTA_HTTP=$FEIRA_PORTA_HTTP
FEIRA_PORTA_HTTPS=$FEIRA_PORTA_HTTPS
FEIRA_BACKUP_DIR=$FEIRA_BACKUP_DIR
FEIRA_BACKUP_RETENCAO_DIAS=14
EOF
fi

export FEIRA_COMPOSE_ARQUIVOS="-f $RAIZ/deploy/docker-compose.yml -f $RAIZ/deploy/docker-compose.prod.yml"
export FEIRA_VERIFICAR_HSTS=true

derrubar_tudo() {
  docker compose -p "$FEIRA_PROJETO" $FEIRA_COMPOSE_ARQUIVOS --env-file "$FEIRA_ENV_FILE" down -v > /dev/null 2>&1 || true
}
