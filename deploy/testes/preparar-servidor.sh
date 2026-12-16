#!/bin/sh
# O preparar-servidor.sh mexe no sistema (usuário, SSH, firewall), então aqui só se confere o que é seguro sem root:
# sintaxe, a ajuda e a recusa antes de qualquer mudança. O passo a passo completo está em docs/operacao.md, seção 0.
set -eu
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
SCRIPT="$RAIZ/deploy/scripts/preparar-servidor.sh"
falhas=0
ok() { echo "  ok   $1"; }
falha() { echo "  FALHA $1" >&2; falhas=$((falhas + 1)); }

sh -n "$SCRIPT" && ok "sintaxe" || falha "erro de sintaxe"

saida=0
sh "$SCRIPT" > /dev/null 2>&1 || saida=$?
[ "$saida" = 2 ] && ok "sem etapa, mostra a ajuda e sai com 2" || falha "sem etapa saiu com $saida"

if [ "$(id -u)" != 0 ]; then
  for etapa in preparar fechar-ssh agendar; do
    saida=0
    sh "$SCRIPT" "$etapa" operador > /dev/null 2>&1 || saida=$?
    [ "$saida" = 2 ] && ok "$etapa recusa sem root" || falha "$etapa sem root saiu com $saida"
  done
else
  saida=0
  sh "$SCRIPT" fechar-ssh root > /dev/null 2>&1 || saida=$?
  [ "$saida" = 2 ] && ok "fechar-ssh recusa o root como usuário de trabalho" || falha "fechar-ssh root saiu com $saida"
fi

if [ "$falhas" -gt 0 ]; then
  echo "$falhas falha(s)." >&2
  exit 1
fi
echo "Preparar servidor: OK"
