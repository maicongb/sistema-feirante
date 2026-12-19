# Plano Detalhado da Fatia S6 — A Diretoria configura a cobrança, gera as mensalidades e dá baixa

| Campo | Valor |
|---|---|
| Versão | 1.0 (**para revisão, antes do código**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seções 2.5, 3.3 S6 e S7, 3.4, 4.2 Q-3 e Q-4), `docs/prd.md` v1.2 (D2, D3, D4, RN-MEN-01 a 09, RN-STA, US-11 a 16, RNF-SEG-07), `docs/architecture.md` (3.2, 3.3, 3.5, 6.1, 6.3 a 6.5, AR-5, AR-9, AR-10), `docs/s4-reserva.md` (P-2 e seção 10, o que foi adiado para a S6), `docs/s5-expiracao-anonimizacao.md` (seção 3.1, numeração das migrations), `docs/ux-tokens.md`, `docs/roadmap-fases.md` |
| Decisões aplicadas | D-1 (a migration desta fatia é a **4**, `V4__cobranca.sql`), D-3 (tokens de UX), Q-4 do PO (parte da S4 já respondida: a configuração nasceu só com o limite de reservas) |
| Estado | **Aprovada em 11/12 e em implementação (sem commit).** Decisões Q-1 a Q-11 fechadas na seção 14; diferenças do plano na seção 15 |
| Convenção | **[Premissa]** = escolha de mecânica onde o plano não decide, a confirmar no review · **Pergunta aberta (Q-n)** = decisão de produto ou de escopo que precisa de você antes do código, com a minha recomendação |

> **Nome do arquivo.** O roadmap não fixa o nome do plano da S6. Segui o padrão `s<N>-<jornada>.md` e escolhi `s6-cobranca-diretoria.md`, e não `s6-cobranca-pix.md`, porque **o Pix só é configurado na S6** (a chave é um campo de texto). Copiar a chave e informar o pagamento são da S7.

> **Atenção ao escopo (Q-1).** O pedido de planejamento cita, na S6, o fluxo do feirante (ver cobranças, copiar chave ou payload Pix, consultar situação) e o efeito na suspensão. O plano do PO, aprovado, põe isso na **S7** (US-17, 18 e 19, rotina de inadimplência, tolerância na vitrine) e `AGENTS.md` pede para não antecipar fatias. **Este plano segue o PO: a S6 é só da Diretoria.** A seção 1.5 diz exatamente onde fica a fronteira, e a Q-1 pede a sua confirmação. Se você preferir puxar parte do feirante para a S6, o custo está descrito lá.

---

## 1. Objetivo e escopo

### 1.1 Jornada
A Diretoria abre "Cobrança" e preenche a configuração: valor padrão por box, dia de vencimento, tolerância, chave Pix e WhatsApp da associação. Ajusta o valor de um box específico. Escolhe um mês, vê uma **prévia** (quantos associados, valor total) e gera as mensalidades: cada associado recebe **uma** mensalidade, a soma dos valores dos seus boxes. Gerar de novo o mesmo mês não duplica nada. Lança uma taxa avulsa para um associado. Quando o dinheiro chega, dá **baixa** (data e forma), pode **estornar** a baixa e pode **cancelar** um lançamento aberto. Na lista de associados e na ficha vê, para cada um, o **valor em aberto** e o **valor vencido**, e filtra quem está em atraso. Tudo que muda dinheiro ou configuração fica registrado com autor e data.

### 1.2 Histórias

| História | Na S6 |
|---|---|
| US-11 Configurar parâmetros de cobrança | Completa. Os valores ficam gravados e valem para os **novos** lançamentos |
| US-12 Ajustar valor individual por box | Completa. O endpoint `PUT /admin/boxes/{id}/valor` já está no contrato da Arquitetura 6.4, mas **não foi construído** (o `Box` registra "o valor individual é da S6") |
| US-13 Gerar mensalidades do mês | Completa, idempotente, com prévia (Q-6) |
| US-14 Lançar taxa avulsa | Completa |
| US-15 Dar baixa manual | **Parcial:** baixa, estorno, cancelamento e auditoria. **O critério "a baixa devolve o associado a `ativo`" fecha na S7**, junto da rotina que o marca `inadimplente` (PO, seção 2.5) |
| US-16 Visão da situação para a Diretoria | **Parcial:** valor em aberto, valor vencido e filtro "em atraso" calculado a partir dos lançamentos. **O filtro "pagamento informado" fecha na S7**, quando existir quem informe (PO, seção 2.5) |

### 1.3 Pronto quando (plano do PO, com a prévia e o recorte da S7)
1. Dia de vencimento fora de 1 a 28 é recusado; tolerância sem valor assume 15 dias.
2. A mensalidade do associado é a soma dos valores dos seus boxes (padrão ou ajustado).
3. Gerar o mesmo mês duas vezes **não duplica**; associado `suspenso` não recebe lançamento automático.
4. Baixa registra data, forma e autor; estorno volta ao estado anterior e fica auditado; baixar duas vezes é recusado.
5. A lista filtra por situação e mostra o valor em aberto de cada associado.

A seção 9 detalha cada critério em passos verificáveis e diz onde é provado.

### 1.4 Fora da S6 (não construir agora)
- **Tudo o que é do feirante** (S7): `GET /feirante/situacao`, `/feirante/lancamentos`, `/feirante/pagamento`, `POST .../pagamento-informado`, telas de mensalidades, "Copiar chave Pix", "Informar pagamento / Enviar no WhatsApp", alerta de tolerância, a fila offline dessas ações.
- **Rotina diária de inadimplência (00:10)** *(superado na S7: a rotina, o recálculo a cada baixa, estorno e cancelamento, e o efeito da tolerância na vitrine foram construídos; ver `s7-cobranca-feirante-e-inadimplencia.md`, seção 14)* e **qualquer mudança automática de `status` ou de `visivel_vitrine`** (S7). Na S6 o `Associado.mudarStatus` **não muda**.
- **Recalcular visibilidade quando a tolerância é alterada.** A Arquitetura 6.5 diz que `PUT /admin/configuracao` "recalcula visibilidade". Isso só faz sentido com a regra de tolerância, que é da S7. Na S6 a tolerância é **guardada e validada, sem efeito** (nota para a Arquitetura 6.5).
- **Filtro "pagamento informado"** em `/admin/lancamentos` e na lista de associados (S7). A coluna `pagamento_informado_em` nasce na migration (a Arquitetura a lista na tabela `lancamento` e migration não se altera depois de aplicada), mas **nada a escreve nem a lê** na S6.
- Pix dinâmico, QR Code, Copia e Cola gerado pelo sistema, PSP, gateway, conciliação, cobrança automática, comprovante e qualquer upload (RN-MEN-08, D2, Fase 2). Ver Q-2.
- Relatórios financeiros, exportação, recibos, juros, multa e desconto (PRD seção 5).
- Parcelamento, lançamento recorrente que não seja a mensalidade, cobrança por feirante em lote além da geração mensal.
- Comunicados (S8), cache offline de lançamentos (S9).
- Mexer em reservas (S4/S5). A leitura do limite de pendentes continua como está.

### 1.5 Fronteira S6 × S7 (resumo)

| Assunto | S6 (esta) | S7 |
|---|---|---|
| Configuração (valor, vencimento, tolerância, Pix, WhatsApp) | Grava, valida, audita | Lê para exibir ao feirante e para a tolerância |
| Lançamentos | Cria, lista, baixa, estorna, cancela | Feirante lê os seus e "informa pagamento" |
| `vencido` | **Calculado** na leitura (`EM_ABERTO` com vencimento anterior a hoje no fuso da feira) | Mesma regra, mais a rotina que grava `inadimplente` |
| `associado.status` e `visivel_vitrine` | **Intocados** | Rotina diária e recálculo imediato na baixa, estorno e mudança da tolerância |
| Suspensão | Só **respeita**: não gera mensalidade automática para `suspenso`; avulsa é permitida (RN-MEN-03) | Regra de visibilidade e reserva (RN-STA, PM-1) |
| Pix | Chave guardada como texto, **só a Diretoria a vê** | Feirante copia a chave |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Linha de base.** Registrar no PR a contagem atual de testes (backend, frontend, E2E) e o tamanho do JS inicial (`npm run check:bundle`) antes de mexer | Números anotados no PR, de onde o resto compara |
| 2 | **Migration 4** (`V4__cobranca.sql`): colunas novas em `configuracao_associacao` e a tabela `lancamento` com seus `CHECK` e índices (seção 3) | A aplicação sobe do zero. `MigracaoIT` passa a esperar `lancamento` e as colunas novas, e a linha única da configuração continua com `limite_reservas_pendentes = 3` |
| 3 | **Configuração** (módulo `associacao`): `GET`/`PUT /admin/configuracao`, validações, auditoria e a interface `associacao.api` que o módulo `cobranca` lê | `ConfiguracaoCobrancaIT` (seção 9) |
| 4 | **Valor individual por box** (US-12): `PUT /admin/boxes/{id}/valor` e a lista de boxes devolvendo o valor | `ValorPorBoxIT` |
| 5 | **Módulo `cobranca`: modelo e cálculo.** `Lancamento`, cálculo da mensalidade (soma por box) e do "vencido", sem tocar o banco | `CalculoMensalidadeTest` e `VencidoCalculadoTest` (unitários, sem Spring) |
| 6 | **Regras de arquitetura** para `cobranca`: depende só de `associacao.api` e `shared`; ninguém depende dele; `associacao` não o conhece (seção 4) | `ArquiteturaTest` verde com as regras novas |
| 7 | **Geração de mensalidades** (US-13): prévia e geração idempotente, `INSERT ... ON CONFLICT DO NOTHING` sobre o índice único parcial | `GeracaoMensalidadesIT` (inclui geração simultânea) |
| 8 | **Taxa avulsa e listagem** (US-14): `POST` e `GET /admin/lancamentos` com filtros e paginação | `LancamentoAvulsoIT`, `ListaLancamentosIT` |
| 9 | **Baixa, estorno e cancelamento** (US-15 parcial), com linha bloqueada e auditoria | `BaixaEstornoIT`, `AuditoriaCobrancaIT` |
| 10 | **Situação para a Diretoria** (US-16 parcial): valor em aberto e vencido em `GET /admin/associados`, filtro "em atraso", sem N+1 | `SituacaoDiretoriaIT` |
| 11 | **Garantia de não efeito:** as operações da S6 não mudam `status` nem `visivel_vitrine` | `CobrancaNaoMudaStatusIT` |
| 12 | **Frontend:** utilitário de dinheiro, T-A8 (configuração), valor por box em T-A5, T-A9 (cobranças), colunas e filtro em T-A2 e bloco em T-A4, menu "Cobrança" (seção 7) | Specs de cada tela; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` seguem verdes |
| 13 | **E2E** da Diretoria (seção 9, `cobranca-diretoria.spec.ts`) | Verde contra a stack real, em modo serial |
| 14 | **Documentação:** fechar este plano (estado, diferenças), notas na Arquitetura (3.2, 3.5, 6.1, 6.5), README e roadmap | Revisão por leitura; links e números conferem com o código |
| 15 | **Suítes completas** (backend com `-Duser.timezone=UTC` no JDK 25, frontend, build com limite de bundle, E2E) | Tudo verde e o JS inicial dentro do orçamento (seção 8) |

---

## 3. Banco de dados: migration 4 (`V4__cobranca.sql`) [Premissa P-1]

A `V3__reservas.sql` já foi aplicada e é imutável (Arquitetura 3.5). A S6 entra com a **migration 4**, como o PO previu (seção 3.4). O arquivo ainda **não existe**; esta seção só descreve o que ele conterá.

### 3.1 `configuracao_associacao`: colunas novas
A tabela nasceu na S4 só com `id`, `limite_reservas_pendentes` e `atualizado_em`. A S6 acrescenta, **sem mexer nas colunas existentes**:

| Coluna | Tipo | Valor inicial | Restrição |
|---|---|---|---|
| `valor_padrao_box` | `numeric(10,2)` | **nulo** | nulo ou `> 0` |
| `dia_vencimento` | `smallint` | **nulo** | nulo ou entre 1 e 28 (RN-MEN-01) |
| `tolerancia_dias` | `int` | **15** (obrigatória) | entre 0 e 90 [Premissa: teto 90 proposto, a Arquitetura só diz `>= 0`; ver Q-7] |
| `chave_pix` | `varchar(77)` | **nulo** | tamanho máximo do campo de chave do BR Code |
| `whatsapp_associacao` | `varchar(14)` | **nulo** | nulo ou `^\+55[0-9]{10,11}$` (mesmo padrão do telefone do associado) |

Valores iniciais: ver **Q-3**. Valor, vencimento, Pix e WhatsApp começam **vazios** porque são dados reais da associação (insumo F-10 do PO) e inventar um valor padrão geraria cobrança errada.

### 3.2 `lancamento` (tabela nova)
Segue a Arquitetura 3.2 sem alterar nenhum nome:

| Coluna | Tipo | Restrição |
|---|---|---|
| `id` | PK | |
| `associado_id` | FK `associado` | `NOT NULL` |
| `tipo` | `MENSALIDADE` / `TAXA` | `CHECK` |
| `competencia` | `date` (1º dia do mês) | `CHECK` de que é dia 1; **`CHECK ((tipo = 'MENSALIDADE') = (competencia IS NOT NULL))`** |
| `descricao` | `varchar(120)` | `NOT NULL`. Mensalidade: `Mensalidade MM/AAAA` |
| `valor` | `numeric(10,2)` | `CHECK valor > 0` |
| `vencimento` | `date` | `NOT NULL` |
| `estado` | `EM_ABERTO` / `PAGO` / `CANCELADO` | `CHECK` |
| `pagamento_informado_em` | `timestamptz` | nulo; **sem uso na S6** (S7) |
| `pago_em` | `date` | ver `CHECK` abaixo |
| `forma_pagamento` | `PIX` / `DINHEIRO` / `BOLETO` / `OUTRO` | `CHECK` |
| `observacao` | `varchar(300)` | nulo |
| `baixa_usuario_id` | FK `usuario` | nulo |
| `criado_em`, `atualizado_em` | `timestamptz` | |

Defesas no banco (mesmo estilo do `ck_reserva_anonimizacao` da S4):
- **`CHECK` de consistência da baixa:** `PAGO` exige `pago_em`, `forma_pagamento` e `baixa_usuario_id` preenchidos; qualquer outro estado exige os três **nulos**. O estorno, portanto, **limpa** os três (o que foi estornado fica na auditoria).
- **Índice único parcial** `(associado_id, competencia) WHERE tipo = 'MENSALIDADE' AND estado <> 'CANCELADO'`: é o que torna a geração idempotente (RN-MEN-03).
- Índice `(associado_id, estado, vencimento)` (ficha e situação) e `(estado, vencimento)` (a rotina da S7 vai usar; entra agora porque a tabela só nasce uma vez).

"Vencido" **não é coluna**: é `EM_ABERTO` com `vencimento` anterior a hoje no fuso da feira (Arquitetura 3.2).

### 3.3 O que a migration não faz
Não altera `associado`, `box`, `box_vinculo` nem `auditoria` (todas já existem na V1). Não cria tabela de pagamentos nem de itens da mensalidade. Não insere dado de cobrança (só a linha da configuração, que já existe).

---

## 4. Módulos do backend [Premissa P-2]

| Módulo | O que a S6 coloca nele |
|---|---|
| `associacao` | **Configuração** (`GET`/`PUT /admin/configuracao`), porque a Arquitetura 3.2 põe a tabela `configuracao_associacao` aqui. O **valor individual por box** (`PUT /admin/boxes/{id}/valor`, no `BoxAdminController`). Novas interfaces em `associacao.api`: **`ConfiguracaoDaAssociacao`** (leitura da configuração) e **`BoxesParaCobranca`** (por associado elegível: id, nome, status e boxes ativos vinculados, cada um com número e valor individual). A lista de associados passa a consultar uma interface **`ResumoFinanceiroDoAssociado`**, também em `associacao.api` |
| `cobranca` (novo) | `Lancamento`, geração, taxa avulsa, baixa, estorno, cancelamento, listagem e a **implementação** de `ResumoFinanceiroDoAssociado`. O `associacao` define a interface e o `cobranca` a implementa, então **`associacao` não depende de `cobranca`** e não nasce ciclo (Arquitetura AR-10) |
| `shared` | Reaproveita `AuditoriaService`, `Clock`, tratamento de erros e utilitário de telefone. Nada novo, exceto os códigos de erro |

Regras novas em `ArquiteturaTest`: `cobranca` só usa `..associacao.api..`, `..auth.api..` (se precisar do autor) e `shared`; ninguém fora de `cobranca` depende de `cobranca`; `associacao` não depende de `cobranca`; `reserva`, `feirante` e `vitrine` não dependem de `cobranca`. Sem biblioteca nova (AGENTS.md, anti-bloat).

**Alternativa [Premissa]:** pôr a configuração dentro de `cobranca`. Descartei porque a `reserva` já lê a tabela e a Arquitetura a coloca em `associacao`.

---

## 5. Contratos de API (prefixo `/api/v1`, todos exclusivos da Diretoria)

Autenticação, paginação (`page`, `size` até 50), `application/problem+json` e valores com 2 casas (BRL) como na Arquitetura 6.1. Perfil feirante ou sem token: 403 e 401, como em todo `/admin/**`.

### 5.1 Configuração (US-11)

| Método | Endpoint | Corpo e resposta | Erros |
|---|---|---|---|
| GET | `/admin/configuracao` | `{valorPadraoBox, diaVencimento, toleranciaDias, chavePix, whatsappAssociacao, limiteReservasPendentes}` (campos não preenchidos vêm `null`) | |
| PUT | `/admin/configuracao` | Mesmo formato. **Substitui** a configuração inteira. `toleranciaDias` omitido assume 15. Devolve a configuração gravada | 400 com `campos`: `diaVencimento` fora de 1 a 28, valor `<= 0`, tolerância fora de 0 a 90, WhatsApp inválido, `limiteReservasPendentes < 1`, chave Pix com mais de 77 caracteres |

- `chavePix`: texto, aparado, 1 a 77 caracteres, sem caractere de controle. **Sem validar o tipo da chave** (CPF, e-mail, telefone, aleatória): quem digita é a Diretoria e validar por tipo é cobertura que o MVP não precisa. Ver Q-2.
- `whatsappAssociacao`: aceita com máscara e **normaliza para E.164** com o utilitário de telefone já existente.
- `valorPadraoBox` e as demais mudanças valem **para lançamentos futuros**; lançamentos já criados **não mudam** (seção 6.2).
- Auditoria: ação `CONFIGURACAO_ALTERADA`, com **antes e depois** dos campos numéricos e só `"alterado": true` para `chavePix` e `whatsappAssociacao` (o valor não vai para a auditoria).

### 5.2 Valor individual por box (US-12)

| Método | Endpoint | Corpo e resposta | Erros |
|---|---|---|---|
| PUT | `/admin/boxes/{id}/valor` | `{valorIndividual}`; `null` volta ao padrão. Devolve o box | 400 (valor negativo) · 404 |

`valorIndividual = 0` é aceito (box isento, por exemplo cedido pela associação; o `CHECK` da V1 já permite `>= 0`). Auditoria `BOX_VALOR_ALTERADO` com antes e depois. O valor individual vale **mesmo que o box não tenha associado** (vale quando for vinculado).

### 5.3 Mensalidades (US-13)

| Método | Endpoint | Corpo e resposta | Erros |
|---|---|---|---|
| GET | `/admin/mensalidades/previa?competencia=AAAA-MM` | `{competencia, vencimento, associadosAbrangidos, valorTotal, jaGeradas, ignoradasPorMotivo:[{motivo, quantidade}]}`. **Não grava nada.** Q-6 | 400 · 422 `CONFIGURACAO_INCOMPLETA` |
| POST | `/admin/mensalidades/geracao` | `{competencia: "AAAA-MM"}` → `{criadas, ignoradas, ignoradasPorMotivo:[{motivo, quantidade}]}`. **Idempotente** | 400 · 422 `CONFIGURACAO_INCOMPLETA` |

Motivos de "ignorada" (cada associado cai em **um** só): `JA_GERADA`, `SUSPENSO`, `SEM_BOX`, `ISENTO` (soma zero). O contrato da Arquitetura 6.5 diz `{criadas, ignoradas}`; a lista por motivo é **acréscimo compatível**.

### 5.4 Lançamentos (US-14, US-15)

| Método | Endpoint | Corpo e resposta | Erros |
|---|---|---|---|
| POST | `/admin/lancamentos` | Taxa avulsa `{associadoId, descricao, valor, vencimento}` → 201 com o lançamento | 400 (valor `<= 0`, descrição vazia ou acima de 120, vencimento ausente) · 404 |
| GET | `/admin/lancamentos` | Filtros `associadoId`, `estado` (`EM_ABERTO`, `VENCIDO`, `PAGO`, `CANCELADO`), `competencia`. Paginado, ordenado por vencimento. Cada item traz `vencido` calculado e o nome do associado | 400 |
| POST | `/admin/lancamentos/{id}/baixa` | `{dataPagamento, forma, observacao?}` → `PAGO`, com autor e data | 400 (data futura, forma inválida, observação acima de 300) · 404 · 409 `LANCAMENTO_JA_PAGO` · 409 `LANCAMENTO_ESTADO_INCOMPATIVEL` (cancelado) |
| POST | `/admin/lancamentos/{id}/estorno` | Volta a `EM_ABERTO`, limpando data, forma e autor da baixa. Corpo opcional `{motivo}` | 404 · 409 `LANCAMENTO_ESTADO_INCOMPATIVEL` (não está pago) |
| POST | `/admin/lancamentos/{id}/cancelamento` | `CANCELADO`. Corpo opcional `{motivo}` | 404 · 409 `LANCAMENTO_ESTADO_INCOMPATIVEL` (pago ou já cancelado) |

- `VENCIDO` no filtro é o calculado, não um estado gravado.
- **Máquina de estados:** `EM_ABERTO` → `PAGO` (baixa); `PAGO` → `EM_ABERTO` (estorno); `EM_ABERTO` → `CANCELADO` (cancelamento). `CANCELADO` é **final**. Para cancelar algo pago, estorna-se primeiro.
- **Repetir** baixa, estorno ou cancelamento já feitos **não é no-op**: responde 409, como pede o PO ("baixar duas vezes é recusado"). Quem repete por engano vê o motivo, e nada muda.
- `observacao` fica **só no lançamento**; a auditoria guarda forma, data e valor, **não** o texto livre (que pode ter nome ou dado de terceiros).
- O campo `pagamentoInformadoEm` **não aparece** no contrato da S6 (entra na S7, com o endpoint que o escreve).

### 5.5 Situação para a Diretoria (US-16 parcial)

| Endpoint | O que muda |
|---|---|
| `GET /admin/associados` | Cada item passa a trazer `valorEmAberto` (soma de `EM_ABERTO`), `valorVencido` (parte dela com vencimento anterior a hoje) e `emAtraso` (`valorVencido > 0`). Novo filtro `emAtraso=true`. O filtro `status` já existe. **Formato compatível:** só campos novos. Uma consulta agrupada por página, sem N+1 |
| `GET /admin/associados/{id}` | Passa a trazer o mesmo resumo |

O filtro `pagamentoInformado` da Arquitetura 6.3 e 6.5 **não entra** (S7). Ver Q-8.

### 5.6 Códigos de erro novos (anotar na Arquitetura 6.1)
`CONFIGURACAO_INCOMPLETA` (422, com a lista do que falta), `LANCAMENTO_ESTADO_INCOMPATIVEL` (409). `LANCAMENTO_JA_PAGO` já está listado.

---

## 6. Regras de cobrança

### 6.1 Cálculo da mensalidade (RN-MEN-02, PM-4) [Premissa P-3]
- Para cada associado elegível, o valor é a **soma dos valores dos seus boxes**, onde cada box vale `valor_individual` se houver (inclusive 0) ou o `valor_padrao_box`.
- Entram **boxes ativos com vínculo aberto** (`fim IS NULL`) **no momento da geração**. Box inativo ou sem vínculo não cobra.
- Soma feita com `BigDecimal` na escala 2, sem arredondamento (os valores já têm 2 casas).
- Sem box vinculado: **não gera** (`SEM_BOX`). Soma zero (todos isentos): **não gera** (`ISENTO`), porque o banco recusa `valor <= 0`.
- **Elegíveis:** `ativo` e `inadimplente`. `suspenso` não recebe geração automática (RN-MEN-03), mas **pode receber taxa avulsa**.
- O cálculo é uma função pura em `cobranca`, testada sem banco. O `cobranca` recebe da `associacao` só os dados (interface `BoxesParaCobranca`); a regra do padrão é dele.

### 6.2 Geração, competência e vencimento [Premissa P-4]
- Competência `AAAA-MM`, gravada como o 1º dia do mês. Vencimento = `dia_vencimento` daquele mês (1 a 28, existe em todo mês).
  - **Mudou em 19/12/2026 (docs/plano-cobranca-pos-paga.md):** o vencimento passou a ser o `dia_vencimento` **do mês seguinte** (dezembro vence em janeiro), e a geração deixou de aceitar o mês que vem. Mensalidades já geradas não mudam.
- **Instantâneo do valor:** o valor sai gravado no lançamento. Mudar a configuração ou o valor do box **depois** não altera o que já foi gerado. Para corrigir, a Diretoria **cancela** o lançamento e **gera de novo**: o cancelado sai do índice único parcial, então a regeração cria o novo com o valor atual (Q-6).
- Concorrência: a geração é `INSERT ... SELECT ... ON CONFLICT DO NOTHING` sobre o índice único parcial. Duas gerações simultâneas somam exatamente um lançamento por associado.
- Sem configuração mínima (`valor_padrao_box` e `dia_vencimento`) a prévia e a geração respondem **422 `CONFIGURACAO_INCOMPLETA`** e **não criam nada**. Se um box sem valor individual é cobrado e o padrão está vazio, também 422 (nunca gerar parcial). Ver Q-3.
- Faixa de competência aceita: ver Q-5.

### 6.3 "Vencido" e fuso [Premissa P-5]
- `vencido = estado EM_ABERTO e vencimento < hoje`, com `hoje` na data de `America/Sao_Paulo` (AR-5, propriedade `feira.fuso`), obtido do `Clock` injetável. O `vencimento` é **data**, sem hora: o lançamento só fica vencido no **dia seguinte** ao vencimento.
- O banco guarda `timestamptz` em UTC e a comparação de "hoje" usa o fuso da feira. Por isso os testes rodam com `-Duser.timezone=UTC` e cobrem a virada do dia em Brasília (UTC-3: 02:59 UTC ainda é o dia anterior).

### 6.4 Baixa, estorno, cancelamento [Premissa P-6]
- Cada operação **bloqueia a linha** (`FOR UPDATE`) e confere o estado na mesma transação, então duas baixas simultâneas resultam em uma baixa e um 409.
- `dataPagamento` não pode ser futura (em relação a hoje na feira). Sem limite para trás.
- A baixa grava `pago_em`, `forma_pagamento`, `observacao`, `baixa_usuario_id` (o autor vem do token, nunca do corpo).
- O estorno limpa os campos da baixa e grava na auditoria o que foi estornado (data, forma, autor da baixa original e autor do estorno).
- Nenhuma dessas operações toca `associado.status` nem `visivel_vitrine` (seção 1.5).

### 6.5 Auditoria (RNF-SEG-07, RN-MEN-09)
Tabela `auditoria` já existe (V1), com `AuditoriaService.registrar` exigindo transação. Registros da S6:

| Entidade | Ação | Detalhe (nunca dado de cliente nem texto livre) |
|---|---|---|
| `configuracao` (id 1) | `CONFIGURACAO_ALTERADA` | antes e depois dos numéricos; `alterado: true` para Pix e WhatsApp |
| `box` | `BOX_VALOR_ALTERADO` | antes e depois |
| `competencia` (id = `AAAAMM`) | `MENSALIDADES_GERADAS` | competência, criadas, ignoradas por motivo. **Uma linha por geração**, não uma por lançamento |
| `lancamento` | `LANCAMENTO_CRIADO` (avulsa), `BAIXA_REGISTRADA`, `BAIXA_ESTORNADA`, `LANCAMENTO_CANCELADO` | valor, vencimento, data e forma da baixa, motivo (cancelamento e estorno, texto curto da Diretoria) |

O motivo de cancelamento e de estorno é digitado pela Diretoria (até 200 caracteres) e vai à auditoria. É texto livre, então a tela orienta a **não** escrever dado pessoal.

---

## 7. Interface (Diretoria)

Tokens e componentes base da S1 valem (toque ≥ 48 px, contraste ≥ 7:1, estado sempre em texto e ícone, nunca só cor). **Nenhum componente de biblioteca.** Todas as telas em rotas sob demanda dentro do layout da Diretoria.

### 7.1 Rotas

| Rota | Perfil | Tela |
|---|---|---|
| `/diretoria/cobranca` | Diretoria | Cobranças (T-A9) |
| `/diretoria/cobranca/configuracao` | Diretoria | Configuração de cobrança (T-A8) |

Menu da Diretoria ganha o item **"Cobrança"**. Numeração T-A8 e T-A9 segue as telas já existentes (T-A1 a T-A7).

### 7.2 Telas

| Tela | Conteúdo |
|---|---|
| **T-A8 Configuração de cobrança** | Valor padrão por box, dia de vencimento (1 a 28), tolerância em dias, chave Pix, WhatsApp da associação e o limite de reservas pendentes (que já existe e passa a ser editável aqui). "Salvar". Campos vazios mostram o que acontece: "Sem valor padrão não é possível gerar mensalidades." Dica na tolerância: "Dias depois do vencimento em que a banca continua aparecendo. Passa a valer quando a cobrança automática entrar." (a tolerância ainda não tem efeito) |
| **T-A9 Cobranças** | Filtros por situação ("Em aberto", "Vencidos", "Pagos", "Cancelados") e por mês. Lista: associado, descrição, vencimento, valor e selo de estado (texto e ícone). Botões grandes: **"Gerar mensalidades"** (escolhe o mês, mostra a prévia com número de associados e total, e pede confirmação) e **"Nova taxa"**. Em cada linha: **"Dar baixa"** (data, forma, observação), **"Estornar"** (só pago), **"Cancelar"** (só em aberto). Estorno e cancelamento pedem confirmação que repete o associado e o valor. Estado vazio: "Nenhum lançamento neste filtro" |
| **T-A5 Setores e boxes** (já existe) | Cada box ganha o campo **"Valor deste box"** e a ação "Voltar ao valor padrão" |
| **T-A2 Lista de associados** (já existe) | Colunas **"Em aberto"** e **"Vencido"**; filtro "Em atraso" |
| **T-A4 Ficha do associado** (já existe) | Bloco "Cobrança" com valor em aberto, valor vencido e o atalho para os lançamentos dele em T-A9 |

### 7.3 Dinheiro no frontend [Premissa P-7]
Um utilitário próprio (formatar `R$ 1.234,50` e ler "1234,5" ou "1.234,50") com testes, **sem biblioteca**. O valor trafega como número com 2 casas; o frontend **não faz aritmética monetária** (só exibe e envia). Toda soma é do servidor.

### 7.4 Offline [Premissa P-8, Q-9]
A S6 é toda da Diretoria, que trabalha no painel com rede (a fila de escrita e o cache de leitura são do feirante: Arquitetura 5.1 e US-37/38, e a S3 também deixou a Diretoria fora da fila). Sem rede, a ação **falha na hora**, com a mensagem "Sem conexão. Tente de novo.", e **nada fica pendente**. Não há cache offline de cobrança.

Consequência importante: **não existe reenvio automático**, então os botões de ação ficam **desabilitados enquanto a chamada está em curso**, e a idempotência vem do servidor (geração idempotente; baixa, estorno e cancelamento repetidos dão 409).

---

## 8. Impacto no orçamento de bundle (RNF-PWA-04) [Premissa P-9]

- **Meta:** JS inicial ≤ 300 KB comprimido em gzip (`frontend/scripts/check-bundle.mjs`, que falha o build). O `angular.json` ainda tem o orçamento do Angular (aviso em 350 kB, erro em 500 kB, em bytes brutos).
- **Estimativa:** as telas T-A8 e T-A9 entram em **rotas sob demanda** dentro do `diretoria`, como todas as da Diretoria, e o menu do layout da Diretoria também já é sob demanda. O **JS inicial só ganha as entradas de rota**, algo na ordem de **poucas centenas de bytes** (estimativa, a medir). A Diretoria baixa os trechos novos só ao abrir "Cobrança".
- **Como medir:** o passo 1 registra o tamanho antes; o passo 15 registra depois, com `npm run check:bundle` e a lista de chunks do `ng build`. **Critério:** variação do JS inicial **≤ 2 KB gzip** e nenhum chunk novo no carregamento inicial. Se passar, o plano para e pergunta antes de seguir.
- **Sem dependência nova** (nem de dinheiro, nem de máscara, nem de data). Isso é a principal garantia.
- Estilo: componentes novos respeitam `anyComponentStyle` (aviso em 4 kB), reaproveitando as classes de tokens.

---

## 9. Critérios de aceite e onde são provados

Todos os testes de integração usam Testcontainers com PostgreSQL, `-Duser.timezone=UTC` no JDK 25 e o `RelogioDeTeste` já existente (`avancar`, `zerar`), como as suítes da S4 e da S5.

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | A migration 4 sobe do zero: `lancamento` e as colunas novas existem; a configuração mantém `limite_reservas_pendentes = 3`, `tolerancia_dias = 15` e o resto nulo | `MigracaoIT` |
| 2 | `PUT /admin/configuracao` com vencimento 0, 29 ou negativo é recusado; com 1 e 28 é aceito. Valor `<= 0`, tolerância fora de 0 a 90, WhatsApp inválido, Pix com mais de 77 caracteres e `limiteReservasPendentes = 0` são recusados com `campos` | `ConfiguracaoCobrancaIT` |
| 3 | Tolerância omitida no `PUT` assume 15. `GET` devolve nulos nos campos nunca preenchidos | `ConfiguracaoCobrancaIT` |
| 4 | Salvar a configuração grava auditoria com autor e data, **sem** o valor da chave Pix nem do WhatsApp | `AuditoriaCobrancaIT` |
| 5 | A mudança de configuração **não altera** lançamentos já criados | `ConfiguracaoCobrancaIT` |
| 6 | O limite de reservas pendentes alterado em `/admin/configuracao` passa a valer na reserva (a leitura da S4 não mudou) | `ConfiguracaoCobrancaIT` + `ReservaClienteIT` existente |
| 7 | Valor individual definido no box substitui o padrão na geração seguinte; `null` volta ao padrão; `0` isenta o box; negativo é recusado | `ValorPorBoxIT`, `GeracaoMensalidadesIT` |
| 8 | A mensalidade é a soma dos boxes (padrão + ajustado). Dois boxes, um ajustado: soma correta com 2 casas | `CalculoMensalidadeTest`, `GeracaoMensalidadesIT` |
| 9 | Box inativo e box sem vínculo aberto não cobram; vínculo encerrado antes da geração não cobra | `GeracaoMensalidadesIT` |
| 10 | Gerar o mesmo mês duas vezes cria 0 na segunda, não duplica, e responde `JA_GERADA` | `GeracaoMensalidadesIT` |
| 11 | Duas gerações **simultâneas** do mesmo mês resultam em um lançamento por associado | `GeracaoMensalidadesIT` (concorrência) |
| 12 | `suspenso` não recebe geração; `SEM_BOX` e `ISENTO` são ignorados com o motivo; `ativo` e `inadimplente` recebem | `GeracaoMensalidadesIT` |
| 13 | Sem valor padrão ou sem vencimento, prévia e geração dão 422 `CONFIGURACAO_INCOMPLETA` e **nada é criado** | `GeracaoMensalidadesIT` |
| 14 | O vencimento do lançamento é o dia configurado, na competência pedida; competência fora da faixa (Q-5) é recusada | `GeracaoMensalidadesIT` |
| 15 | A prévia traz os mesmos números que a geração em seguida produz e **não grava** | `GeracaoMensalidadesIT` |
| 16 | Cancelar a mensalidade de um associado e gerar de novo cria uma nova com o valor atual | `GeracaoMensalidadesIT` |
| 17 | Taxa avulsa cria `EM_ABERTO`; valor `<= 0`, descrição vazia e associado inexistente são recusados; `suspenso` pode receber | `LancamentoAvulsoIT` |
| 18 | `GET /admin/lancamentos` filtra por associado, estado (inclusive `VENCIDO`) e competência, pagina e ordena por vencimento | `ListaLancamentosIT` |
| 19 | Vencido na virada do dia em Brasília: vencimento 10/12, às 02:59 UTC de 11/12 (23:59 de 10/12 em Brasília) **não** está vencido; às 03:00 UTC (00:00 de 11/12) está | `VencidoCalculadoTest`, `ListaLancamentosIT` |
| 20 | Baixa grava data, forma, observação e **autor do token**; data futura é recusada; baixar de novo dá 409 `LANCAMENTO_JA_PAGO` | `BaixaEstornoIT` |
| 21 | Estorno de pago volta a `EM_ABERTO`, limpa os campos da baixa e registra auditoria com o que foi estornado; estornar não pago dá 409 | `BaixaEstornoIT`, `AuditoriaCobrancaIT` |
| 22 | Cancelar aberto vira `CANCELADO` e é auditado; cancelar pago ou já cancelado dá 409; baixar cancelado dá 409 | `BaixaEstornoIT` |
| 23 | Duas baixas simultâneas do mesmo lançamento resultam em uma baixa e um 409 | `BaixaEstornoIT` (concorrência) |
| 24 | O `CHECK` do banco impede `PAGO` sem data ou forma e não-`PAGO` com dados de baixa | `MigracaoIT` (ou `LancamentoBancoIT`) |
| 25 | A lista de associados traz `valorEmAberto`, `valorVencido` e `emAtraso`; filtra `emAtraso=true`; uma página de 20 associados faz **um número fixo de consultas** (sem N+1) | `SituacaoDiretoriaIT` |
| 26 | Auditoria: toda operação da tabela da seção 6.5 gera uma linha com autor e data, sem texto livre de baixa, sem Pix, sem WhatsApp | `AuditoriaCobrancaIT` |
| 27 | **Gerar, vencer, baixar, estornar e cancelar não mudam** `associado.status` nem `visivel_vitrine`, e a banca segue na vitrine | `CobrancaNaoMudaStatusIT` |
| 28 | Feirante e visitante não acessam nenhum `/admin/configuracao`, `/admin/mensalidades/**` nem `/admin/lancamentos/**` (403 e 401) | `ConfiguracaoCobrancaIT`, `LancamentoAvulsoIT` |
| 29 | `cobranca` não gera ciclo e ninguém fora dele depende dele; `associacao` não depende de `cobranca` | `ArquiteturaTest` |
| 30 | Utilitário de dinheiro: formata e lê vírgula, ponto de milhar, vazio e valor inválido | `dinheiro.spec.ts` |
| 31 | T-A8: erros de campo em português, limpa nada ao falhar, salva e confirma; sem rede mostra "Sem conexão. Tente de novo." e não deixa nada pendente | `configuracao-cobranca.spec.ts` |
| 32 | T-A9: prévia antes de gerar, confirmação, baixa, estorno e cancelamento com botões desabilitados durante a chamada e selos em texto e ícone | `cobranca.spec.ts` |
| 33 | Telas novas cabem em 360 px, passam em contraste e alvo de toque | `acessibilidade.spec.ts`, `tokens-ux.spec.ts` |
| 34 | Ponta a ponta: configurar, gerar, repetir sem duplicar, dar baixa, estornar, cancelar e ver o valor em aberto na lista de associados | E2E `cobranca-diretoria.spec.ts` |
| 35 | JS inicial dentro de 300 KB gzip e com variação ≤ 2 KB; nenhum chunk novo no carregamento inicial | `npm run build` (com `check-bundle`) |
| 36 | Regressão: as suítes da S5 (contagem registrada no passo 1) e os E2E existentes seguem verdes | Suítes completas |

**E2E [Premissa P-10]:** diferente da S5, **a S6 não depende de passar o tempo**, então o E2E é possível e entra. Cuidados: a configuração é **uma linha global** e a geração afeta **todos** os associados do banco (a S4 já registrou a corrida de dados globais entre testes). O arquivo roda em **modo serial**, escolhe uma competência fixa e distante, e confere por **diferença** (a segunda geração cria zero; o associado do teste ganha exatamente um lançamento) em vez de totais absolutos.

---

## 10. Premissas e decisões abertas

### 10.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | `V4__cobranca.sql`: colunas novas em `configuracao_associacao` e tabela `lancamento` (com `pagamento_informado_em` já criada) | Deixar a coluna para a S7 (pediria migration 5 e mudaria a numeração planejada do S8) |
| P-2 | Configuração em `associacao`; módulo novo `cobranca`; `associacao` define interfaces e `cobranca` as implementa (sem ciclo) | Configuração dentro de `cobranca` |
| P-3 | Soma por box na hora da geração, só boxes ativos com vínculo aberto; `SEM_BOX` e `ISENTO` não geram | Gerar lançamento de valor zero (o banco recusa) |
| P-4 | Valor **instantâneo** no lançamento; correção por cancelar e gerar de novo | Recalcular lançamentos abertos quando o valor muda |
| P-5 | "Vencido" calculado na leitura, a partir do dia seguinte ao vencimento, no fuso da feira | Gravar o estado "vencido" por rotina (é da S7) |
| P-6 | Operações sobre lançamento bloqueiam a linha; repetir dá 409 | Tornar baixa repetida um no-op (muda o critério do PO) |
| P-7 | Dinheiro como número com 2 casas na API e utilitário próprio no frontend, sem aritmética lá | Trafegar centavos inteiros (muda o contrato 6.1) |
| P-8 | Diretoria sem fila e sem cache offline; botão desabilitado durante a chamada | Fila para a Diretoria (nenhum documento pede) |
| P-9 | Telas em rotas sob demanda; sem dependência nova | n/a |
| P-10 | E2E novo, serial, conferindo por diferença | Sem E2E, só integração |
| P-11 | Prévia da geração como **endpoint extra** (`GET /admin/mensalidades/previa`) | Gerar direto (ver Q-6) |
| P-12 | Auditoria sem texto livre de baixa e sem Pix; motivo curto só em estorno e cancelamento | Auditar tudo |

### 10.2 Perguntas abertas (precisam da sua resposta antes do código)

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | **Escopo.** O seu pedido listou, na S6, o fluxo do feirante (ver cobranças, copiar chave ou payload Pix, consultar situação) e o efeito na suspensão. O plano do PO aprovado (3.3) põe isso na S7 e `AGENTS.md` veda antecipar. Quer **manter** a S6 só da Diretoria? Se quiser puxar o feirante, a S6 ganha `/feirante/situacao`, `/feirante/lancamentos`, `/feirante/pagamento`, duas telas e a fila do "Informar pagamento", **mas** a S7 continuaria com a inadimplência, e o recálculo de visibilidade ficaria sem dono entre as duas | **Manter como o PO planejou.** A S6 fecha sem alterar nada público, e o que o feirante vê só nasce junto da regra de inadimplência, que é o que dá sentido ao alerta |
| **Q-2** | **Tipo de Pix.** A Arquitetura e o PRD (D2, RN-MEN-08) dizem **chave Pix copiável**, sem gateway nem conciliação. (a) **Chave estática como texto**, validada só no tamanho; (b) a chave com validação por tipo (CPF, CNPJ, e-mail, telefone, chave aleatória); (c) **payload "Pix Copia e Cola" gerado pelo sistema** (BR Code estático, com valor e identificador, sem PSP: dá para gerar no servidor, mas não confirma pagamento e a baixa continua manual); (d) integração com PSP (Pix dinâmico, webhook, conciliação), que o PRD joga para a Fase 2. A S6 só **guarda** a chave; "copiar" é da S7 | **(a) na S6.** Considerar (c) como evolução da S7, **mediante mudança no PRD** (hoje é "copiar chave", não "copiar payload"). Não recomendo (d) no MVP |
| **Q-3** | **Configuração antes de preenchida** (PO Q-4, parte que ficou para a S6). Proposta: valor padrão, vencimento, Pix e WhatsApp **nulos**; tolerância 15; limite de pendentes 3. Prévia e geração **recusam** (422 `CONFIGURACAO_INCOMPLETA`, listando o que falta) em vez de gerar com valor inventado. Concorda? | **Sim.** Cobrança errada é pior que cobrança que não saiu |
| **Q-4** | **Regra de cálculo por box.** Confirma: soma de **boxes ativos com vínculo aberto**, valor individual quando houver (inclusive 0 = isento) e padrão nos demais; associado **sem box** ou com **soma zero** não recebe mensalidade? Ou a associação cobra uma taxa mínima por associado mesmo sem box? | **Como proposto.** O PRD (RN-MEN-02) só fala em soma por box |
| **Q-5** | **Competência e vencimento.** Quais meses a Diretoria pode gerar? Proposta: do mês atual até **um mês à frente**, e meses **passados** também (para migrar o controle que hoje é em papel). Cuidado: gerar mês passado cria lançamentos **já vencidos**, e a S7 vai marcar esses associados como inadimplentes na primeira rodada. O vencimento é o `dia_vencimento` do mês da competência | **Atual e um mês à frente, mais passados até 12 meses.** No piloto, **não** gerar passado antes de a S7 estar no ar, ou aceitar o efeito |
| **Q-6** | **Correção de geração errada.** Não há "desfazer competência" em lote (anti-bloat): corrige-se cancelando um a um. Para reduzir o risco, o plano inclui a **prévia** (total de associados e valor) com confirmação antes de gerar. Aprova a prévia como endpoint extra? Aprova que mudar valor **não** recalcula o que já foi gerado (cancela e gera de novo)? | **Sim aos dois.** Um "cancelar competência" em lote pode entrar depois, se o piloto mostrar a necessidade |
| **Q-7** | **Tolerância de vencimento.** Confirma a leitura do PRD (RN-STA-01 e D3): "tolerância" são os **dias corridos depois do vencimento** em que o associado `inadimplente` continua visível, contados do vencimento mais antigo em aberto, e **vencido** começa no **dia seguinte** ao vencimento? Na S6 só se grava e valida (0 a 90 dias, teto proposto por mim, a Arquitetura só pede `>= 0`). Tolerância 0 significa que a banca some no 1º dia de atraso | **Sim**, com o teto de 90. Efeito real na S7 |
| **Q-8** | **"Em dia, em atraso, suspenso" (US-16) sem a rotina da S7.** Como `inadimplente` só passa a ser gravado na S7, a S6 define **em atraso** como "tem valor vencido" (calculado) e mostra o **status** existente (`ativo`/`suspenso`), sem mudá-lo. Aceita que, na S6, um associado pode estar `ativo` e **em atraso** ao mesmo tempo? O filtro "pagamento informado" fica para a S7 | **Aceitar.** É coerente com o PO (seção 2.5) e some quando a S7 entrar |
| **Q-9** | **Offline da Diretoria.** Confirma que a Diretoria **não** usa fila nem cache offline na cobrança: sem rede, a ação falha na hora com mensagem clara e nada fica pendente? (O feirante é quem tem a fila, E08.) | **Sim** |
| **Q-10** | **Retenção e auditoria.** Lançamentos e auditoria **não são apagados** no MVP (não há "excluir associado" nem anonimização de associado; a retenção de 30 dias vale só para dado de cliente de reserva). A observação da baixa e o motivo de estorno e cancelamento são texto livre; o plano **não** os põe na auditoria (exceto o motivo curto) e a tela orienta a não escrever dado pessoal. Backup dos lançamentos segue AR-7 (S9). Aceita? Há prazo legal de guarda de registros financeiros que a associação precise cumprir? | **Aceitar sem apagamento**, e **você confirma o prazo legal** com a associação, porque isso é de produto e não meu |
| **Q-11** | **Taxa avulsa e baixa: limites.** Aceita taxa avulsa com **vencimento no passado** (já nasce vencida, útil para migrar dívidas) e para associado `suspenso`? E data de baixa **retroativa** sem limite (só proíbe futura)? | **Sim aos três**, com a prévia de confirmação na tela |

---

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-1 | **Geração errada em 100 a 200 associados sem desfazer em lote** | Prévia com confirmação (Q-6), idempotência, cancelamento individual e auditoria. Registrar no manual da Diretoria (S9) |
| R-2 | **Competência passada cria lançamentos vencidos que a S7 transformará em inadimplência imediata** | Q-5. A S7 recupera na partida, então o efeito aparece assim que ela entrar. Operar o piloto com vencimentos futuros até lá |
| R-3 | **Configuração global e geração global** corridas em teste e em uso (duas pessoas da Diretoria editando) | `PUT` substitui tudo e audita; última gravação vence (sem versão). Teste de E2E serial. Geração protegida pelo índice único |
| R-4 | **Dinheiro em ponto flutuante** | `numeric(10,2)` no banco, `BigDecimal` no servidor, nenhuma aritmética no frontend (P-7) |
| R-5 | **Fuso e virada do dia** fazem o lançamento parecer vencido um dia antes ou depois | Regra explícita (6.3), `Clock` injetável e teste da virada em Brasília com o relógio em UTC |
| R-6 | **A chave Pix pode ser um CPF ou telefone** e fica no banco, e a S7 a mostrará a todos os feirantes | Na S6 só a Diretoria a vê, e ela não vai para log nem para auditoria. Na S7 só o feirante autenticado a recebe (`GET /feirante/pagamento`). Recomendar à Diretoria uma chave da associação (aleatória ou CNPJ) entra no manual da S9 |
| R-7 | **Aviso de que "a tolerância não tem efeito ainda"** pode confundir a Diretoria | Texto de ajuda na T-A8 (seção 7.2); a S6 não vai a público sem a S7 se a tolerância for usada para decidir algo |
| R-8 | **`associacao` e `cobranca` se acoplam** pela lista de associados | Interface em `associacao.api` implementada por `cobranca` e regra no `ArquiteturaTest` |
| R-9 | **Duplicidade com o cadastro de boxes da S2**: o valor individual é do box, mas a cobrança é do associado | Valor mora no `box` (V1), a soma é na geração. Teste cobre box trocado de associado antes da geração |

---

## 12. Documentos a atualizar quando a S6 estiver construída (passo 14)
- Este plano: estado, decisões Q-1 a Q-11 fechadas e diferenças para o que foi construído.
- `docs/architecture.md`: 3.2 (colunas novas de `configuracao_associacao` chegaram na V4, não na V1), 3.5 (numeração: `V4__cobranca.sql`), 6.1 (códigos novos), 6.5 (recálculo de visibilidade na configuração é da S7; prévia e `ignoradasPorMotivo`; `pagamentoInformado` fica para a S7).
- `README.md`: seção da S6, contagem de testes e como rodar o E2E.
- `docs/roadmap-fases.md`: situação da S6.

## 13. O que este plano não faz
- Não escreve código de produção, testes nem migration.
- Não altera `docs/prd.md`, `docs/architecture.md`, `docs/po-execution-plan.md` nem os planos das fatias anteriores agora.
- Não antecipa a S7, a S8 nem a S9.
- Não faz `git commit`. Para no plano, à espera da revisão das perguntas Q-1 a Q-11.

---

## 14. Decisões fechadas (aprovadas em 11/12)

| # | Decisão | Como fica |
|---|---|---|
| Q-1 | S6 só da Diretoria | Sem endpoints `/feirante/**` de cobrança; `associado.status` e `visivel_vitrine` não mudam; tolerância não é aplicada na vitrine (S7) |
| Q-2 | Pix = chave estática em texto | Campo `chave_pix` (até 77 caracteres), sem validação por tipo e sem PSP (Fase 2) |
| Q-3 | Configuração nasce vazia | Valor, vencimento, Pix e WhatsApp nulos; prévia e geração dão 422 `CONFIGURACAO_INCOMPLETA` |
| Q-4 | Sem box ou soma zero não gera | Motivos `SEM_BOX` e `ISENTO` |
| Q-5 | Competência passada gera lançamentos já vencidos | Faixa: até um mês à frente e até 12 meses para trás |
| Q-6 | Sem desfazer em lote; prévia com confirmação | `GET /admin/mensalidades/previa` e confirmação na tela |
| Q-7 | Tolerância de 0 a 90 dias, só salva | Sem efeito na S6 |
| Q-8 | Associado pode ser `ativo` e em atraso | `emAtraso` calculado dos lançamentos |
| Q-9 | Sem fila nem cache offline para a Diretoria | Falha na hora, sem pendência |
| Q-10 | Sem expurgo de lançamentos nem de auditoria no MVP | **A confirmar com a associação o prazo legal de guarda** (decisão de produto, fora do código) |
| Q-11 | Avulsa e baixa aceitam data passada; avulsa vale para `suspenso` | Baixa só não aceita data futura |

## 15. Diferenças entre o plano e o que foi construído
Construído conforme o plano, com estas diferenças e achados:

| # | Plano | Construído |
|---|---|---|
| 1 | Linha de base de 206 testes de backend | A contagem real antes da S6 era **222**; a S6 termina com **273** (0 falhas, `mvn -B verify -Duser.timezone=UTC`, JDK 25) |
| 2 | "O filtro `status` de `/admin/associados` já existe" | **Não existia.** Foi criado (`status` e `emAtraso`) junto com o resumo financeiro da lista |
| 3 | Filtro de estado da lista de lançamentos | `EM_ABERTO` **inclui** os vencidos (vencido é um recorte de em aberto); `VENCIDO` mostra só eles |
| 4 | Filtro `pagamentoInformado` em `/admin/lancamentos` | Fica para a S7, junto do "Informar pagamento" (a coluna `pagamento_informado_em` já existe na V4, sem uso) |
| 5 | Código de erro dos estados | Além de `LANCAMENTO_JA_PAGO`, usei `LANCAMENTO_ESTADO_INCOMPATIVEL` (409) para baixar um cancelado, estornar um não pago e cancelar um pago |
| 6 | Nova taxa escolhe o associado numa lista | A tela carrega todos os associados (50 por vez) só para montar a lista de escolha; vindo da ficha, já vem escolhido |
| 7 | Teste de N+1 | Medido com as estatísticas do Hibernate (`generate_statistics: true` em `application-test.yml`), até 3 comandos na listagem de associados |

**JS inicial (RNF-PWA-04).** Antes da S6: 76,79 kB transferidos (83,9 KB gzip pelo `check-bundle`). Depois: 76,94 kB (84,0 KB gzip). Variação de **+0,15 kB**, dentro do limite de 2 KB; nenhuma tela nova entra no carregamento inicial (`cobrancas` 5,9 kB e `configuracao-cobranca` 2,5 kB são chunks sob demanda).

**Testes.** Backend 273; frontend 234 (Vitest); E2E `testes/cobranca-diretoria.spec.ts` (jornada em série, só no projeto computador, conferida pelos dados do próprio associado).

**Pendência de produto (Q-10).** Confirmar com a associação o prazo legal de guarda dos lançamentos e da auditoria antes de qualquer expurgo; nada é apagado no MVP.
