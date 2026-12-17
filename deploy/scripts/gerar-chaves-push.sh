#!/usr/bin/env bash
# Gera o par de chaves VAPID do aviso de reserva nova no celular (Web Push, docs/plano-aviso-no-celular.md).
# Rode UMA vez e copie as duas linhas para o .env do servidor. Trocar o par depois faz todos os aparelhos
# precisarem ativar os avisos de novo. A chave privada é segredo: não vai para o repositório nem para o chat.
set -euo pipefail

command -v openssl >/dev/null || { echo "openssl não encontrado." >&2; exit 1; }

privada_pem="$(openssl ecparam -name prime256v1 -genkey -noout)"
base64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

# Chave pública: ponto não comprimido (65 bytes) = os últimos 65 bytes do DER da chave pública.
publica="$(printf '%s' "$privada_pem" | openssl ec -pubout -outform DER 2>/dev/null | tail -c 65 | base64url)"
# Chave privada: 32 bytes, que estão no DER a partir do byte 8 (2 de cabeçalho da sequência, 3 de versão, 2 do octeto).
privada="$(printf '%s' "$privada_pem" | openssl ec -outform DER 2>/dev/null | tail -c +8 | head -c 32 | base64url)"

echo "FEIRA_PUSH_CHAVE_PUBLICA=$publica"
echo "FEIRA_PUSH_CHAVE_PRIVADA=$privada"
echo "FEIRA_PUSH_CONTATO=mailto:contato@suaassociacao.org.br" >&2
echo "(Ajuste FEIRA_PUSH_CONTATO para um e-mail real da associação: os serviços de push usam para falar com você.)" >&2
