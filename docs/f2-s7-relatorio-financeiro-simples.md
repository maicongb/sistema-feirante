# Plano Detalhado da Fatia F2-S7 — Relatório financeiro simples

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S7, DF-13), `docs/prd.md` v2.0 (US-50, US-51, seção 5), `docs/architecture.md` v2.0 (módulo `cobranca`, tabela `lancamento`, AR-10), `docs/s6-cobranca-diretoria.md` (geração, baixa, estorno, cancelamento), `docs/s7-cobranca-feirante-e-inadimplencia.md` (vencido calculado, inadimplência) |
| Código lido | `main` em `7d77583`: `LancamentoService`, `GeracaoMensalidades`, `ResumoFinanceiroJdbc`, `CobrancaAdminController`, `Competencia`, `Vencimento`, `EstadoLancamento`, `FormaPagamento`, `associacao.api.DadosDoAssociado`, `DiretorioDosAssociados`, `AssociadoRepository`, `AuditoriaService`, `DocumentoDoComunicadoController`, `ArquiteturaTest`, `CobrancaBase`, `V4__cobranca.sql`; no frontend `api.service.ts`, `cobrancas.ts`, `cobranca.spec.ts`, `app.routes.ts`, `shared/util/documento.ts` (`SalvarArquivo`), `shared/util/data.ts`; no E2E `cobranca-diretoria.spec.ts`, `documentos-mural.spec.ts`, `ajudas.ts` |
| Decisões aplicadas | **DF-13**: resumo do mês na tela e planilha CSV, sem gráfico, sem contabilidade, sem telefone na planilha |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-12) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
Em **Cobranças** (T-A9), a Diretoria toca em **"Resumo do mês"**. A tela nova (T-A15) abre no mês corrente, com um seletor de mês. Ela mostra:

- **Previsto:** o que o mês deveria render (soma dos lançamentos do mês, sem os cancelados).
- **Recebido:** o que já recebeu baixa.
- **Em aberto:** o que falta receber, e quanto disso já venceu.
- **Recebido por forma de pagamento:** Pix, dinheiro, boleto e outro.
- **Cancelados:** quantos e quanto, fora do previsto.
- **Inadimplentes e suspensos:** quem está nessa situação hoje, com o valor em aberto e o link para a ficha.

Embaixo, **"Baixar planilha"** baixa `cobranca-AAAA-MM.csv`, que abre no Excel ou no Google Planilhas com os acentos certos, para mandar ao contador. A planilha tem uma linha por lançamento do mês, sem telefone.

### 1.2 Histórias

| História | Na F2-S7 |
|---|---|
| US-50 Resumo do mês | Completa |
| US-51 Planilha para o contador | Completa |

### 1.3 Pronto quando (plano da Fase 2)
1. Os totais batem com a soma dos lançamentos do mês, incluindo baixas e estornos (teste com dados conhecidos).
2. O CSV abre com acentos certos no Excel (separador `;`, BOM UTF-8).
3. O CSV não leva telefone do associado (minimização); leva nome, box, competência, valor, estado, data e forma da baixa.

### 1.4 Fora da F2-S7 (não construir agora)
- **Gráfico**, comparação entre meses, ano inteiro ou período escolhido (DF-13).
- **Contabilidade**, plano de contas, nota fiscal, recibo (PRD seção 5.2: "relatórios financeiros avançados").
- **Regime de caixa** (o que entrou de dinheiro no mês, pela data do pagamento). A planilha leva a data da baixa, então o contador consegue montar esse recorte (C-1).
- **Planilha em `.xlsx`** ou PDF. Só CSV.
- **Resumo guardado no aparelho** sem rede. Como o resto da Diretoria, a tela precisa de internet (Q-9 da S6).
- **Envio automático** da planilha por e-mail ou WhatsApp.

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S7 |
|---|---|---|
| `db/migration` | `V1` a `V10` | **Nenhuma migration** (o plano já previa) |
| Módulo `cobranca` | Lista, baixa, estorno, cancelamento | Serviço novo `ResumoDoMes` (só leitura, mais a auditoria do download), regra pura `PlanilhaCsv` e controller novo `ResumoDoMesController` |
| `associacao.api.DadosDoAssociado` | Nome, boxes, resumo de um associado | Mais um método: `inadimplentesESuspensos()`, a lista de hoje, por nome, sem telefone |
| Auditoria | Ações sobre lançamentos | Mais uma ação: `PLANILHA_BAIXADA` (quem, mês, quantas linhas) |
| Tela T-A9 Cobranças | Sem resumo | Link **"Resumo do mês"** no topo |
| Tela nova T-A15 | — | **Resumo do mês**, rota `/diretoria/cobranca/resumo`, carregada sob demanda |
| `docs/prd.md` seção 5 | "Relatórios financeiros avançados" já separado do simples (feito com o plano) | Sem mudança de texto; esta fatia entrega o que a linha 5.1 promete |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Regra da planilha:** `PlanilhaCsv` (cabeçalho, formato, aspas, proteção contra fórmula) | `PlanilhaCsvTest` |
| 2 | **Associação:** `inadimplentesESuspensos()` na API | `ResumoDoMesIT` |
| 3 | **Cobrança:** `ResumoDoMes.resumo` e `ResumoDoMes.planilha`, com auditoria | `ResumoDoMesIT` |
| 4 | **Controller:** as duas rotas, cabeçalhos do download | `ResumoDoMesIT` |
| 5 | **Frontend:** link em T-A9, tela T-A15, tipos e chamadas no `ApiService` | `resumo-do-mes.spec.ts` |
| 6 | **E2E:** a Diretoria abre o resumo e baixa a planilha | `resumo-do-mes.spec.ts` (E2E) |
| 7 | **Documentação** (seção 11) | Revisão por leitura |
| 8 | **Suítes completas e orçamento do JS inicial** | CI da `main` |

---

## 3. Banco de dados
Nenhuma mudança. O resumo lê `lancamento` com uma consulta agrupada; a planilha lê as linhas do mês. Os índices existentes (`uk_lancamento_mensalidade` por associado e competência, `ix_lancamento_estado_vencimento`) bastam para o volume de uma associação (centenas de lançamentos por mês). [Premissa P-1]

---

## 4. Backend

### 4.1 Quais lançamentos são "do mês" (C-1)
Para a competência `AAAA-MM`:
- as **mensalidades** com `competencia` igual ao primeiro dia do mês; e
- as **taxas avulsas** com `vencimento` dentro do mês (a taxa não tem competência).

A mensalidade sempre vence dentro da própria competência (`GeracaoMensalidades`: dia 1 a 28 do mês), então a regra é a mesma que "tudo que vence no mês", escrita de um jeito que não depende disso.

**Nota de 19/12/2026 (docs/plano-cobranca-pos-paga.md, seção 4):** a mensalidade agora vence no mês seguinte (dezembro vence em janeiro). O relatório continua pela competência (P-3): o que entra em janeiro pela mensalidade de dezembro aparece no relatório de dezembro, que só fica completo depois do vencimento em janeiro. Exemplo: 3 feirantes de R$ 162,50 em dezembro, dois pagam em 08/01. Olhado em 20/12: previsto R$ 487,50, recebido R$ 0,00, em aberto R$ 487,50, vencido R$ 0,00. Olhado em 15/01: recebido R$ 325,00, em aberto e vencido R$ 162,50. As taxas continuam pelo mês do vencimento.

**Nota de 19/12/2026, mais tarde (docs/plano-cobranca-pos-paga.md, seção 11): decisão do dono, substitui a C-1.** O relatório passou a ser pelo mês em que o dinheiro entrou: o lançamento **pago** conta no mês da data do pagamento (`pago_em`), com o mês de referência (a competência da mensalidade); o **em aberto** e o **cancelado** contam no mês do vencimento. Mensalidade e taxa seguem a mesma regra. A mensalidade de dezembro paga em janeiro aparece no relatório de janeiro, "Referente a 12/2026". O resumo ganhou `recebidoPorReferencia` e a coluna "Competência" da planilha passou a se chamar "Referente a".

### 4.2 Totais
Uma consulta agrupada por estado, forma de pagamento e "vencido" (em aberto com vencimento antes de hoje, na data da feira, como em `Vencimento`). Em Java:

| Total | Regra |
|---|---|
| Previsto | Em aberto + pago (quantidade e valor) |
| Recebido | Pago |
| Em aberto | Em aberto, vencido ou não |
| Vencido | Em aberto com vencimento antes de hoje (parte do "em aberto") |
| Cancelado | Cancelado (fora do previsto, C-2) |
| Recebido por forma | Pago, agrupado por `forma_pagamento`; as quatro formas sempre aparecem, mesmo zeradas, na ordem Pix, dinheiro, boleto, outro |

Assim **previsto = recebido + em aberto** e **recebido = soma das formas** sempre. O estorno devolve o lançamento a "em aberto" (S6), então ele sai do recebido e volta ao em aberto sem regra especial; a baixa faz o contrário.

### 4.3 Inadimplentes e suspensos (C-4)
`DadosDoAssociado.inadimplentesESuspensos()` devolve, da associação, quem tem status `inadimplente` ou `suspenso` **hoje**, ordenado por nome, com id, nome, status e "inadimplente desde". A cobrança junta o valor em aberto de cada um (todos os meses) com o `ResumoFinanceiroDoAssociado` que já existe. Sem telefone.

### 4.4 Planilha (`PlanilhaCsv`, `cobranca.domain`)
Regra pura, sem Spring, testada sozinha.

| Coluna | Conteúdo | Exemplo |
|---|---|---|
| Nome | Nome do associado | `Maria da Silva` |
| Box | Boxes vigentes hoje, separados por vírgula (C-7) | `A-12, A-13` |
| Tipo | `Mensalidade` ou `Taxa` | `Mensalidade` |
| Descrição | A descrição do lançamento | `Mensalidade 12/2026` |
| Referente a (até 19/12/2026: "Competência") | `MM/AAAA`, o mês do serviço da mensalidade, vazia na taxa | `12/2026` |
| Vencimento | `dd/mm/aaaa` | `10/12/2026` |
| Valor | Vírgula decimal, sem separador de milhar | `150,00` |
| Situação | `Pago`, `Em aberto`, `Vencido` ou `Cancelado` | `Pago` |
| Data da baixa | `dd/mm/aaaa`, vazia se não pago | `05/12/2026` |
| Forma da baixa | `Pix`, `Dinheiro`, `Boleto` ou `Outro`, vazia se não pago | `Pix` |

- Arquivo: **BOM UTF-8** (`EF BB BF`), separador **`;`**, fim de linha `CRLF`, uma linha de cabeçalho, uma linha por lançamento, **sem linha de total** (C-5).
- Todo campo vai entre aspas duplas; aspas internas são dobradas. Quebra de linha dentro de um campo vira espaço.
- **Proteção contra fórmula:** campo de texto que começa com `=`, `+`, `-`, `@`, tabulação ou retorno ganha um apóstrofo na frente (`'=SOMA(...)`), para que o Excel não execute o que alguém digitou num nome ou descrição. Valores e datas são gerados pelo sistema e não passam por isso. [Premissa P-2]
- Ordem: nome (com acentos, pelo `Collator` em português), depois vencimento, depois id.
- Fica de fora: telefone, observação da baixa (texto livre), quem deu a baixa, comprovante, PIN e qualquer dado de cliente (C-6).

### 4.5 Serviço e auditoria
`ResumoDoMes` (novo, `cobranca.service`):
- `resumo(competencia)`: `@Transactional(readOnly = true)`.
- `planilha(competencia, usuario)`: monta as linhas, gera o CSV e registra `PLANILHA_BAIXADA` na `auditoria` (entidade `planilha_cobranca`, id `AAAAMM`, detalhe `{competencia, linhas}`), na mesma transação (C-9).
- A competência é lida por `Competencia.ler`: de 12 meses atrás até 1 mês à frente, como a geração (C-10). Fora disso, `400` com "Escolha um mês entre ... e ...".

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `GET /admin/resumo-do-mes?competencia=AAAA-MM` | DIRETORIA | `200 { competencia, previsto, recebido, emAberto, vencido, cancelado, recebidoPorForma: [{ forma, quantidade, total }], inadimplentesESuspensos: [{ id, nome, status, inadimplenteDesde, emAberto }] }`; cada total é `{ quantidade, total }`. `400` competência inválida ou fora da faixa |
| `GET /admin/resumo-do-mes/planilha?competencia=AAAA-MM` | DIRETORIA | `200 text/csv;charset=UTF-8`, `Content-Disposition: attachment; filename="cobranca-AAAA-MM.csv"`, `Cache-Control: no-store`. `400` como acima |

Feirante recebe `403` e quem não entrou recebe `401`, como em todo o prefixo `/admin`.

---

## 6. Regras
- **Totais (critério 1):** previsto = recebido + em aberto; recebido = soma das formas; vencido ⊂ em aberto; cancelado fora do previsto. Os totais do resumo batem, linha a linha, com a planilha do mesmo mês (soma por situação).
- **Hoje:** "vencido" e "inadimplentes e suspensos" usam a data e a situação de hoje, na data da feira. Abrir o resumo de um mês antigo mostra como ele está **agora**, não como estava no fim daquele mês (C-3, C-4).
- **Privacidade:** nem o resumo nem a planilha levam telefone. A planilha tem nomes e valores de associados: o download fica na auditoria, e a tela avisa "A planilha tem nomes e valores dos associados. Guarde e envie só para quem precisa, como o contador." (C-11).
- **Sem rede:** o resumo e a planilha não ficam no aparelho. Sem conexão, a tela mostra o aviso padrão das telas de leitura, "Sem conexão. Tente novamente." (US-37, matriz offline), e o botão da planilha diz "Sem conexão. Para baixar a planilha é preciso internet." (C-12).

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-A9 Cobranças | Link **"Resumo do mês"** no topo, ao lado de "Configuração de cobrança" |
| T-A15 Resumo do mês (nova) | Título "Resumo do mês"; seletor **"Mês"** (14 meses, do mais novo para o mais antigo, como em "Gerar mensalidades"); frase de apoio "Mensalidades de MM/AAAA e taxas que vencem nesse mês."; os totais em lista de rótulo e valor (Previsto, Recebido, Em aberto, dos quais vencido, Cancelados); "Recebido por forma de pagamento"; "Inadimplentes e suspensos (hoje)" com selo de status, valor em aberto e link para a ficha, ou "Ninguém inadimplente ou suspenso hoje."; aviso de privacidade; botão **"Baixar planilha"**; link "Voltar para cobranças" |

Sem gráfico (DF-13). Os valores aparecem como texto (`R$ 1.234,50`), com quantidade de lançamentos ao lado ("3 lançamentos"). Mês sem nenhum lançamento: "Nenhum lançamento neste mês." e o botão de planilha continua (a planilha sai só com o cabeçalho).

---

## 8. Orçamento de bundle e acessibilidade
- A tela é uma rota carregada sob demanda; o JS inicial só ganha os tipos e dois métodos do `ApiService`.
- O seletor tem rótulo; os totais são uma lista de definições (`dl`), lida em ordem por leitor de tela; o botão diz "Baixar planilha de MM/AAAA" para leitor de tela; a tela cabe em 360 px sem rolagem lateral.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | Totais com dados conhecidos: mensalidades e taxas do mês, baixas em formas diferentes, um estorno, um cancelamento, um vencido, e lançamentos de outro mês e de outra competência que não entram | `ResumoDoMesIT` |
| 2 | Previsto = recebido + em aberto; recebido = soma das formas; os totais batem com a soma das linhas da planilha do mesmo mês | `ResumoDoMesIT` |
| 3 | Estorno tira do recebido e põe no em aberto; nova baixa devolve | `ResumoDoMesIT` |
| 4 | Inadimplentes e suspensos de hoje, por nome, com valor em aberto, sem telefone; ativo não aparece | `ResumoDoMesIT` |
| 5 | Planilha: `text/csv`, nome `cobranca-AAAA-MM.csv`, `no-store`, começa com BOM, separador `;`, cabeçalho certo, acentos certos, sem telefone, sem observação | `ResumoDoMesIT` |
| 6 | Download registrado na auditoria com o mês e a quantidade de linhas | `ResumoDoMesIT` |
| 7 | Competência inválida ou fora da faixa dá 400; feirante 403; sem token 401 | `ResumoDoMesIT` |
| 8 | Formato: valor com vírgula, datas `dd/mm/aaaa`, aspas dobradas, quebra de linha, proteção contra fórmula, ordem por nome com acento | `PlanilhaCsvTest` |
| 9 | Tela: abre no mês corrente, troca de mês, mostra totais e formas, lista de inadimplentes com link, mês vazio, erro e "Tentar de novo" | `resumo-do-mes.spec.ts` |
| 10 | Tela: "Baixar planilha" salva `cobranca-AAAA-MM.csv`; sem rede mostra a mensagem e não chama a API | `resumo-do-mes.spec.ts` |
| 11 | T-A9 tem o link "Resumo do mês" | `cobranca.spec.ts` |
| 12 | E2E (computador): com taxas conhecidas num mês só dela, a tela mostra os totais, a planilha baixa com BOM e `;`, a soma das linhas bate com a tela, o associado vencido aparece em "Inadimplentes e suspensos" e o telefone não aparece. Celular e computador: cabe em 360 px | E2E `resumo-do-mes.spec.ts` |
| 13 | Regressão: suítes e E2E existentes (cobrança, baixa, estorno, fatias anteriores), JS inicial no orçamento, arquitetura (AR-10) | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Consulta agrupada na hora, sem tabela de resumo | Tabela de fechamento do mês |
| P-2 | Apóstrofo na frente de texto que começa com `=`, `+`, `-`, `@`, tabulação ou retorno | Não proteger (risco de fórmula no Excel do contador) |
| P-3 | CSV montado em memória e enviado inteiro (centenas de linhas) | Envio em partes |
| P-4 | O download na tela usa o `SalvarArquivo` da F2-S6 | Link direto (não leva o token) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-12), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | O que entra no "mês" | ~~**Mensalidades da competência e taxas com vencimento no mês.** O recebido conta pela competência do lançamento, não pela data do pagamento; a planilha leva a data da baixa para quem quiser o recorte por caixa~~ **Mudado pelo dono em 19/12/2026:** pago pela data do pagamento, com o mês de referência; em aberto e cancelado pelo vencimento (`docs/plano-cobranca-pos-paga.md`, seção 11) |
| **C-2** | Cancelados entram no previsto | **Não.** Aparecem à parte (quantidade e valor) e na planilha com a situação "Cancelado" |
| **C-3** | Vencido é de quando | **De hoje**, na data da feira, como em toda a cobrança |
| **C-4** | Inadimplentes e suspensos de quando | **De hoje**, com o valor em aberto de todos os meses; o sistema não guarda a situação no fim de cada mês |
| **C-5** | Linha de total na planilha | **Não.** Uma tabela limpa, que o contador soma ou filtra; os totais estão na tela |
| **C-6** | O que fica fora da planilha | **Telefone, observação da baixa, quem deu a baixa e comprovante.** A observação é texto livre e pode ter dado de terceiros |
| **C-7** | Box de quando | **Os boxes vigentes hoje.** O vínculo antigo não é guardado por mês |
| **C-8** | Formato dos números e datas | **Português do Brasil:** `150,00` (sem separador de milhar, para não confundir a importação) e `dd/mm/aaaa` |
| **C-9** | Registrar o download | **Sim**, na auditoria: quem, qual mês e quantas linhas. A planilha leva nomes e valores |
| **C-10** | Quais meses | **Os mesmos da geração:** de 12 meses atrás até 1 mês à frente |
| **C-11** | Aviso de privacidade na tela | **Sim**, uma linha antes do botão |
| **C-12** | Sem rede | **Não guarda nada no aparelho**; mostra a mensagem, como o resto da Diretoria |

### 10.3 Riscos
- **R-1, recorte errado para o contador:** se o contador trabalhar por caixa (data do pagamento), o "recebido" da tela não é o número dele. Mitigação: a planilha tem a data da baixa; perguntar ao contador no gate de piloto. **Resolvido pelo dono em 19/12/2026:** o relatório passou a ser pelo mês do pagamento (seção 4.1).
- **R-2, Excel com outra configuração:** um Excel em inglês lê `150,00` como texto. Mitigação: a DF-13 e o público (associação no Brasil); o Google Planilhas em português lê certo. Fica no roteiro do gate.
- **R-3, planilha esquecida no computador:** fora do controle do sistema. Mitigação: o aviso de privacidade e o registro na auditoria.

---

## 11. Documentação a atualizar com o código
- `docs/architecture.md`: endpoints do resumo e da planilha, método novo da API da associação, ação `PLANILHA_BAIXADA`.
- `docs/manual-diretoria.md`: como ver o resumo do mês e baixar a planilha.
- `docs/gate-de-piloto.md`: abrir a planilha no Excel e no Google Planilhas de verdade e conferir com o contador.
- `docs/fase-2-plano.md`: F2-S7 detalhada e na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: épico do relatório.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código
Na `main` em 12/12/2026, aprovada pelo dono direto na `main` só para esta fatia (sem PR). Sem migration.

- `fa31752`: resumo do mês e planilha (servidor, tela T-A15, link em T-A9), `PlanilhaCsvTest`, `ResumoDoMesIT`
  (9 testes), testes de tela, E2E nos dois aparelhos, manual da Diretoria 1.6, gate de piloto, arquitetura, PRD,
  plano e épico.
- `bbc05a1`: o seletor de mês marcava o primeiro mês da lista enquanto o resumo era do mês corrente; agora marca o
  escolhido. A rota nova entrou na matriz offline (US-37), e a tela, sem rede, mostra o aviso padrão das telas de
  leitura em vez de um texto próprio.

CI da `main` em `bbc05a1`: servidor (452 testes), tela, operação e imagens verdes; E2E com 158 testes passando, os
da fatia inclusos, e só as duas oscilações já conhecidas (busca da vitrine "maca"/"Maçã" e contagem de comunicados
novos no celular), que passaram na repetição e reprovaram a rodada por `failOnFlakyTests`. A primeira rodada de
`bbc05a1` também teve duas oscilações de tempo em testes antigos (`UltimaContaAtivaConcorrenteIT` e o print do
comprovante no diálogo de baixa), que passaram ao rodar de novo os jobs uma vez. Cobrança, baixa, estorno e as
fatias anteriores seguem passando.

As escolhas C-1 a C-12 (seção 10.2) seguem as opções mais conservadoras e ainda não foram revistas pelo dono.
