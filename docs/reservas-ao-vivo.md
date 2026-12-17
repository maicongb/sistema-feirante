# Reservas e disponibilidade ao vivo (SSE)

| | |
|---|---|
| Estado | **Seções 1 a 6 na `main`. A seção 7 (tudo que o cliente vê na vitrine) está feita e testada, mas ainda não foi commitada.** Pedido do dono em 2026-12-17 |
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
| Produtos e Minha banca (outros aparelhos do feirante) | feirante logado | `GET /api/v1/feirante/banca/eventos` | `banca-do-feirante-mudou`, sempre `{}`. Ver a seção 8 |
| Minha reserva | cliente, pelo código | `GET /api/v1/public/reservas/{codigo}/eventos` | `reserva-mudou` |
| Vitrine | qualquer cliente | `GET /api/v1/public/vitrine/eventos` | `vitrine-mudou`, com `bancaId` ou vazio (vale para todas as bancas). Ver a seção 7 |

Quem avisa (sempre **depois do commit**, para nunca avisar do que não foi gravado):
- `ReservaClienteService.criar` → feirante da banca.
- `ReservaFeiranteService.responder`, `marcarPagamento`, `definirValor` → cliente e feirante. Repetir uma ação já feita (idempotente) não avisa.
- `CicloDeVidaDaReserva.expirar` → cliente e feirante das reservas que expiraram.
- `BancaService.marcarDisponibilidade` → vitrine, **só quando o valor mudou**. Avisos da mesma banca em 1 s viram um. (A seção 7 amplia isso para tudo que o cliente vê.)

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
- Som e vibração com o app aberto, e aviso no celular com o app fechado, entraram depois: ver `docs/plano-aviso-no-celular.md`.
- Fora do escopo: WhatsApp automático e vários servidores (Redis ou RabbitMQ).

## 7. Tudo que o cliente vê na vitrine é ao vivo (pedido do dono em 2026-12-17)
O evento `disponibilidade-mudou` virou **`vitrine-mudou`**: o app não olha o nome, só se o aviso vale para a banca que está aberta. Ele leva `{"bancaId":N}` quando a mudança é de uma banca e `{}` quando vale para todas. Aviso sem `bancaId` faz **toda** tela da vitrine buscar de novo (com o atraso aleatório de até 1,5 s e 304 quando nada mudou para ela).

| Mudança | Quem avisa | Aviso |
|---|---|---|
| Produto novo, editado (nome, preço, unidade, categoria, descrição), removido, foto; disponibilidade | `BancaService` | da banca |
| Nome, descrição, WhatsApp e foto da banca | `BancaService` | da banca |
| Banca sai ou volta à vitrine (suspensão, inadimplência, Diretoria) | `AssociadoService`, `SituacaoDosAssociados` | todas |
| Dias da banca e datas em que não vai | `DiasDaBancaService` | todas |
| Feira cancelada, outro lugar na data, dias da feira, lugar editado | `LugarService`, `FeiraService` | todas |
| Box: dono, setor e número, posição | `SetorBoxService` | todas |

O módulo `associacao` não conhece a banca (é do módulo `feirante`), por isso as mudanças que nascem nele avisam todas as telas. São raras, e o custo é uma busca por tela. Quem usa o aviso é `shared/aovivo/AvisosDaVitrine`. Salvar um produto sem mudar nada também avisa; a junção de 1 s e o 304 deixam isso barato.

**No aplicativo**
- `banca-publica.ts` anuncia em `aria-live` o que mudou: "Tomate: de R$ 8,50 o kg para R$ 9,00 o kg", "Couve é nova na banca", "Alface saiu da banca", e "Esta banca saiu da vitrine" (aí a página passa a dizer "não encontrada").
- `reservar.ts`, com o cliente montando a reserva: o preço novo entra na hora, o total se refaz e uma faixa diz o que mudou **nos produtos que ele pediu**; o que ele digitou fica. Se a **unidade** mudou (kg para maço) só aquele campo é limpo, com aviso, porque "2 kg" não vale como "2 maços". Produto removido sai do pedido com aviso. Banca ocultada: "Banca não encontrada" (o rascunho fica guardado na aba). O servidor continua a garantia final, com o preço da hora do envio.
- `acompanhar-reserva.ts` não muda: a reserva guarda o preço da hora do pedido, e preço novo não altera reserva feita.

**A confirmar com o dono:** o texto das frases de aviso e a escolha de avisar **todas** as telas nas mudanças do módulo `associacao` (em vez de só a banca afetada).

## 8. Os aparelhos do mesmo feirante (pedido do dono em 2026-12-17)
Se a Maria abre **Produtos** ou **Minha banca** no celular e no tablet, o que ela muda num aparece no outro sem recarregar.
- **Canal:** `GET /api/v1/feirante/banca/eventos`, no mesmo tópico `feirante:{associadoId}` e com o mesmo limite de 5 aparelhos do canal das reservas. O evento é `banca-do-feirante-mudou`, sem corpo; avisos seguidos viram um só por janela (`AvisoAoVivo.bancaDoFeiranteMudou`).
- **Quem avisa:** `BancaService`, depois do commit, em tudo que muda produto, foto, dados da banca e disponibilidade (junto do aviso da vitrine) e também ao definir ou remover o Pix, que não aparece na vitrine. Mudar para o mesmo valor não avisa.
- **Nas telas:** Produtos busca a lista de novo sem piscar e sem erro na tela; o que está "Pendente de envio" neste aparelho continua assim. Minha banca atualiza foto, Pix e situação sempre, mas só troca nome, descrição e WhatsApp se o formulário não foi mexido; se foi, mostra "Estes dados mudaram em outro aparelho. Salvar aqui vale a sua versão." e não apaga o que foi digitado. A tela de **Reservas** passou a ignorar este evento (só reage a `reserva-mudou`). A tela de edição de um produto não muda sozinha.
- **Sem canal** (4G ruim, proxy): as duas telas se consultam a cada 10 s.
- **Fora do escopo:** mudanças feitas pela Diretoria (suspensão, situação, dias) só chegam à Minha banca da pessoa na consulta de 10 s ou ao reabrir; conflito de edição é "vale o último que salvou", como antes.

## 6. Verificação
- Backend: `CanaisAoVivoTest` (7) e `AoVivoIT` (12) passam. Suíte inteira: 666 testes, 1 falha em `UltimaContaAtivaConcorrenteIT` (concorrência sem relação com este recurso; passou 3 vezes isolada).
- Frontend: `ao-vivo.spec.ts` (13), `ao-vivo-nas-telas.spec.ts` (5) e 2 novos em `reservas.spec.ts`; suíte inteira com 635 testes verdes; JS inicial 87,0 KB.
- Stack real: `deploy/scripts/verificar.sh` (item 8a-2) confere que o stream sai na hora, sem gzip e com `no-store`. **Ainda não rodado** contra Caddy + nginx reais, nem testado com 3 navegadores; falta o celular em 4G no gate de piloto (`docs/gate-de-piloto.md`).
