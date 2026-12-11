#!/bin/sh
# Confere as invariantes das rotinas de reserva (deploy/verificar-lgpd.sql). Agendar uma vez por dia, depois das 04:30:
#   45 4 * * *  cd /opt/feira/deploy && ./scripts/verificar-lgpd.sh >> /var/log/feira-lgpd.log 2>&1
# Sai com erro e avisa (FEIRA_ALERTA_COMANDO) se alguma rotina parou: reserva com dado pessoal além de 30 dias ou
# reserva aberta com o prazo vencido. É só leitura.
set -eu
. "$(dirname "$0")/lib.sh"

violacoes=$(violacoes_lgpd) || { alertar "Verificação LGPD: não consegui consultar o banco."; exit 1; }
if [ "$violacoes" != "0" ]; then
  alertar "Verificação LGPD: $violacoes violação(ões). Alguma rotina parou; veja o log do backend e rode: docker compose restart backend."
  psql_no_banco -tA -F '|' < "$DEPLOY_DIR/verificar-lgpd.sql" >&2
  exit 1
fi
echo "Verificação LGPD em dia."
