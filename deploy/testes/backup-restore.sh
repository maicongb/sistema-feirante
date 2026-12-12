#!/bin/sh
# Ciclo completo de backup e restauração em ambiente limpo (critérios 22 a 24). Uso: deploy/testes/backup-restore.sh
# Sobe a stack de produção descartável, cria dados pela API, envelhece uma reserva por SQL (única escrita por SQL: simula
# "o backup foi tirado quando ela ainda tinha dado pessoal"), faz o backup, derruba TUDO com volumes, sobe do zero e restaura.
set -eu
. "$(dirname "$0")/ambiente.sh"
trap derrubar_tudo EXIT
S="$RAIZ/deploy/scripts"
# shellcheck source=../scripts/lib.sh
. "$S/lib.sh"

verifica() { # <descrição> <esperado> <obtido>
  if [ "$2" = "$3" ]; then echo "  ok   $1"; else echo "  FALHA $1: esperado '$2', veio '$3'" >&2; exit 1; fi
}
sql() { echo "$1" | psql_no_banco -tA | tr -d '\r\n'; }

echo "== Sobe a stack de produção descartável =="
compose up -d --build
esperar_saudavel backend 300
esperar_saudavel web 60

echo "== Cria dados pela API e envelhece uma reserva =="
node "$RAIZ/deploy/testes/dados.mjs" criar > "$TESTE_DIR/dados.json"
sql "UPDATE reserva SET criado_em = now() - interval '40 days' WHERE anonimizado_em IS NULL" > /dev/null
verifica "reserva envelhecida ainda tem o nome (backup 'antigo')" "Joana Cliente" "$(sql "SELECT cliente_nome FROM reserva LIMIT 1")"
verifica "verificar-lgpd acusa a rotina que não rodou" "1" "$(violacoes_lgpd)"
associados=$(sql "SELECT count(*) FROM associado")
reservas=$(sql "SELECT count(*) FROM reserva")
itens=$(sql "SELECT count(*) FROM reserva_item")
flyway=$(sql "SELECT max(version::int) FROM flyway_schema_history WHERE success")
foto_id=$(sed -n 's/.*"fotoId":"\([0-9a-f-]*\)".*/\1/p' "$TESTE_DIR/dados.json")
[ -n "$foto_id" ] || { echo "  FALHA a criação dos dados não devolveu a foto" >&2; exit 1; }
foto_sha=$(node "$RAIZ/deploy/testes/dados.mjs" foto "$foto_id")
arquivos=$(sql "SELECT count(*) FROM arquivo")
verifica "foto da banca guardada no banco" "1" "$arquivos"

echo "== Backup: arquivo 600, listagem válida, soma gravada =="
"$S/backup.sh"
arq=$(ls "$FEIRA_BACKUP_DIR"/feira-*.dump | head -n 1)
verifica "permissão do backup" "600" "$(stat -c '%a' "$arq")"
verifica "permissão do diretório" "700" "$(stat -c '%a' "$FEIRA_BACKUP_DIR")"
[ -s "$arq.sha256" ] || { echo "  FALHA sem soma SHA-256" >&2; exit 1; }

echo "== Retenção: apaga o mais velho que o limite e preserva o resto =="
velho="$FEIRA_BACKUP_DIR/feira-19990101T000000Z.dump"
cp "$arq" "$velho" && touch -d '30 days ago' "$velho"
recente="$FEIRA_BACKUP_DIR/feira-19990102T000000Z.dump"
cp "$arq" "$recente" && touch -d '3 days ago' "$recente"
"$S/backup.sh" > /dev/null
[ ! -e "$velho" ] && echo "  ok   backup de 30 dias apagado" || { echo "  FALHA a retenção não apagou o antigo" >&2; exit 1; }
[ -e "$recente" ] && echo "  ok   backup de 3 dias preservado" || { echo "  FALHA a retenção apagou o recente" >&2; exit 1; }
rm -f "$recente"

echo "== Derruba tudo, com volumes, e sobe do zero =="
compose down -v > /dev/null
compose up -d db > /dev/null
esperar_saudavel db 120

echo "== Restauração recusa sem confirmação e com relógio errado =="
if "$S/restaurar.sh" "$arq" > /dev/null 2>&1; then echo "  FALHA restaurou sem --confirmo" >&2; exit 1; fi
echo "  ok   sem --confirmo não restaura"
if FEIRA_AGORA_EPOCH=$(( $(date +%s) + 3600 )) "$S/restaurar.sh" --confirmo "$arq" > /dev/null 2>&1; then
  echo "  FALHA restaurou com o relógio 1 h adiantado" >&2; exit 1
fi
echo "  ok   relógio descalibrado aborta"
[ -z "$(compose ps -q web 2> /dev/null)" ] && echo "  ok   tráfego não abriu" || { echo "  FALHA o web ficou no ar" >&2; exit 1; }

echo "== Restaura =="
"$S/restaurar.sh" --confirmo "$arq"
verifica "associados" "$associados" "$(sql "SELECT count(*) FROM associado")"
verifica "reservas" "$reservas" "$(sql "SELECT count(*) FROM reserva")"
verifica "itens de reserva" "$itens" "$(sql "SELECT count(*) FROM reserva_item")"
verifica "versão do Flyway" "$flyway" "$(sql "SELECT max(version::int) FROM flyway_schema_history WHERE success")"
verifica "nome da reserva envelhecida foi apagado de novo" "" "$(sql "SELECT coalesce(cliente_nome, '') FROM reserva LIMIT 1")"
verifica "reserva marcada como anonimizada" "1" "$(sql "SELECT count(anonimizado_em) FROM reserva")"
verifica "invariantes LGPD" "0" "$(violacoes_lgpd)"
esperar_saudavel web 60
verifica "login da Diretoria depois de restaurar" "ok" "$(node "$RAIZ/deploy/testes/dados.mjs" entrar)"
verifica "arquivos" "$arquivos" "$(sql "SELECT count(*) FROM arquivo")"
verifica "a foto da banca aparece igual depois de restaurar" "$foto_sha" "$(node "$RAIZ/deploy/testes/dados.mjs" foto "$foto_id")"

echo "== Verificação LGPD agendada (script diário) =="
"$S/verificar-lgpd.sh"
# O caso de rotina parada (script sai com erro) é provado por InvariantesDeRotinasIT, com as mesmas consultas:
# o banco impede forjar a violação por SQL (ck_reserva_anonimizacao), e o produto não ganha atalho de teste.

echo "Backup e restauração em ambiente limpo: OK"
