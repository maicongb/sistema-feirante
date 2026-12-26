# Teste de carga (k6): 100 pessoas ao mesmo tempo

Roteiro k6 que imita 100 pessoas usando o sistema juntas: 70 clientes (vitrine, busca, banca, reserva e
acompanhamento), 25 feirantes (login, banca, reservas, produtos, cobranças) e 5 da Diretoria (associados, cobranças,
resumo do mês, reservas do dia, comunicados). Sobe em 2 minutos até 100 pessoas, fica 5 minutos com as 100 e desce.
Cada pessoa lê a tela de 2 a 6 s antes de seguir. Complementa o `e2e/desempenho/capacidade.mjs` (RNF-CAP-01), que
mede só leituras públicas soltas.

Rode só numa stack descartável, nunca no servidor de verdade: o teste cria associados, bancas e reservas.

| Arquivo | Para que serve |
| --- | --- |
| `carga.js` | Roteiro k6 (variáveis `IP_MODO`, `PAUSA`, `RAMPA`, `PATAMAR` no topo) |
| `semear.mjs` | Cria os dados de teste: 40 feirantes com banca e 6 produtos, comunicados e cobranças |
| `limites-kvm1.override.yml` | Banco, backend e nginx no mesmo núcleo e 3,75 GB no total, como um servidor de 1 vCPU e 4 GB |
| `rodar.sh` | Reinicia o backend, roda uma rodada e grava `resultados/<nome>/` |
| `analisar.py` | p50, p95, p99, erros, req/s, CPU e memória do patamar |

## Como rodar

Na pasta `deploy/`, com um `.env` só de teste (segredos aleatórios, porta livre):

```sh
docker compose -p carga -f docker-compose.yml -f carga/limites-kvm1.override.yml --env-file .env up -d --build
docker run --rm --network carga_feira --ip 172.28.0.20 -v "$PWD/carga":/s \
  -e EMAIL="$FEIRA_DIRETORIA_EMAIL" -e SENHA="$FEIRA_DIRETORIA_SENHA" node:24-alpine node /s/semear.mjs > carga/dados.json
sh carga/rodar.sh b-100-pessoas-ips-diferentes varios sim
sh carga/rodar.sh a-100-pessoas-mesmo-ip unico sim
sh carga/rodar.sh c-teto-sem-pausa porvisita nao 1m 3m
python3 -I carga/analisar.py carga/resultados/b-100-pessoas-ips-diferentes 120 300
docker compose -p carga -f docker-compose.yml -f carga/limites-kvm1.override.yml --env-file .env down -v
```

O k6 e o `semear.mjs` rodam no endereço do proxy TLS (172.28.0.20), o único em que o nginx confia para o
`X-Forwarded-For`. Assim cada pessoa chega ao backend com o seu IP, como no servidor real, sem mudar o código.
`IP_MODO=unico` manda todos pelo mesmo IP, como um ataque de uma máquina só ou uma rede que divide um IP (um Wi-Fi).
`IP_MODO=porvisita` usa um IP novo a cada visita, para medir o teto da CPU sem os limites por IP no meio.

## Resultado de 2026-12-26 (main 1fcf124, 1 núcleo e 3,75 GB)

Números do patamar, com as 100 pessoas ao mesmo tempo.

| Rodada | Req/s | p50 | p95 | p99 | Erros | CPU do backend (média / máx) |
| --- | --- | --- | --- | --- | --- | --- |
| 100 pessoas, IPs diferentes | 32,5 | 3 ms | 16 ms | 197 ms | 0% | 24% / 70% |
| 100 pessoas, mesmo IP | 26,3 | 1 ms | 8 ms | 18 ms | 81% (80% são 429) | 8% / 37% |
| Teto: sem pausa, IP novo por visita | 196,5 | 358 ms | 1,6 s | 2,8 s | 0% | 82% / 94% |

- O gargalo é a CPU do backend. O login confere o PIN com BCrypt custo 11 (cerca de 170 ms de CPU cada) e é a
  tela mais lenta: 177 ms na mediana com 100 pessoas e 3 s no teto.
- A memória sobrou: o backend não passou de 523 MB; banco e nginx ficaram abaixo de 120 MB.
- Os limites por IP barram quem divide um IP: uns 15 a 20 celulares atrás do mesmo IP já esbarram no limite da
  vitrine, e a reserva passa só 20 vezes por hora por IP.
- Ficaram de fora: o proxy TLS (Caddy), os canais ao vivo (SSE) e o envio de fotos.
