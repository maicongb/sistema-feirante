#!/bin/sh
# Implanta ou atualiza (S9, seção 8.5). Faz backup antes, constrói as imagens, sobe, espera a saúde e verifica.
#   ./scripts/implantar.sh
# Se o build falhar, NADA é derrubado: o que está no ar continua. O Flyway só avança: para reverter uma versão que já
# migrou o banco, restaure o backup feito antes da atualização (restaurar.sh) com a imagem anterior.
set -eu
. "$(dirname "$0")/lib.sh"

[ -f "$ENV_FILE" ] || { echo "Falta $ENV_FILE (copie de .env.example e preencha; permissão 600)." >&2; exit 2; }
modo=$(stat -c '%a' "$ENV_FILE" 2>/dev/null || echo "")
if [ -n "$modo" ] && [ "$modo" != "600" ] && [ "${FEIRA_PERMITE_ENV_ABERTO:-0}" != "1" ]; then
  echo "O $ENV_FILE tem segredos e precisa de permissão 600 (agora: $modo). Rode: chmod 600 $ENV_FILE" >&2
  exit 2
fi

# Segredos de exemplo, de teste ou fracos não sobem (SEG-01). Nada é tocado se recusar.
conferir_segredos || exit 2

# 1. Backup antes de mexer (se já existe um banco no ar).
if [ -n "$(compose ps -q db 2> /dev/null)" ]; then
  echo "Backup antes da atualização..."
  "$DEPLOY_DIR/scripts/backup.sh"
fi

# 2. Build primeiro: se falhar, o que está no ar não é tocado.
echo "Construindo as imagens..."
compose build

# 3. Sobe e espera a saúde.
echo "Subindo..."
compose up -d
esperar_saudavel backend 300 || { alertar "Implantação: o backend não ficou saudável."; compose logs --no-color --tail 80 backend; exit 1; }
esperar_saudavel web 60 || { alertar "Implantação: o web não ficou saudável."; exit 1; }

# 4. Fumaça.
FEIRA_VERIFICAR_INSEGURO=${FEIRA_VERIFICAR_INSEGURO:-0} "$DEPLOY_DIR/scripts/verificar.sh"

# 5. SEG-14: a senha inicial da Diretoria só serve para o primeiro acesso, que obriga a trocá-la. Depois da troca,
# ela continua legível no ambiente do contêiner (docker inspect) enquanto estiver no .env. Só avisa; não falha.
if [ -n "$(valor_do_env FEIRA_DIRETORIA_SENHA)" ]; then
  trocou=$(psql_no_banco -tA -c "SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA' AND NOT deve_trocar_senha" \
    2> /dev/null | tr -d '[:space:]')
  if [ "${trocou:-0}" != "0" ]; then
    echo "LEMBRETE: a conta inicial já trocou a senha. Apague a linha FEIRA_DIRETORIA_SENHA do $ENV_FILE e rode"
    echo "este script de novo, para a senha inicial sair do ambiente do contêiner (docs/gate-de-piloto.md, seção 1)."
  fi
fi
