#!/bin/sh
# Fumaça de implantação (critério 25): sobe a stack de produção (com Caddy) em ambiente descartável, roda o
# implantar.sh real (que roda o verificar.sh) e derruba tudo. Uso: deploy/testes/smoke.sh   (precisa de Docker e curl)
set -eu
. "$(dirname "$0")/ambiente.sh"
trap derrubar_tudo EXIT

"$RAIZ/deploy/scripts/implantar.sh"
echo "Fumaça de implantação: OK"
