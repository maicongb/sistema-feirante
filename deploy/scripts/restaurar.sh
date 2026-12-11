#!/bin/sh
# Restaura um backup (Arquitetura 3.3). DESTRÓI o banco atual: exige --confirmo.
#   ./scripts/restaurar.sh --confirmo /var/backups/feira/feira-20261211T073000Z.dump
#
# Um backup antigo traz de volta nome e telefone de reservas que já tinham sido anonimizadas (LGPD). Por isso:
#   1. o tráfego público fica FECHADO (web e proxy parados) do começo ao fim da restauração;
#   2. o backend sobe sozinho e reexecuta a expiração e a anonimização na partida (idempotente, sem migration);
#   3. só quando deploy/verificar-lgpd.sql devolve 0 violações o tráfego é aberto;
#   4. se estourar o tempo, o tráfego continua fechado e o script sai com erro.
# Restaurar em máquina de teste ou desenvolvimento também deve passar por aqui: abrir o .dump direto traz o dado vencido.
set -eu
. "$(dirname "$0")/lib.sh"

[ "${1:-}" = "--confirmo" ] || { echo "Uso: $0 --confirmo <arquivo.dump>  (destrói o banco atual)" >&2; exit 2; }
ARQUIVO=${2:-}
[ -f "$ARQUIVO" ] || { echo "Arquivo não encontrado: $ARQUIVO" >&2; exit 2; }
ESPERA=${FEIRA_RESTAURACAO_ESPERA_SEGUNDOS:-300}

# Soma de verificação, quando existe.
if [ -f "$ARQUIVO.sha256" ]; then
  (cd "$(dirname "$ARQUIVO")" && sha256sum -c "$(basename "$ARQUIVO").sha256" > /dev/null) \
    || { alertar "Restauração abortada: a soma SHA-256 de $ARQUIVO não confere."; exit 1; }
fi

# Relógio: o corte de 30 dias e a validade dos tokens dependem dele. FEIRA_AGORA_EPOCH existe só para teste.
compose up -d db > /dev/null
esperar_saudavel db 120 || { alertar "Restauração abortada: o banco não ficou saudável."; exit 1; }
host=${FEIRA_AGORA_EPOCH:-$(date +%s)}
banco=$(psql_no_banco -tA -c "SELECT floor(extract(epoch FROM now()))::bigint" | tr -d '[:space:]')
diferenca=$(( host > banco ? host - banco : banco - host ))
if [ "$diferenca" -ge 300 ]; then
  alertar "Restauração abortada: o relógio do servidor e o do banco diferem em ${diferenca}s (limite: 300s). Acerte o relógio."
  exit 1
fi

echo "Fechando o tráfego público e parando o backend..."
compose stop proxy web backend > /dev/null 2>&1 || compose stop web backend > /dev/null

echo "Restaurando $ARQUIVO..."
if ! compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --exit-on-error --single-transaction' < "$ARQUIVO"; then
  alertar "Restauração falhou no pg_restore. O tráfego continua fechado."
  exit 1
fi

echo "Subindo só o backend: a partida reexecuta expiração e anonimização..."
compose up -d backend > /dev/null
fim=$(( $(date +%s) + ESPERA ))
violacoes=-1
while [ "$(date +%s)" -lt "$fim" ]; do
  if esperar_saudavel backend 5; then
    violacoes=$(violacoes_lgpd 2>/dev/null || echo -1)
    [ "$violacoes" = "0" ] && break
  fi
  sleep 3
done
if [ "$violacoes" != "0" ]; then
  alertar "Restauração: as invariantes LGPD não zeraram em ${ESPERA}s (violações: $violacoes). O tráfego continua FECHADO."
  exit 1
fi

echo "Invariantes LGPD em dia. Abrindo o tráfego..."
compose up -d web proxy > /dev/null 2>&1 || compose up -d web > /dev/null

echo "--- Resumo ---"
psql_no_banco -tA -c "SELECT 'flyway: ' || max(version::int) FROM flyway_schema_history WHERE success"
psql_no_banco -tA -c "SELECT 'associados: ' || count(*) FROM associado"
psql_no_banco -tA -c "SELECT 'reservas: ' || count(*) || ' (anonimizadas: ' || count(anonimizado_em) || ')' FROM reserva"
echo "Violações LGPD: $violacoes"
