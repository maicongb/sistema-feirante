#!/bin/sh
# Fumaça pós-implantação (S9, seção 8.4). Roda no servidor, ou na CI contra a stack local.
#   ./scripts/verificar.sh [https://dominio]
# Variáveis: FEIRA_URL_BASE (padrão: https://$FEIRA_DOMINIO:$FEIRA_PORTA_HTTPS), FEIRA_VERIFICAR_INSEGURO=1 aceita o
# certificado interno do Caddy (só para teste local), FEIRA_VERIFICAR_HSTS=true exige HSTS,
# FEIRA_LIMITE_LOGIN_POR_MINUTO (padrão 10) para o teste do IP real.
# Sai com erro se qualquer item falhar. O teste do IP real consome o limite de login do minuto: rode por último.
set -u
. "$(dirname "$0")/lib.sh"

dominio=${FEIRA_DOMINIO:-$(valor_do_env FEIRA_DOMINIO)}
dominio=${dominio:-localhost}
porta_https=${FEIRA_PORTA_HTTPS:-$(valor_do_env FEIRA_PORTA_HTTPS)}
porta_https=${porta_https:-443}
porta_http=${FEIRA_PORTA_HTTP:-$(valor_do_env FEIRA_PORTA_HTTP)}
porta_http=${porta_http:-80}
base=${1:-${FEIRA_URL_BASE:-https://$dominio:$porta_https}}
hsts_exigido=${FEIRA_VERIFICAR_HSTS:-$(valor_do_env FEIRA_HSTS)}
limite=${FEIRA_LIMITE_LOGIN_POR_MINUTO:-10}
inseguro=""
[ "${FEIRA_VERIFICAR_INSEGURO:-0}" = "1" ] && inseguro="-k"

falhas=0
ok() { echo "  ok   $1"; }
falha() { echo "  FALHA $1" >&2; falhas=$((falhas + 1)); }
cabecalho() { # <url> <nome>: valor do cabeçalho (minúsculas), vazio se ausente
  curl -s $inseguro -o /dev/null -D - "$1" | tr -d '\r' | awk -F': ' -v n="$(echo "$2" | tr 'A-Z' 'a-z')" 'tolower($1) == n { print $2 }'
}
codigo() { curl -s $inseguro -o /dev/null -w '%{http_code}' "$@"; }

echo "Verificando $base"

# 1. HTTPS e redirecionamento de HTTP.
[ "$(codigo "$base/")" = "200" ] && ok "HTTPS responde 200" || falha "HTTPS não respondeu 200"
http_base="http://$dominio:$porta_http"
[ -n "${FEIRA_URL_BASE:-}" ] && http_base=${FEIRA_URL_HTTP_BASE:-$http_base}
redireciona=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$http_base/")
case "$redireciona" in
  30[1278]\ https://*) ok "HTTP redireciona para HTTPS" ;;
  *) falha "HTTP não redireciona para HTTPS ($redireciona)" ;;
esac

# 2. Cabeçalhos de segurança.
hsts=$(cabecalho "$base/" strict-transport-security)
if [ "$hsts_exigido" = "true" ]; then
  [ -n "$hsts" ] && ok "HSTS presente" || falha "HSTS ausente com FEIRA_HSTS=true"
else
  ok "HSTS não exigido (FEIRA_HSTS != true)"
fi
[ -n "$(cabecalho "$base/" content-security-policy)" ] && ok "CSP presente" || falha "CSP ausente"
[ "$(cabecalho "$base/" x-content-type-options)" = "nosniff" ] && ok "nosniff" || falha "X-Content-Type-Options ausente"
[ "$(cabecalho "$base/" x-frame-options)" = "DENY" ] && ok "X-Frame-Options DENY" || falha "X-Frame-Options ausente"
# SEG-11: a Permissions-Policy vale também nas locations com cabeçalho próprio (index.html, manifest, arquivos).
for arq in "" index.html manifest.webmanifest ngsw.json; do
  case "$(cabecalho "$base/$arq" permissions-policy)" in
    *camera=*) ok "Permissions-Policy em /$arq" ;;
    *) falha "Permissions-Policy ausente em /$arq" ;;
  esac
done

# 3 e 4. API: saúde e proteção.
[ "$(codigo "$base/api/v1/public/saude")" = "204" ] && ok "saúde 204" || falha "saúde não respondeu 204"
[ "$(codigo "$base/api/v1/feirante/carteirinha")" = "401" ] && ok "API protegida (401 sem token)" || falha "API sem token não respondeu 401"

# 5. Cache dos arquivos do app.
for arq in index.html manifest.webmanifest ngsw.json; do
  [ "$(cabecalho "$base/$arq" cache-control)" = "no-cache" ] && ok "$arq: no-cache" || falha "$arq sem Cache-Control: no-cache"
done
js=$(curl -s $inseguro "$base/" | grep -o 'main-[A-Za-z0-9]*\.js' | head -n 1)
if [ -n "$js" ]; then
  case "$(cabecalho "$base/$js" cache-control)" in
    *immutable*) ok "$js: immutable" ;;
    *) falha "$js sem Cache-Control immutable" ;;
  esac
else
  falha "não achei o main-*.js no index.html"
fi

# 6. Banco sem porta publicada no servidor.
# Lê as portas do contêiner direto no Docker: o texto do `compose port` para porta não publicada muda com a versão
# (vazio, ":0", "invalid IP:0"), e qualquer porta do banco no host conta, não só a 5432.
id_db=$(compose ps -q db 2>/dev/null || true)
if [ -z "$id_db" ]; then
  falha "não achei o contêiner do banco"
elif publicada=$(docker inspect -f '{{range $p, $b := .NetworkSettings.Ports}}{{range $b}}{{.HostIp}}:{{.HostPort}}->{{$p}} {{end}}{{end}}' "$id_db" 2>/dev/null); then
  publicada=$(echo "$publicada" | sed 's/ *$//')
  [ -z "$publicada" ] && ok "PostgreSQL sem porta publicada" || falha "PostgreSQL publicado em $publicada"
else
  falha "não consegui ler as portas do contêiner do banco"
fi

# 7. Relógio do servidor e do banco (JWT e rotinas dependem).
host=$(date +%s)
banco=$(psql_no_banco -tA -c "SELECT floor(extract(epoch FROM now()))::bigint" 2>/dev/null | tr -d '[:space:]')
if [ -n "$banco" ]; then
  d=$(( host > banco ? host - banco : banco - host ))
  [ "$d" -lt 300 ] && ok "relógio do servidor e do banco (${d}s)" || falha "relógio do servidor e do banco diferem em ${d}s"
else
  falha "não consegui ler a hora do banco"
fi

# 8. Log do backend sem telefone nem PIN.
if compose logs --no-color --tail 500 backend 2> /dev/null | grep -Eq '\+?55[0-9]{10,11}|pin[=:]'; then
  falha "o log do backend tem telefone ou PIN"
else
  ok "log do backend sem telefone nem PIN"
fi

# 8a. SEG-15: o access log do nginx não guarda o código da reserva (nem da página nem da API).
codigo_falso="VERIFICA$(date +%s)"
curl -s $inseguro -o /dev/null "$base/reserva/$codigo_falso"
curl -s $inseguro -o /dev/null "$base/api/v1/public/reservas/$codigo_falso"
sleep 1
log_web=$(compose logs --no-color --tail 200 web 2> /dev/null)
if [ -z "$log_web" ]; then
  falha "não consegui ler o log do nginx"
elif echo "$log_web" | grep -q "$codigo_falso"; then
  falha "o log do nginx guardou o código da reserva"
elif echo "$log_web" | grep -q '/reserva/\*\*\*'; then
  ok "log do nginx sem o código da reserva"
else
  falha "não achei no log do nginx o acesso à página da reserva"
fi

# 8a-2. Canal ao vivo (docs/reservas-ao-vivo.md): o stream chega sem espera (sem buffer do nginx nem do Caddy), sem gzip
# e sem cache. O primeiro evento ("aberto") sai na hora; se um proxy segurasse a resposta, o curl esgotaria o tempo.
ao_vivo=$(curl -s -N $inseguro --max-time 4 -D - "$base/api/v1/public/vitrine/eventos" 2> /dev/null | tr -d '\r')
if echo "$ao_vivo" | grep -qi '^content-type: text/event-stream' && echo "$ao_vivo" | grep -q '^event:aberto'; then
  if echo "$ao_vivo" | grep -qi '^content-encoding:'; then
    falha "o canal ao vivo saiu comprimido (o proxy segura o stream)"
  elif echo "$ao_vivo" | grep -qi '^cache-control:.*no-store'; then
    ok "canal ao vivo responde na hora, sem compressão e sem cache"
  else
    falha "o canal ao vivo saiu sem Cache-Control: no-store"
  fi
else
  falha "o canal ao vivo não entregou o evento 'aberto' (proxy com buffer, ou rota fora do ar)"
fi

# 8b. Envio de foto (F2-S3): corpo acima de 1 MB é recusado com 413 antes de chegar à aplicação.
grande=$(mktemp)
head -c 1500000 /dev/zero > "$grande"
c=$(curl -s $inseguro -o /dev/null -w '%{http_code}' -X PUT "$base/api/v1/feirante/banca/foto" \
  -H 'Content-Type: image/jpeg' --data-binary "@$grande")
rm -f "$grande"
[ "$c" = "413" ] && ok "envio de foto acima de 1 MB recusado (413)" || falha "envio de foto acima de 1 MB respondeu $c, e não 413"

# 8d. Envio de documento do mural (F2-S6): corpo acima de 5 MB é recusado com 413 antes de chegar à aplicação.
grande=$(mktemp)
head -c 6000000 /dev/zero > "$grande"
c=$(curl -s $inseguro -o /dev/null -w '%{http_code}' -X PUT "$base/api/v1/admin/comunicados/1/documento" \
  -H 'Content-Type: application/pdf' --data-binary "@$grande")
rm -f "$grande"
[ "$c" = "413" ] && ok "envio de documento acima de 5 MB recusado (413)" || falha "envio de documento acima de 5 MB respondeu $c, e não 413"

# 8c. Tamanho dos arquivos no banco (R-F2-5): só informa. Rever onde guardar os arquivos (DF-5) acima de 2 GB.
arquivos=$(psql_no_banco -tA -c "SELECT count(*) || ' arquivo(s), ' || pg_size_pretty(pg_total_relation_size('arquivo'))" 2>/dev/null | tr -d '\r')
if [ -n "$arquivos" ]; then
  ok "arquivos no banco: $arquivos"
else
  falha "não consegui ler o tamanho da tabela de arquivos"
fi

# 9. IP real: cabeçalho X-Forwarded-For forjado de fora não escapa do limite por IP.
# Se o cabeçalho forjado valesse, cada tentativa pareceria vir de um cliente diferente e nenhuma levaria 429.
bloqueou=0
n=0
while [ "$n" -lt $((limite + 3)) ]; do
  n=$((n + 1))
  c=$(curl -s $inseguro -o /dev/null -w '%{http_code}' -X POST "$base/api/v1/auth/feirante/login" \
    -H 'Content-Type: application/json' -H "X-Forwarded-For: 203.0.113.$n" \
    -d '{"telefone":"+5511900000000","pin":"000000"}')
  [ "$c" = "429" ] && bloqueou=1
done
[ "$bloqueou" = "1" ] && ok "X-Forwarded-For forjado não escapa do limite por IP" || falha "o limite por IP não valeu: o X-Forwarded-For forjado foi aceito"

if [ "$falhas" -gt 0 ]; then
  alertar "Verificação pós-implantação: $falhas item(ns) falharam em $base."
  exit 1
fi
echo "Tudo certo."
