# Reservas e disponibilidade ao vivo (SSE)

| | |
|---|---|
| Estado | **Implementado, ainda não integrado na `main`.** Pedido do dono em 2026-12-17 |
| Revê | C-12 da F2-S9 (`docs/f2-s9-acompanhamento-da-reserva.md`): a página da reserva agora se atualiza sozinha |
| Código | backend `shared/aovivo/*`, `reserva/service/AvisosDeReserva`, `vitrine/web/VitrineAoVivoController`; frontend `core/ao-vivo/ao-vivo.ts` e as telas da seção 4 |

## 1. O que o dono pediu
1. Quando o cliente reserva, a lista de **Reservas** do feirante muda sozinha.
2. Quando o feirante confirma, recusa ou marca o pagamento, a tela do **cliente** muda sozinha.
3. Quando o feirante marca um produto como **indisponível ou disponível**, a vitrine, a página da banca e o formulário de reserva do cliente mudam sozinhos.

Escolha do dono: **SSE**. RabbitMQ foi descartado porque não chega ao navegador e seria infraestrutura a mais para um servidor só.

## 2. Como funciona
O canal **só avisa**; nenhum dado trafega por ele. A tela busca de novo pelo endereço que já existia. Assim a autorização de leitura é a de sempre e nenhum dado pessoal passa pelo canal (LGPD, SEG-15).

| Canal | Quem ouve | Endereço | Evento |
|---|---|---|---|
| Reservas da banca | feirante logado | `GET /api/v1/feirante/reservas/eventos` | `reserva-mudou` |
| Minha reserva | cliente, pelo código | `GET /api/v1/public/reservas/{codigo}/eventos` | `reserva-mudou` |
| Vitrine | qualquer cliente | `GET /api/v1/public/vitrine/eventos` | `disponibilidade-mudou` com `bancaId` |

Quem avisa (sempre **depois do commit**, para nunca avisar do que não foi gravado):
- `ReservaClienteService.criar` → feirante da banca.
- `ReservaFeiranteService.responder`, `marcarPagamento`, `definirValor` → cliente e feirante. Repetir uma ação já feita (idempotente) não avisa.
- `CicloDeVidaDaReserva.expirar` → cliente e feirante das reservas que expiraram.
- `BancaService.marcarDisponibilidade` → vitrine, **só quando o valor mudou**. Avisos da mesma banca em 1 s viram um.

## 3. Limites e proteções
- Feirante: 5 canais por associado (o mais antigo é fechado). Reserva: 3 por código. Vitrine: 5 por IP e teto de 1.000; acima disso, **503** e a tela cai para consulta lenta.
- Batimento a cada 25 s; cada canal fecha sozinho em 5 min e o app reconecta (o do feirante renova o token).
- Envio fora da thread da requisição: cliente lento não segura quem confirmou.
- Limite de consulta da reserva por IP: de 5 para **20** por minuto (`FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO`), porque a tela busca de novo a cada aviso.
- `/eventos` fora do `ShallowEtagHeaderFilter` e do `CachePublicoFilter`; `no-store`; nginx e Caddy sem buffer e sem gzip nesse caminho.

## 4. No aplicativo
- `core/ao-vivo/ao-vivo.ts`: lê o stream com `fetch` (não `EventSource`, que não manda `Authorization`). Reconecta com espera de 1 s a 30 s; **toda (re)conexão busca de novo**, porque SSE não repete o que passou; fecha com a aba oculta e reabre ao voltar; pausa sem rede; **sem canal, cai para consulta** (feirante 10 s, minha reserva 8 s, vitrine 30 s); 401, 403 e 404 não reconectam em laço. Buscas disparadas por aviso têm atraso aleatório de até 1,5 s e juntam avisos seguidos.
- `reservas.ts`: busca silenciosa (a lista de agora fica se falhar) e aviso `role="status"` "Chegou uma reserva nova".
- `acompanhar-reserva.ts`: canal aberto enquanto `PENDENTE`, ou `CONFIRMADA` sem pagamento recebido; fecha nos estados finais. `aria-live="polite"`.
- `vitrine.ts`: refaz as páginas já carregadas e troca no lugar (rolagem, filtro e "ver mais" ficam).
- `banca-publica.ts`: só reage ao `bancaId` da banca aberta; anuncia ao leitor de tela o que mudou.
- `reservar.ts`: atualiza a lista de produtos sem apagar o que foi digitado; o produto que acabou sai do pedido e a tela diz qual foi. O servidor continua a garantia final (`PRODUTO_INDISPONIVEL`).
- Leituras disparadas por aviso vão com `cache: 'no-cache'` (revalida pelo ETag; 304 se nada mudou), porque as leituras públicas ficam 60 s em cache.

## 5. Limitações conhecidas
- **Uma instância do backend.** O registro é em memória. Com mais de uma, trocar por Redis, RabbitMQ ou Postgres `LISTEN/NOTIFY` (`CanaisAoVivo` é o único ponto a trocar).
- Reiniciar o backend derruba os canais; os apps reconectam e buscam de novo.
- Fora do escopo: som ou notificação no celular, mudança de preço ao vivo, WhatsApp automático.

## 6. Verificação
- Backend: `CanaisAoVivoTest` (7) e `AoVivoIT` (12) passam. Suíte inteira: 666 testes, 1 falha em `UltimaContaAtivaConcorrenteIT` (concorrência sem relação com este recurso; passou 3 vezes isolada).
- Frontend: `ao-vivo.spec.ts` (13), `ao-vivo-nas-telas.spec.ts` (5) e 2 novos em `reservas.spec.ts`; suíte inteira com 635 testes verdes; JS inicial 87,0 KB.
- Stack real: `deploy/scripts/verificar.sh` (item 8a-2) confere que o stream sai na hora, sem gzip e com `no-store`. **Ainda não rodado** contra Caddy + nginx reais, nem testado com 3 navegadores; falta o celular em 4G no gate de piloto (`docs/gate-de-piloto.md`).
