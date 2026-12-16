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
# Aspas simples ou duplas em volta do valor inteiro saem, como no Docker Compose: com elas, um comando como
# FEIRA_BACKUP_COPIA_COMANDO='rclone copy "$1" destino:' viraria uma palavra só e falharia com "not found".
valor_do_env() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed -e "s/^'\([^']*\)'\$/\1/" -e 's/^"\([^"]*\)"$/\1/'
}

# SEG-01: confere os segredos do .env antes de subir. Recusa (sai com 2) valor vazio, que comece com "troque" ou
# igual aos de deploy/.env.example ou e2e/.env.e2e (que estão no repositório público), pepper igual ao segredo do
# JWT e segredo do JWT ou pepper com menos de 32 caracteres. FEIRA_DIRETORIA_SENHA vazia ou ausente passa (SEG-14). Só imprime os NOMES das variáveis, nunca os valores.
# O backend faz a mesma conferência ao iniciar no perfil prod (SegredosDeProducao).
conferir_segredos() {
  _seg_ruins=""
  for _seg_nome in FEIRA_DB_SENHA FEIRA_JWT_SEGREDO FEIRA_PEPPER_PIN FEIRA_DIRETORIA_SENHA; do
    _seg_valor=$(valor_do_env "$_seg_nome")
    _seg_ruim=0
    case $(printf '%s' "$_seg_valor" | tr 'A-Z' 'a-z') in
      troque*) _seg_ruim=1 ;;
      # SEG-14: a senha inicial da Diretoria pode (e deve) sair do .env depois da troca no primeiro acesso.
      "") [ "$_seg_nome" = FEIRA_DIRETORIA_SENHA ] || _seg_ruim=1 ;;
    esac
    [ -z "$_seg_valor" ] && [ "$_seg_nome" = FEIRA_DIRETORIA_SENHA ] && continue
    for _seg_ref in "$DEPLOY_DIR/.env.example" "$DEPLOY_DIR/../e2e/.env.e2e"; do
      [ -f "$_seg_ref" ] || continue
      sed -n 's/^FEIRA_[A-Z_]*=//p' "$_seg_ref" | grep -qxF -- "$_seg_valor" && _seg_ruim=1
    done
    [ "$_seg_ruim" = 1 ] && _seg_ruins="$_seg_ruins $_seg_nome"
  done
  _seg_jwt=$(valor_do_env FEIRA_JWT_SEGREDO)
  _seg_pepper=$(valor_do_env FEIRA_PEPPER_PIN)
  if [ -n "$_seg_ruins" ]; then
    echo "Segredo de exemplo, de teste ou vazio no $ENV_FILE:$_seg_ruins." >&2
    echo "Gere valores novos e aleatórios (por exemplo: openssl rand -hex 32). Ver docs/operacao.md, seção 1." >&2
    return 2
  fi
  if [ "${#_seg_jwt}" -lt 32 ] || [ "${#_seg_pepper}" -lt 32 ]; then
    echo "FEIRA_JWT_SEGREDO e FEIRA_PEPPER_PIN precisam ter ao menos 32 caracteres cada." >&2
    return 2
  fi
  if [ "$_seg_jwt" = "$_seg_pepper" ]; then
    echo "FEIRA_PEPPER_PIN precisa ser diferente de FEIRA_JWT_SEGREDO." >&2
    return 2
  fi
  return 0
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
