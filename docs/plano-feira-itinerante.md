# Plano da Feira Itinerante — Sistema da Associação de Feirantes

| Campo | Valor |
|---|---|
| Versão | 1.0 (**aprovado para construir** em 2026-12-13: "Após o planejamento pode executar o planejamento" e "Direto na main") |
| Data | 2026-12-13 |
| Pedido | Em 2026-12-12 o usuário contou que a feira é **itinerante**: cada dia da semana acontece num lugar do DF (segunda no estacionamento do estádio em Brasília, terça no estacionamento do metrô da Ceilândia, quarta na praça do Riacho Fundo, quinta no estacionamento de Samambaia…), os lugares se repetem toda semana mas podem mudar; não há setores por tipo de produto; nem todo feirante vai a todos os dias (Maria só na quinta, João em todas, José em 3), todos da mesma associação; ele paga R$ 130 em mês de 4 semanas e R$ 162 em mês de 5, e outras administrações cobram por dia de feira ou uma taxa por mês |
| Decisões dele | 2026-12-13 (seção 2): feira cancelada não paga; falta paga; a Diretoria marca os dias; mudança no meio do mês é da Diretoria e paga proporcional; arredonda (revista em 2026-12-13: **valor exato, sem arredondar**, DD-5); setor e box mudam conforme o lugar |
| Código lido | `main` em `7c2b5ad`: `V1` (`setor`, `box`, `box_vinculo`, `feira_dia`), `V3` (`reserva`), `V4` (`lancamento`, configuração de cobrança), `V11`; `FeiraService` e `ProximoDiaDeFeira`; `DiretorioDosAssociados` (`DiretorioPublico`, `BoxesParaCobranca`); `GeracaoMensalidades` e `CalculoMensalidade`; `ReservaClienteService`; `MensagemDeReserva`; `VitrineService`; E2E `ajudas.ts` (`abrirFeiraTodoDia`, `criarSetor`, `criarBox`), `cobranca-diretoria.spec.ts` |
| Documentos lidos | `AGENTS.md`, `docs/prd.md` (RN-BOX, RN-DIA, RN-MEN, RN-RES, RN-VIT, PM-4), `docs/s2-estrutura-da-feira.md`, `docs/s4-reserva.md`, `docs/s6-cobranca-diretoria.md`, `docs/fase-2-plano.md`, `docs/plano-contador-de-vendas.md` (branch `claude/plano-contador-de-vendas`), guias e manual |
| Natureza | Descoberta, impacto na arquitetura e fatiamento num documento só, como o plano da Fase 2. As decisões que ainda estão abertas seguem a minha recomendação mais conservadora (pedido dele, 2026-12-13) e ficam registradas na seção 8 |
| Convenção | **[Hoje]** = já está na `main` · **[Proposta]** = o que este plano faz · **[Premissa]** = escolha de mecânica minha · **DD-n** = decidido por você · **DI-n** = decisão aberta, seguida pela minha recomendação |

> `AGENTS.md` (seção 5): "Não antecipar funcionalidades de fases futuras sem solicitação explícita." O pedido explícito existe para planejar (2026-12-12) e para construir (2026-12-13). Nada além das cinco fatias abaixo é construído.

---

## 1. Resumo

- **O problema:** o sistema hoje imagina uma feira num lugar só. Os dias da semana têm horário, mas não têm lugar; setores e boxes valem para a feira toda; todo associado com box aparece na vitrine todos os dias; e a mensalidade é a soma dos boxes. Numa feira itinerante, o cliente não sabe **onde** a feira está hoje, vê bancas que **não vão** naquele dia e pode reservar para um dia em que o feirante não estará lá. E a cobrança por dia de feira, que é a regra da associação dele, não existe.
- **A proposta, em 5 fatias:**
  1. **FI-S1 Lugares da feira:** cada dia da semana tem o seu lugar de costume (nome e endereço, com botão para o mapa), e a Diretoria marca exceções por data: "feira cancelada" ou "neste dia em outro lugar". A vitrine diz onde é a próxima feira.
  2. **FI-S2 Setores e boxes por lugar:** cada lugar tem os seus setores e boxes; o mesmo número de box pode existir em dois lugares; o feirante pode ter um box em cada lugar.
  3. **FI-S3 Dias da banca:** a Diretoria marca em quais dias da semana cada feirante vai (com data de início e de fim) e pode marcar "não vai nesta data".
  4. **FI-S4 Vitrine e reserva por dia e lugar:** a vitrine filtra as bancas por data; a reserva vai para a próxima data em que a banca está na feira; a reserva, o WhatsApp e a página de acompanhamento dizem onde retirar.
  5. **FI-S5 Regra de cobrança:** a associação escolhe entre **mensal por box** (como hoje), **por dia de feira** (a regra dele) ou **por dia e por lugar**. A cobrança continua uma por mês, agora com a conta detalhada.
- **Migração:** quem usa o sistema hoje não percebe nada até a Diretoria mudar algo: um lugar "Local da feira" recebe todos os dias, setores e boxes; cada associado com box passa a ir a todos os dias ativos; a regra de cobrança continua "mensal por box".
- **Conta do mês dele:** com R$ 32,50 por feira, quem vai só na quinta paga R$ 130,00 em mês de 4 quintas e R$ 162,50 em mês de 5 (valor exato, sem arredondar, como no comunicado da associação de Samambaia). Quem vai a mais de um lugar recebe uma mensalidade só no mês, com a soma de todos os lugares. Exemplo completo de Maria, João e José na seção 6.
- **Decisões abertas:** 10, na seção 8, todas seguidas pela opção mais conservadora.

---

## 2. Decisões que você já tomou (2026-12-13)

| # | Decisão | Como o plano aplica |
|---|---|---|
| **DD-1** | **Feira cancelada não paga** | Data com exceção "cancelada" não entra na conta de ninguém (FI-S5). Some da vitrine e da reserva (FI-S1, FI-S4) |
| **DD-2** | **Falta paga** | "Não vai nesta data" só tira a banca da vitrine e da reserva daquela data. A data continua na conta (FI-S3, FI-S5) |
| **DD-3** | **Quem marca os dias da banca: a Diretoria** | Só a Diretoria marca e desmarca os dias, na ficha do associado. O feirante só vê os seus dias na carteirinha (FI-S3) |
| **DD-4** | **Mudança no meio do mês: a cargo da Diretoria, paga proporcional** | Cada dia da banca tem data de início e de fim. A conta conta só as datas do mês dentro desse período. Ex.: Maria vai às quintas e, a partir de 19/04, também às segundas: paga as 5 quintas e as 2 segundas a partir de 19/04 (FI-S3, FI-S5) |
| **DD-5** | **Valor exato, sem arredondar** (R$ 162,50 em mês de 5 quintas a R$ 32,50) | **Mudou em 2026-12-13 a pedido dele**, depois do comunicado da associação de Samambaia (R$ 32,50 por feira: R$ 130,00 em mês de 4 quintas, R$ 162,50 em mês de 5). Antes o total era arredondado para baixo até o real inteiro (R$ 162,50 virava R$ 162); a `V17` tirou a caixa e o cálculo. Mensalidades já geradas não mudam e podem ter a linha "Arredondamento". Cada lugar cobra assim e, quem vai a mais de um lugar, paga a soma, numa mensalidade só |
| **DD-6** | **Setor e box mudam conforme o lugar** | Setores e boxes passam a pertencer a um lugar. Em cada lugar o feirante tem o box daquele lugar (FI-S2) |

---

## 3. O que existe hoje e onde a feira itinerante encosta

| Assunto | [Hoje] | Onde está | Com a feira itinerante |
|---|---|---|---|
| Dias de feira | `feira_dia`: um por dia da semana, abertura e fechamento, ativo. **Sem lugar** | RN-DIA, `V1`, `FeiraService` | Cada dia ganha o lugar de costume; exceções por data (FI-S1) |
| Próxima feira | Hoje, se ainda não fechou, senão o próximo dia ativo | `FeiraService.proxima` | Pula as datas canceladas e diz o lugar (FI-S1) |
| Setores | Nome único na feira toda; sem tipo de produto obrigatório | RN-BOX-01, `uk_setor_nome` | Nome único **por lugar** (FI-S2) |
| Boxes | Número único na feira toda, pertence a um setor, valor individual opcional | RN-BOX-01, `uk_box_numero` | Número único **por lugar** (FI-S2) |
| Vínculo box–associado | Um box tem no máximo um associado; o associado tem um ou mais boxes; histórico guardado | RN-BOX-02, 03, `box_vinculo` | Igual. O feirante pode ter um box em cada lugar (FI-S2) |
| Quem vai a cada dia | Implícito: todo associado com banca visível aparece todos os dias | `DiretorioPublico.visiveis` | Dias da banca, com início e fim, e "não vai nesta data" (FI-S3) |
| Vitrine | Todas as bancas visíveis, com "Box N · Setor" | `VitrineService`, `banca-publica.ts` | Filtro por data; banca mostra onde encontrar em cada dia (FI-S4) |
| Reserva | Para o próximo dia de feira aberto, horário dentro do funcionamento | RN-RES-03, `ReservaClienteService` | Para a próxima data **da banca**, com o lugar gravado na reserva (FI-S4) |
| Mensagem de WhatsApp | "confirmada para quinta, 15/04, às 12:00" | `MensagemDeReserva` | Acrescenta o lugar e o endereço (FI-S4) |
| Mensalidade | Soma dos boxes (valor padrão ou individual); gerada por mês, idempotente; valor gravado | RN-MEN-02, 03, `CalculoMensalidade`, `GeracaoMensalidades` | Três regras; conta detalhada (FI-S5) |
| Carteirinha, cartaz | Box e setor | `carteirinha.ts`, `cartaz.ts` | Box e setor com o lugar; dias da banca na carteirinha (FI-S2, FI-S3) |

---

## 4. Modelo de dados [Proposta]

| Tabela | Chega com | Campos | Regras |
|---|---|---|---|
| `local_feira` (nova) | FI-S1, `V12` | `nome` (único, até 80), `endereco` (até 200, opcional), `ativo`, `valor_por_feira` (FI-S5) | O link do mapa é **montado a partir do endereço** (`https://www.google.com/maps/search/?api=1&query=…`), sem chave nem serviço pago. Lugar em uso não é apagado, só desativado |
| `feira_dia` | FI-S1, `V12` | + `local_id` (obrigatório) | O lugar de costume daquele dia da semana |
| `feira_data_excecao` (nova) | FI-S1, `V12` | `data` (única), `tipo` (`CANCELADA` ou `OUTRO_LOCAL`), `local_id` (só em `OUTRO_LOCAL`), `motivo` (até 120) | Só para datas que teriam feira (dia da semana ativo). Datas passadas não mudam |
| `setor` | FI-S2, `V13` | + `local_id` (obrigatório) | Nome único por lugar |
| `box` | FI-S2, `V13` | + `local_id` (obrigatório, igual ao do setor) | Número único por lugar |
| `participacao` (nova) | FI-S3, `V14` | `associado_id`, `dia_semana` (1 a 7), `inicio`, `fim` (opcional) | Um período aberto por associado e dia da semana; histórico guardado (mesmo padrão do `box_vinculo`). Guarda o dia da semana, e não o `feira_dia`, porque os dias de feira são substituídos inteiros pela Diretoria |
| `ausencia` (nova) | FI-S3, `V14` | `associado_id`, `data`, `usuario_id`, `criado_em` | Uma por associado e data; só datas de hoje em diante |
| `reserva` | FI-S4, `V15` | + `local_nome`, `local_endereco` (cópia, opcionais) | A reserva guarda onde retirar, mesmo que o lugar mude depois. Reservas antigas ficam sem lugar |
| `configuracao_associacao` | FI-S5, `V16` | + `regra_cobranca` (`MENSAL_POR_BOX`, `POR_DIA`, `POR_DIA_E_LOCAL`), `valor_por_feira`, `arredondar_para_baixo` (tirada na `V17`, 2026-12-13) | Padrão: `MENSAL_POR_BOX`, como hoje |
| `lancamento_item` (nova) | FI-S5, `V16` | `lancamento_id`, `ordem`, `descricao` (até 200), `valor` | A conta detalhada. A soma dos itens é o valor do lançamento. Lançamentos antigos ficam sem itens |

**Migrations, na ordem de chegada:** `V12` (FI-S1), `V13` (FI-S2), `V14` (FI-S3), `V15` (FI-S4), `V16` (FI-S5), `V17` (sem arredondamento, 2026-12-13). Se o plano do contador de vendas for construído antes, a numeração segue a ordem de chegada.

---

## 5. Fatias [Proposta]

Mesmos princípios da Fase 2: cada fatia é uma jornada que alguém vê funcionando; a migration chega com o primeiro uso; cada fatia vem com testes de unidade, de integração (Testcontainers) e E2E no celular (360 px) e no computador, e com os guias atualizados; o CI da `main` fica verde antes da fatia seguinte.

### 5.1 Visão geral

| Fatia | Jornada (o que alguém vê funcionando) | Migration | Depende de |
|---|---|---|---|
| **FI-S1** | A Diretoria cadastra os lugares, escolhe o lugar de cada dia da semana e cancela ou muda o lugar de uma data; a vitrine mostra "Próxima feira: quinta, 15/04, Estacionamento de Samambaia", com o botão "Ver no mapa" | `V12` | — |
| **FI-S2** | A Diretoria cadastra setores e boxes dentro de cada lugar e vincula a Maria ao box 12 em Samambaia e ao box 3 no Estádio; a carteirinha mostra "Box 12 · Setor B · Samambaia" | `V13` | FI-S1 |
| **FI-S3** | Na ficha do associado, a Diretoria marca "Quinta" para a Maria a partir de uma data, e marca "não vai em 22/04" | `V14` | FI-S1 |
| **FI-S4** | O cliente escolhe "Qui 15/04 · Samambaia" na vitrine e só vê as bancas que vão; reserva na banca da Maria para a próxima quinta, e a confirmação e o WhatsApp dizem onde retirar | `V15` | FI-S2, FI-S3 |
| **FI-S5** | A Diretoria escolhe "Por dia de feira", R$ 32,50, gera abril, e a Maria vê "5 quintas em Samambaia: R$ 162,50", total R$ 162,50 (sem arredondamento desde 2026-12-13, `V17`) | `V16` | FI-S3 |

```mermaid
flowchart LR
  S1["FI-S1 Lugares"] --> S2["FI-S2 Setores e boxes por lugar"]
  S1 --> S3["FI-S3 Dias da banca"]
  S2 --> S4["FI-S4 Vitrine e reserva por dia"]
  S3 --> S4
  S3 --> S5["FI-S5 Regra de cobrança"]
```

### 5.2 FI-S1 — Lugares da feira e troca por data

- **Jornada:** em "Dias de feira", a Diretoria vê "Lugares da feira": cadastra "Estacionamento de Samambaia" com o endereço. Em cada dia da semana escolhe o lugar de costume. Em "Mudanças por data", escolhe 21/04/2027 e marca "Feira cancelada" (motivo: feriado), ou 06/05/2027 e "Em outro lugar: Praça do Riacho Fundo".
- **Vitrine:** no alto, "Próxima feira: quarta, 14/04, das 07:00 às 13:00, Praça do Riacho Fundo" e "Ver no mapa". A lista "Dias e horários" mostra o lugar de cada dia e as próximas mudanças (cancelada, outro lugar).
- **API:** `GET/POST/PUT /admin/lugares`, `GET/POST/DELETE /admin/feira/excecoes`; `PUT /admin/feira/dias` aceita `localId` em cada dia (sem `localId`, o dia mantém o lugar que já tinha, ou recebe o primeiro lugar ativo); `GET /public/feira` passa a trazer o lugar de cada dia, a próxima feira com o lugar e as mudanças dos próximos 60 dias.
- **Migration `V12`:** `local_feira`, `feira_dia.local_id`, `feira_data_excecao`. Cria o lugar "Local da feira" (sem endereço) e o põe em todos os dias que já existem.
- **Pronto quando:**
  1. Data cancelada não é "próxima feira"; a próxima passa a ser a data seguinte com feira.
  2. Data "em outro lugar" mostra o outro lugar na vitrine.
  3. Exceção numa data sem feira (dia da semana inativo) ou passada é recusada.
  4. Lugar de costume de algum dia não pode ser desativado.
  5. O botão do mapa só aparece com endereço, e o endereço vai codificado no link (sem montar endereço com texto cru).
  6. Toda mudança fica na `auditoria`.

### 5.3 FI-S2 — Setores e boxes por lugar

- **Jornada:** em "Setores e boxes", a Diretoria escolhe o lugar no alto e vê só os setores e boxes dele. Cria "Setor B" e o box 12 em Samambaia; o box 12 também pode existir no Estádio. Na ficha do associado, "Vincular box" mostra os boxes livres agrupados por lugar.
- **Carteirinha, vitrine, cartaz e cobrança:** o box aparece como "Box 12 · Setor B · Samambaia". O cartaz lista os boxes com o lugar.
- **Posição no mapa (pedido de 2026-12-17):** cada box pode ter latitude e longitude, marcadas pelo feirante dono ou pela Diretoria. Ver `docs/plano-posicao-do-box.md`.
- **API:** `POST /admin/setores` aceita `localId` (sem ele, o primeiro lugar ativo, para não quebrar quem já usa); `GET /admin/setores` e `/admin/boxes` aceitam `?localId=`; os boxes trazem `local`.
- **Migration `V13`:** `setor.local_id` e `box.local_id` (com chave estrangeira composta para o box ficar no lugar do setor); troca a unicidade de nome e número para "por lugar". Tudo o que existe vai para o lugar da `V12`.
- **Pronto quando:**
  1. Mesmo número de box em dois lugares é aceito; repetido no mesmo lugar é recusado.
  2. O box não muda de lugar (setor de outro lugar é recusado).
  3. A Maria vinculada a um box em cada lugar vê os dois, cada um com o lugar.
  4. Mensalidade "mensal por box" continua igual (soma dos boxes) — nada muda para quem não mexer.

### 5.4 FI-S3 — Dias da banca e "não vai nesta data"

- **Jornada:** na ficha do associado, a Diretoria abre "Dias na feira", marca "Quinta (Estacionamento de Samambaia)" e informa "a partir de" (padrão: hoje). Para tirar um dia, informa "até". Em "Não vai nestas datas", adiciona 22/04. A carteirinha do feirante mostra "Seus dias: quinta, Estacionamento de Samambaia" e as próximas datas em que ele não vai.
- **API:** `GET/POST /admin/associados/{id}/participacoes`, `PUT /admin/associados/{id}/participacoes/{pid}/fim`, `GET/POST/DELETE /admin/associados/{id}/ausencias`; a carteirinha traz `dias` e `ausencias`.
- **Migration `V14`:** `participacao` e `ausencia`. Cada associado com box vigente passa a ir a **todos os dias ativos**, a partir do 1º dia do mês da migração (é o que acontece hoje na prática).
- **Pronto quando:**
  1. Dia já marcado para o associado não é marcado de novo (conflito com orientação).
  2. "Até" antes do "a partir de" é recusado.
  3. "Não vai" numa data passada, numa data em que ele não vai ou repetida é recusado.
  4. Feirante não marca nem desmarca nada (403).
  5. Histórico preservado e auditado.

### 5.5 FI-S4 — Vitrine e reserva por dia e lugar

- **Vitrine:** abaixo da busca, uma fila de botões com as próximas datas de feira dos próximos 7 dias ("Qui 15/04 · Samambaia") e "Todas as bancas" (o padrão, para quem chega pelo QR ou por um link continuar vendo tudo). Ao escolher uma data, só aparecem as bancas que vão nela (dia da banca vigente, sem "não vai", data não cancelada).
- **Página da banca:** "Onde encontrar": cada dia da semana com o lugar e o box, e a próxima data, com "Ver no mapa".
- **Reserva:** a reserva vai para a **próxima data da banca** (o próximo dia dela que não está cancelado nem marcado como "não vai"). Banca sem nenhum dia marcado continua como hoje (próximo dia de feira). A tela de reserva diz "Para quinta, 15/04, no Estacionamento de Samambaia". A reserva guarda o nome e o endereço do lugar.
- **WhatsApp e acompanhamento:** "…foi confirmada para quinta, 15/04, às 12:00, no Estacionamento de Samambaia (endereço). Pode retirar na banca." A página `/reserva/CODIGO` mostra o lugar e o mapa, e "A feira deste dia foi cancelada" se a data for cancelada depois.
- **API:** `GET /public/vitrine?data=AAAA-MM-DD`; a banca pública traz `onde` (dias, lugares, boxes) e `proximaData`; a reserva e o acompanhamento trazem `local`.
- **Migration `V15`:** `reserva.local_nome`, `reserva.local_endereco`.
- **Pronto quando:**
  1. Com a data de quinta escolhida, a banca de quem só vai na segunda não aparece.
  2. Banca com "não vai" naquela data não aparece nela, e a reserva pula para a data seguinte.
  3. Reserva numa banca cujo dia é só quinta vai para a próxima quinta, com o horário de quinta.
  4. A mensagem de WhatsApp e o acompanhamento dizem o lugar; reservas antigas (sem lugar) continuam funcionando.
  5. O JS inicial continua no orçamento.

### 5.6 FI-S5 — Regra de cobrança e conta detalhada

- **Configuração:** em "Configuração de cobrança", a Diretoria escolhe a regra:
  - **Mensal por box** (como hoje): soma dos boxes, com o valor padrão ou o valor próprio de cada box.
  - **Por dia de feira:** valor por feira × número de datas do mês em que a banca estava marcada para ir.
  - **Por dia e por lugar:** igual, mas cada lugar pode ter o seu valor por feira (sem valor próprio, usa o valor padrão por feira).
  - ~~Arredondar para baixo até o real inteiro~~: tirado em 2026-12-13 (DD-5). O total é o valor exato.
- **Como a conta é feita (regras por dia):** para cada data do mês, conta 1 feira se o associado tinha aquele dia da semana vigente naquela data (`inicio ≤ data ≤ fim`) e a data **não** está cancelada. "Não vai" conta (DD-2). Data "em outro lugar" conta com o valor do lugar onde a feira aconteceu. O total é a soma, no valor exato (sem arredondamento desde 2026-12-13).
- **Conta detalhada:** cada mensalidade gerada guarda os itens. O feirante vê em "Mensalidades" e a Diretoria vê no lançamento:
  - "Quintas no Estacionamento de Samambaia (01, 08, 15, 22, 29/04): 5 × R$ 32,50 = R$ 162,50"
  - "Feira de 21/04 cancelada: não cobrada"
- **Prévia da geração:** diz a regra usada e o total; associados sem nenhuma data no mês ficam de fora com o motivo "Sem feira no mês".
- **Cancelar uma data depois da geração (DI-3):** a tela de exceções avisa quantas mensalidades daquele mês já existem. As que estão **em aberto** a Diretoria cancela e gera de novo (as duas ações já existem; a nova sai com o valor certo). As **pagas** ela acerta com o feirante, e o sistema mostra a lista.
- **Migration `V16`:** regra, valor por feira e arredondamento (tirado pela `V17`) em `configuracao_associacao`; `local_feira.valor_por_feira`; `lancamento_item`.
- **Pronto quando:**
  1. Os exemplos da seção 6 dão exatamente os valores da tabela (teste de unidade com abril de 2027).
  2. Mês de 4 quintas: R$ 130,00; de 5 quintas: R$ 162,50 (valor exato desde 2026-12-13).
  3. Data cancelada não entra; "não vai" entra; dia marcado a partir do meio do mês conta só daí em diante.
  4. Com a regra "mensal por box", a mensalidade é igual à de hoje e ganha um item por box.
  5. Sem valor por feira configurado, a geração por dia é recusada com mensagem clara (como hoje sem valor padrão).
  6. A geração continua idempotente.

---

## 6. Exemplo: a conta de abril de 2027

Abril de 2027 tem 4 segundas (05, 12, 19, 26), 4 terças (06, 13, 20, 27), 4 quartas (07, 14, 21, 28) e **5 quintas** (01, 08, 15, 22, 29). A quarta 21/04 é feriado (Tiradentes) e a Diretoria marcou a feira daquele dia como **cancelada**.

| Lugar de costume | Dia |
|---|---|
| Estacionamento do estádio (Brasília) | Segunda |
| Estacionamento do metrô (Ceilândia) | Terça |
| Praça do Riacho Fundo | Quarta |
| Estacionamento de Samambaia | Quinta |

Quem vai:
- **Maria:** só quinta. A Diretoria marcou "não vai em 22/04".
- **João:** todos os dias.
- **José:** segunda, quarta e quinta. A Diretoria marcou "não vai em 12/04".

### 6.1 Regra "por dia de feira", R$ 32,50 por feira

Valores exatos, sem arredondar (DD-5, revista em 2026-12-13).

| Associado | Datas contadas | Conta e total |
|---|---|---|
| Maria | 5 quintas (a falta de 22/04 conta, DD-2) | 5 × 32,50 = **R$ 162,50** |
| João | 4 seg + 4 ter + 3 qua (21/04 cancelada) + 5 qui = 16 | 16 × 32,50 = **R$ 520,00** |
| José | 4 seg (a falta de 12/04 conta) + 3 qua + 5 qui = 12 | 12 × 32,50 = **R$ 390,00** |

**Mudança no meio do mês (DD-4):** se a Diretoria marcar para a Maria também a segunda, "a partir de 19/04", ela paga 5 quintas + 2 segundas (19 e 26) = 7 × 32,50 = **R$ 227,50**.

**Mês de 4 quintas** (maio de 2027: 06, 13, 20, 27): a Maria paga 4 × 32,50 = **R$ 130,00**, como ele paga hoje.

### 6.2 Regra "por dia e por lugar"

Valores de exemplo: Estádio R$ 40,00, Ceilândia R$ 30,00, Riacho Fundo R$ 25,00, Samambaia R$ 32,50.

Cada lugar cobra o seu valor e quem vai a mais de um lugar paga a soma, numa mensalidade só no mês; a conta detalhada mostra uma linha para cada lugar.

| Associado | Conta e total |
|---|---|
| Maria | 5 × 32,50 = **R$ 162,50** |
| João | 4 × 40 + 4 × 30 + 3 × 25 + 5 × 32,50 = 160 + 120 + 75 + 162,50 = **R$ 517,50** |
| José | 4 × 40 + 3 × 25 + 5 × 32,50 = 160 + 75 + 162,50 = **R$ 397,50** |

### 6.3 Regra "mensal por box" (como hoje)

Com o valor padrão de R$ 130 por box e um box em cada lugar onde a pessoa vai: Maria (1 box) R$ 130; João (4 boxes) R$ 520; José (3 boxes) R$ 390. Uma associação que cobra **uma taxa só por mês**, qualquer que seja o número de lugares, deixa o valor próprio dos boxes extras em zero (o "zero isenta o box" já existe), ou usa um valor próprio no box principal (DI-5).

---

## 7. Migração dos dados atuais

| Hoje | Depois | Efeito visível |
|---|---|---|
| Dias de feira sem lugar | Todos no lugar "Local da feira", sem endereço (`V12`) | A vitrine mostra "Local da feira" até a Diretoria dar o nome e o endereço certos |
| Setores e boxes da feira toda | Todos no "Local da feira" (`V13`) | Nenhum |
| Associado com box vai implicitamente a todos os dias | Dias da banca: todos os dias ativos, a partir do 1º dia do mês (`V14`) | Nenhum; a Diretoria ajusta quem vai a cada dia |
| Reservas sem lugar | Continuam sem lugar (`V15`) | Mensagens antigas continuam iguais |
| Mensalidade pela soma dos boxes | Regra "mensal por box" (`V16`) | Nenhum valor muda; mensalidades antigas ficam sem itens |

Nenhuma migration antiga muda. Cada migration é testada com dados (Testcontainers), como nas fatias anteriores.

---

## 8. Decisões abertas, seguidas pela minha recomendação

Você pediu para eu seguir a recomendação mais conservadora nas que ainda não respondeu. Qualquer uma pode ser trocada depois; as que mudam dados dizem o custo de trocar.

| # | Decisão | Recomendação seguida | Exemplo | Trocar depois |
|---|---|---|---|---|
| **DI-1** | Quem marca "não vai nesta data" | **Só a Diretoria**, como os dias (DD-3). O feirante avisa a Diretoria | O José avisa que não vai em 12/04; a Diretoria marca | Fácil: abrir a mesma ação ao feirante |
| **DI-2** | O que acontece com as reservas de uma data cancelada ou com "não vai" | **Nada automático:** a reserva continua; a Diretoria vê quantas reservas a data tem antes de cancelar; o feirante vê o aviso na reserva e avisa o cliente pelo WhatsApp; a página de acompanhamento diz que a feira daquele dia foi cancelada; no fim do dia ela expira ou encerra como hoje | Chove em 15/04 e a feira é cancelada: a reserva da Joana continua pendente, mostra "Feira cancelada" e a Maria avisa a Joana | Médio: recusar sozinho mudaria a máquina de estados |
| **DI-3** | Quando a conta do mês é calculada, e o que fazer se a feira for cancelada depois | **Como hoje:** a Diretoria gera no começo do mês, com as datas planejadas. Cancelou depois: as em aberto ela cancela e gera de novo (já existe); as pagas aparecem numa lista para ela acertar com o feirante. Sem crédito automático | Abril gerado em 01/04; 21/04 cancelada em 19/04: o João (em aberto) tem a mensalidade refeita com R$ 520; se já tivesse pago R$ 552,50, aparece "pago a mais: R$ 32,50" | Médio: crédito automático no mês seguinte é uma fatia nova |
| **DI-4** | Regra do arredondamento | ~~Para baixo, até o real inteiro, no total do mês, com uma chave para desligar~~. **Trocada em 2026-12-13 a pedido dele: sem arredondamento**, o total é o valor exato; a chave saiu da tela (`V17`) | R$ 162,50 fica R$ 162,50 | Feito |
| **DI-5** | Mensal por box com box em vários lugares | **Um valor por box, como hoje**, para nenhuma conta mudar na migração | João com 4 boxes paga 4 × R$ 130; para cobrar uma taxa só, a Diretoria zera os boxes extras | Fácil |
| **DI-6** | Mensal por box com entrada no meio do mês | **Como hoje:** conta os boxes vigentes no dia da geração; ajuste por taxa avulsa | A Maria ganha um box em 19/04, depois da geração: paga a partir de maio | Fácil |
| **DI-7** | Feira extra numa data que não é dia de feira (feriado, evento) | **Fora por agora:** exceção só cancela ou muda o lugar de uma data que já teria feira | Feira num sábado de festa: a Diretoria avisa por comunicado | Médio: novo tipo de exceção |
| **DI-8** | Box quando a feira muda de lugar só numa data | **Sem box naquela data:** a vitrine mostra o lugar e não mostra box | Em 06/05 a quinta vai para o Riacho Fundo: a banca da Maria aparece sem box | Fácil |
| **DI-9** | Para quando o cliente reserva | **Só para a próxima data da banca** (como hoje é só a próxima feira) | Segunda, a Joana reserva na banca da Maria: vai para quinta | Médio: escolher entre datas muda a tela de reserva |
| **DI-10** | Mecânica | **Um documento só** (este), com as escolhas de cada fatia anotadas aqui, em vez de um documento por fatia | — | — |

---

## 9. Impacto nos documentos, guias e testes

### 9.1 Documentos aprovados

| Documento | Mudança |
|---|---|
| `docs/prd.md` | RN-BOX-01 e 02 (por lugar), RN-DIA (lugar e exceções), RN-MEN-01 a 03 (regras), RN-RES-03 (próxima data da banca), RN-VIT-02 e 07 (lugar), PM-4, novas RN-LOC (lugares) e RN-PAR (dias da banca) |
| `docs/architecture.md` | Tabelas novas em 3.2; `ProximoDiaDeFeira` com lugar |
| `docs/roadmap-fases.md` | "Feira itinerante" como frente nova, apontando para este plano |

### 9.2 Guias e manual (e os PDFs em `sistema-feirante/guias/`)

| Guia | Seções |
|---|---|
| `guia-da-associacao.md` | Primeiros passos (lugares antes de setores), Setores e boxes por lugar, Dias de feira com lugar e mudanças por data, Dias na feira do associado, Cobrança com as três regras |
| `guia-do-feirante.md` | Carteirinha com os dias e os boxes por lugar, cartaz, mensalidade detalhada |
| `manual-diretoria.md` | Passo a passo de lugares, exceções, dias da banca, "não vai", regra de cobrança e o que fazer ao cancelar uma data já cobrada |
| `gate-de-piloto.md` | Passo 1 (lugares e dias da banca) e passo 2 (regra de cobrança e valor por feira) |

### 9.3 Testes E2E

| Fatia | Novo | Ajustado |
|---|---|---|
| FI-S1 | `lugares.spec.ts` (cadastro, lugar do dia, exceção cancelada e outro lugar, vitrine com mapa) | `dias-de-feira.spec.ts` (lugar no dia); `abrirFeiraTodoDia` mantém o lugar de cada dia |
| FI-S2 | — | `estrutura.spec.ts` (filtro por lugar, mesmo número em dois lugares), `ficha-associado.spec.ts`, `carteirinha.spec.ts`; `criarSetor` aceita o lugar |
| FI-S3 | `dias-da-banca.spec.ts` | `carteirinha.spec.ts` (seus dias) |
| FI-S4 | `vitrine-por-dia.spec.ts` | `reserva.spec.ts` e `acompanhar-reserva.spec.ts` (lugar na confirmação) |
| FI-S5 | `cobranca-por-dia.spec.ts`, num projeto do Playwright que roda **depois** dos outros, porque a regra de cobrança é única da feira e mudaria as gerações de outros testes | `cobranca-diretoria.spec.ts` (itens da conta) |

Datas de exceção nos E2E ficam longe (mais de 30 dias à frente), para não mexer na "próxima feira" que os testes de reserva usam.

---

## 10. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-FI-1 | A Diretoria esquece de cadastrar os lugares e a vitrine mostra "Local da feira" | O gate de piloto e o manual pedem os lugares no passo 1; o nome padrão é neutro |
| R-FI-2 | A Diretoria esquece de marcar os dias de quem entrou depois da migração, e a banca some da vitrine filtrada | "Todas as bancas" é o padrão da vitrine; a ficha do associado mostra "Sem dias marcados" em destaque |
| R-FI-3 | Cancelar uma data depois de cobrar deixa contas pagas a mais | Aviso na hora de cancelar e lista das pagas (DI-3) |
| R-FI-4 | Regra de cobrança trocada no meio do ano muda o valor do mês seguinte sem aviso | A prévia da geração diz a regra e o total; a troca fica na auditoria |
| R-FI-5 | Mudança grande no modelo (setor e box por lugar) quebra telas antigas | Fatias pequenas; a API aceita os pedidos antigos sem lugar (usa o primeiro lugar) |

---

## 11. Andamento

| Fatia | Estado |
|---|---|
| Plano | Este documento |
| FI-S1 | Na main (2026-12-13). Escolhas da construção: o motivo da mudança fica só para a Diretoria (a vitrine mostra só a data, o tipo e o lugar); a próxima feira procura até 60 dias à frente; um lugar não pode ser desativado enquanto é de costume de algum dia ou está numa mudança futura; a tela nova se chama **Lugares** no menu (rota `/diretoria/lugares`) |
| FI-S2 | Na main (2026-12-13). Escolhas da construção: o setor não muda de lugar depois de criado; a tela **Setores e boxes** abre no lugar ativo cadastrado primeiro (o mesmo que a API usa sem `localId`); lugar desativado só aparece na escolha se ainda tiver setores; "Vincular box" agrupa os livres por lugar quando há mais de um; na ficha, na vitrine e no cartaz o lugar aparece junto do box ("Box 12 · Setor B · Samambaia"); na carteirinha ele só aparece quando o feirante tem boxes em mais de um lugar, para a carteirinha continuar cabendo na tela do celular sem rolar |
| FI-S3 | Na main (2026-12-13). Escolhas da construção: "Até" é o último dia em que ele vai (inclusive); um dia encerrado não é reaberto, a Diretoria marca de novo com data depois do fim; "A partir de" aceita data passada, para registrar uma mudança atrasada; "não vai" passada fica no histórico e não pode ser tirada; a carteirinha mostra os dias que valem hoje ou vão valer e as 3 próximas datas sem ir, e não mostra nada quando não há dias marcados (para continuar cabendo na tela); a seção **Dias na feira** fica na ficha do associado, depois dos boxes; os dias marcados de um dia de feira desativado ficam guardados, mas saem da carteirinha |
| FI-S4 | Na main (2026-12-13). Escolhas da construção: o filtro por data usa os endereços que já existiam (`/public/bancas?data=` e `/public/produtos?data=`) em vez de um endereço novo; banca sem dias marcados aparece em todas as datas e reserva para a próxima feira; "não vai" tira a banca da data e a reserva pula para a seguinte; o box da data é o do lugar com o mesmo nome; a confirmação no WhatsApp ganha a frase "Local: nome, endereço."; feira cancelada com reservas não muda nada sozinha (DI-2): o feirante vê o aviso na reserva, o cliente vê no acompanhamento e a Diretoria vê quantas reservas a data tinha ao cancelar |
| FI-S5 | Na main (2026-12-13). Escolhas da construção: a regra fica na **Configuração de cobrança** ("Como a mensalidade é calculada?") e trocar só vale para as mensalidades geradas depois; nas regras por dia o valor padrão por box não é exigido, o valor por feira é; os dias da semana que contam são os dias de feira ativos no dia da geração; datas canceladas em que a banca iria aparecem na conta como linha informativa ("Feira de 21/04 cancelada: não cobrada"); associado com todos os boxes em zero continua isento; associado sem data no mês fica de fora da geração com o motivo "sem feira no mês"; a conta detalhada vale também para a regra mensal por box (uma linha por box); mensalidades geradas antes da FI-S5 não têm conta detalhada; o valor do lugar se edita em **Lugares** (endereço próprio na API); DI-3: ao cancelar uma data com a regra por dia, a mensagem diz quantas mensalidades do mês estão em aberto e quais já foram pagas, por nome; o E2E `cobranca-por-dia.spec.ts` roda num projeto do Playwright que depende dos outros dois e devolve a regra mensal por box no fim |
| Sem arredondamento | 2026-12-13, a pedido dele (comunicado de Samambaia: R$ 32,50 por feira, R$ 162,50 em mês de 5 quintas). Migration `V17` tira `arredondar_para_baixo`; o cálculo por dia dá o valor exato; a caixa "Arredondar o total do mês para baixo" sai da Configuração de cobrança e da API (um app antigo que ainda mande o campo não é recusado: o campo é ignorado). Mensalidades já geradas não mudam, nem o valor nem a linha "Arredondamento" da conta. DD-5 e DI-4 revistas. Guias e manual com R$ 162,50 |
