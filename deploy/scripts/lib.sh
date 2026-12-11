#!/bin/sh
# Funções comuns dos scripts de operação. Não é para rodar direto: os outros scripts fazem `. lib.sh`.
# Shell POSIX, para o servidor Linux (e a CI). Nenhum script aqui apaga dado sem confirmação explícita.

DEPLOY_DIR=$(cd "$(dirname "$0")/.." && pwd)
PROJETO=${FEIRA_PROJETO:-feira}
ENV_FILE=${FEIRA_ENV_FILE:-$DEPLOY_DIR/.env}
# Variável de ambiente (não do .env): o .env só vale para dentro do compose.
COMPOSE_ARQUIVOS=${FEIRA_COMPOSE_ARQUIVOS:-"-f $DEPLOY_DIR/docker-compose.yml -f $DEPLOY_DIR/docker-compose.prod.yml"}

# shellcheck disable=SC2086
compose() {
  docker compose -p "$PROJETO" $COMPOSE_ARQUIVOS --env-file "$ENV_FILE" "$@"
}

# Lê uma variável do .env sem executá-lo (o arquivo tem segredos e não é shell).
valor_do_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1
}

# Avisa o operador: sempre no erro padrão; se houver comando configurado, ele também recebe o texto.
# O destino (e-mail, mensagem) é do operador e vem de FEIRA_ALERTA_COMANDO (ver .env.example).
alertar() {
  echo "ALERTA: $*" >&2
  comando=${FEIRA_ALERTA_COMANDO:-$(valor_do_env FEIRA_ALERTA_COMANDO 2>/dev/null || true)}
  if [ -n "$comando" ]; then
    sh -c "$comando" alerta "$*" || echo "ALERTA: o comando de alerta também falhou." >&2
  fi
}

# Executa o psql dentro do contêiner do banco, lendo o SQL da entrada padrão.
psql_no_banco() {
  compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' psql "$@"
}

# Soma das violações de deploy/verificar-lgpd.sql (0 = rotinas em dia). Sai com erro se o banco não responde.
violacoes_lgpd() {
  psql_no_banco -tA -F '|' < "$DEPLOY_DIR/verificar-lgpd.sql" | awk -F'|' '{ soma += $2 } END { print soma + 0 }'
}

# Espera o serviço ficar saudável (healthcheck do compose). Uso: esperar_saudavel <servico> <segundos>
esperar_saudavel() {
  # POSIX sh não tem variável local: nomes com prefixo para não pisar nas do script que chama.
  _esp_fim=$(( $(date +%s) + $2 ))
  while [ "$(date +%s)" -lt "$_esp_fim" ]; do
    _esp_id=$(compose ps -q "$1" 2>/dev/null || true)
    if [ -n "$_esp_id" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$_esp_id" 2>/dev/null)" = "healthy" ]; then
      return 0
    fi
    sleep 3
  done
  return 1
}
