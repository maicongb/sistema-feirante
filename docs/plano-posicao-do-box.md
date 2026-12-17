# Posição do box no mapa

| | |
|---|---|
| Estado | **Implementado, ainda não integrado na `main`.** Pedido do dono em 2026-12-17 |
| Pedido | O feirante marca a latitude e a longitude de cada box dele (ex.: segunda em Samambaia, box 2; terça em outro lugar, box 20), para achar o ponto e para o cliente saber qual é o box e chegar nele. Pode trocar depois |
| Código | `V20__posicao_do_box.sql`; `Box`, `SetorBoxService.posicionar`, `BoxFeiranteController`, `BoxAdminController`; `DiretorioPublico.BoxPublico`; `ReservaClienteService`, `AcompanhamentoDaReserva`; frontend `shared/util/coordenada.ts` e `mapa.ts`, `features/feirante/banca/posicao-dos-boxes.ts` |

## 1. Decisões do dono
1. A posição é **do box** (lugar físico), não do dia do feirante. Se o box trocar de dono, a posição fica; se for colocado em outro ponto, quem é dono dele agora altera.
2. O feirante edita **só a posição dos boxes vinculados a ele agora**. A Diretoria edita a de qualquer box.
3. O feirante informa por **botão "Usar minha localização agora"** (GPS do celular) **e** por **campos para digitar ou colar**. Pode alterar e apagar.
4. O cliente vê o **box** e o botão **"Ver o box no mapa"**, na página da banca, na tela "Reserva enviada" e no acompanhamento da reserva.

## 2. Regras
- Latitude de -90 a 90 e longitude de -180 a 180, no máximo **6 casas** (cerca de 10 cm). As duas juntas ou nenhuma (`ck_box_posicao_par`). O app aceita vírgula ou ponto.
- Box sem posição: o cliente continua vendo o "Ver no mapa" do **endereço do lugar** (FI-S1), como antes. Com posição, vê os dois.
- Box de **outro feirante ou livre** responde 404 ao feirante, sem dizer que existe (INV-4: o associado vem do token).
- Toda mudança vai para a auditoria (`BOX_POSICIONADO`, com a latitude e a longitude novas; nulas quando apagou).
- A posição de um box de feira é dado do ponto comercial, público como o endereço do lugar. **Não é dado pessoal** e não é cópia da localização do celular do cliente. O app só lê o GPS quando o feirante toca no botão, e só preenche os campos: quem confere e salva é ele.
- DI-8 continua: numa data em que a feira foi para **outro lugar**, não há box e o app não mostra box nem mapa de box.

## 3. API
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET | `/feirante/boxes` | Feirante | Os boxes dele, com `latitude` e `longitude` (ausentes sem posição) | 200 |
| PUT | `/feirante/boxes/{id}/posicao` | Feirante | `{latitude, longitude}` dos dois | 200 · 400 · 404 |
| DELETE | `/feirante/boxes/{id}/posicao` | Feirante | Apaga a posição | 204 · 404 |
| PUT | `/admin/boxes/{id}/posicao` | Diretoria | `{latitude, longitude}`; as duas nulas apagam | 200 · 400 · 404 |

A vitrine (`boxes` da banca e dos dias), a reserva criada e o acompanhamento passam a trazer `latitude` e `longitude` em cada box, quando existem.

## 4. Escolha que difere do plano aprovado (a confirmar)
O plano previa **copiar** o box e a posição para a reserva na hora de reservar (como o lugar). Foi feito **ler de hoje**, como o acompanhamento já faz com o número do box. Motivo: se o feirante corrige uma posição marcada errada, quem já reservou passa a ver a certa, e a reserva não ganha colunas novas. Contra: se o box mudar de lugar depois da reserva, a reserva mostra a posição nova. Se o dono preferir a cópia, é uma migration que guarda `box_numero`, `box_setor`, `box_latitude` e `box_longitude` na `reserva`.

## 5. Fora do escopo
Mapa embutido (continua o link para o mapa do celular); escolher o ponto desenhando num mapa; posição por dia da semana; histórico das posições; box em "outro lugar" por data.

## 6. Verificação
- Backend: `PosicaoDoBoxIT` (7) e a V20 em `MigracaoIT`; `AcompanhamentoReservaIT` ajustado (`boxes` agora são objetos).
- Frontend: `coordenada.spec.ts`, `posicao-dos-boxes.spec.ts` (GPS ok, negado, demorou, sem GPS, vírgula, faixa, salvar, apagar, offline), `estrutura.spec.ts` (Diretoria), e as telas do cliente em `vitrine.spec.ts`, `reservar.spec.ts` e `acompanhar-reserva.spec.ts`. A rota `/minha-banca/boxes` entrou na matriz offline (só leitura; salvar exige rede).
- Ainda **não testado** em celular real: o botão de localização (permissão, precisão em campo aberto e o mapa abrindo no ponto). Fica para o gate de piloto (`docs/gate-de-piloto.md`).
