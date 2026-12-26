#!/bin/sh
# Roda um cenário do teste de carga e guarda o resultado em resultados/<nome>/.
# Uso: sh rodar.sh <nome> <IP_MODO> <PAUSA> [RAMPA] [PATAMAR]
# Antes de cada rodada o backend reinicia, para os limites por IP (em memória) começarem do zero.
set -eu
NOME=$1; MODO=$2; PAUSA=$3; RAMPA=${4:-2m}; PATAMAR=${5:-5m}
AQUI=$(cd "$(dirname "$0")" && pwd)
OUT="$AQUI/resultados/$NOME"; mkdir -p "$OUT"
docker restart carga-backend-1 > /dev/null
until [ "$(docker inspect -f '{{.State.Health.Status}}' carga-backend-1)" = healthy ]; do sleep 2; done
# Uso de CPU e memória dos contêineres a cada ~2 s (o docker stats leva ~2 s por amostra).
( while :; do docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' carga-backend-1 carga-db-1 carga-web-1 \
    | sed "s/^/$(date +%s),/"; done > "$OUT/recursos.csv" ) &
STATS=$!
docker run --rm --network carga_feira --ip 172.28.0.20 --cpuset-cpus 1-3 -v "$AQUI":/s \
  -e IP_MODO="$MODO" -e PAUSA="$PAUSA" -e RAMPA="$RAMPA" -e PATAMAR="$PATAMAR" \
  grafana/k6:latest run --quiet --out json=/s/resultados/$NOME/pontos.json \
  --summary-export /s/resultados/$NOME/resumo.json /s/carga.js > "$OUT/saida.txt" 2>&1 || true
kill $STATS 2>/dev/null || true
gzip -f "$OUT/pontos.json"
docker logs --since 15m carga-backend-1 2>&1 | grep -E "ERROR|WARN|OutOfMemory|exhausted|timeout" | tail -50 > "$OUT/avisos-backend.txt" || true
echo "fim $NOME"
