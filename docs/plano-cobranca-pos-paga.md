# Plano: cobrança "usa primeiro, paga depois" (a mensalidade de um mês vence no mês seguinte)

Estado: **construído na branch `claude/cobranca-pos-paga`** (pedido dele "Construir a cobrança", 19/12/2026), esperando o
"direto na main" dele. Escolhas feitas na construção na seção 10.
**Decidido por ele em 19/12/2026 (seção 5):** seguir as 4 recomendações (P-1 a P-4). Ele respondeu "Sim, direto na
main" (19/12/2026, 11:11 no horário dele) à pergunta "Sigo as 4 recomendações e levo o plano, que é só documento,
direto na main?". O "direto na main" vale só para este documento.
Escrito em 19/12/2026 sobre a main em `807e78d`, a pedido dele. Ele explicou como a associação cobra: "Pelo que eu
entendo, ela usa primeiro e paga depois... Por exemplo, mês de janeiro eu pago de dezembro" e pediu "Planejar a
mudança" (19/12/2026).

Código lido: `GeracaoMensalidades`, `Competencia`, `Vencimento`, `SituacaoDeInadimplencia`, `RotinaDeInadimplencia`,
`ReavaliacaoDeInadimplencia` (chamada na geração), `LancamentoService` (taxa avulsa, lista, mensalidades da
competência), `CobrancaDoFeirante`, `MensagemDePagamento`, `ResumoDoMes`, `ResumoFinanceiroJdbc`, `CalculoPorDia`,
`FeirasDoMes` (`datas` e `periodos`), `DiretorioDosAssociados.todos`, `ConfiguracaoAdminController`, e no frontend
`configuracao-cobranca.ts`, `cobrancas.ts`, `mensalidades.ts` e `lugares.ts` (aviso ao cancelar data). Planos lidos:
`s6-cobranca-diretoria.md` (6.2), `s7-cobranca-feirante-e-inadimplencia.md`, `f2-s7-relatorio-financeiro-simples.md`
(C-1, C-10, R-1), `plano-feira-itinerante.md` (FI-S5, DD-2, DD-5), `gate-de-piloto.md` e os três guias.

Convenção: **PP-n** = decisão deste plano (recomendação, a confirmar por ele) · **P-n** = pergunta que só ele
responde · **R-n** = risco.

---

## 1. O que acontece hoje (conferido no código)

- A Diretoria clica em **Gerar mensalidades** e escolhe o mês. O sistema grava a competência como o dia 1 do mês e
  o **vencimento no dia escolhido na configuração (1 a 28) do mesmo mês** (`GeracaoMensalidades.planejar`:
  `mes.atDay(diaVencimento)`).
- "Vencido" é calculado: em aberto e com vencimento antes de hoje, na data da feira (`Vencimento.vencido`).
- Todo dia às 00:10 a rotina marca `inadimplente` quem tem algo vencido. A tolerância (15 dias por padrão) conta do
  vencimento mais antigo em aberto; esgotada, a banca some da vitrine e novas reservas são recusadas
  (`SituacaoDeInadimplencia`).
- A geração aceita de 12 meses atrás até 1 mês à frente (`Competencia.ler`). O relatório do mês usa a mesma faixa
  (C-10).
- Se o mês gerado já venceu, a prévia avisa e os lançamentos nascem vencidos, com a inadimplência reavaliada na hora.
- Na regra por dia e na regra por dia e por lugar, a conta usa as datas do mês nos **dias de feira que estão ativos
  no dia da geração**, no **lugar de costume do dia da geração**, mais as mudanças e cancelamentos daquela data
  (`FeirasDoMes.datas`). Os dias da banca de cada feirante têm início e fim, então entrada e saída no meio do mês já
  contam certo (`periodos`).
- Na regra mensal por box, valem os boxes **vinculados no dia da geração**.
- Quem está `suspenso` **no dia da geração** não recebe a mensalidade (RN-MEN-03).
- Taxa avulsa: a Diretoria escolhe o vencimento. Pix Copia e Cola, comprovante e "Informar pagamento" dependem do
  lançamento e do valor, não do mês.
- Relatório (C-1): mensalidades **pela competência** e taxas pelo mês do vencimento.

### 1.1 O problema, com um exemplo

Dia do vencimento 10, tolerância 15 dias. A associação recebe a mensalidade de dezembro em janeiro.

| Data | Hoje (vence no mesmo mês) |
|---|---|
| Diretoria gera dezembro | Vencimento 10/12/2026 |
| 11/12/2026 | Todos os que ainda não pagaram (que é todo mundo, porque só pagam em janeiro) ficam `inadimplente`, com alerta no celular |
| 26/12/2026 | A tolerância acaba e as bancas **somem da vitrine** em plena época de vendas |
| Janeiro | Cada baixa traz uma banca de volta, uma a uma |

Do jeito atual, o sistema esconde a banca de quem paga em dia.

---

## 2. As opções

### 2.1 Opção A: a mensalidade sempre vence no mês seguinte (recomendada)

O vencimento passa a ser o dia escolhido **do mês seguinte** ao da mensalidade. Dezembro/2026 vence em 10/01/2027.

| Data | Com a opção A |
|---|---|
| Diretoria gera dezembro (nos primeiros dias de janeiro, ver PP-2) | Vencimento 10/01/2027 |
| Até 10/01/2027 | Ninguém fica inadimplente; o feirante vê "Vence em 10/01/2027" |
| 11/01/2027 | Quem não pagou fica `inadimplente`, com o alerta dos dias que faltam |
| 26/01/2027 | Quem ainda não pagou tem a banca oculta (último dia visível: 25/01) |

- É uma linha no cálculo do vencimento, mais textos de tela e guias. **Sem migration.**
- A regra da inadimplência, a tolerância, a baixa, o Pix, o comprovante e o "Informar pagamento" não mudam: só passam
  a contar a partir do vencimento novo.
- Serve para as três regras de cobrança (mensal por box, por dia, por dia e por lugar).

### 2.2 Opção B: a Diretoria escolhe na configuração "vence no próprio mês" ou "vence no mês seguinte"

Igual à A, com uma escolha a mais na Configuração de cobrança, já marcada em "mês seguinte".

- Serve se um dia a associação mudar para cobrar adiantado.
- Custa uma migration (`V22`, uma coluna), mais um campo na tela, na auditoria, nos testes e nos guias.
- Não recomendada agora: é uma associação só, ela já cobra depois, e o sistema ainda não tem dados reais. Se um dia
  precisar, a B entra sem desfazer nada da A.

### 2.3 Opções descartadas

- **Gerar "janeiro" para cobrar o uso de dezembro.** Na regra por dia, a conta contaria as feiras de janeiro, não as
  de dezembro, e a descrição diria o mês errado.
- **Só aumentar a tolerância para uns 45 dias.** O feirante continuaria marcado como `inadimplente` desde o dia 11
  do próprio mês, com o alerta no celular, sem dever nada ainda.

---

## 3. Decisões do plano (recomendações, a confirmar)

| Código | Decisão | Por quê |
|---|---|---|
| **PP-1** | **Opção A:** a mensalidade do mês X vence no dia configurado do mês X+1. Dezembro vence em janeiro do ano seguinte | É o jeito que a associação já cobra (P-1) |
| **PP-2** | **Quando gerar:** o recomendado passa a ser gerar o mês **depois que ele termina**, nos primeiros dias do mês seguinte e antes do vencimento. A geração continua aceitando o mês atual, mas a prévia avisa: "Dezembro ainda não terminou. Feira cancelada ou dia mudado depois de gerar não muda a mensalidade." A geração deixa de aceitar o **mês que vem** (hoje aceita 1 mês à frente), porque não faz sentido cobrar o uso de um mês que nem começou | Gerando depois do mês, as feiras canceladas e as faltas de dezembro já são conhecidas e a conta sai certa. O aviso ao cancelar data quase não vai aparecer (P-2) |
| **PP-3** | **A prévia e a confirmação mostram o vencimento por extenso:** "Mensalidade 12/2026, vence em 10/01/2027" | Evita a Diretoria achar que gerou o mês errado |
| **PP-4** | **A descrição continua "Mensalidade 12/2026".** A tela do feirante continua com "Vence em 10/01/2027" (já mostra) | O mês na descrição é o do uso; o vencimento diz quando pagar. Sem texto novo na tela do feirante |
| **PP-5** | **Configuração de cobrança:** o campo passa a se chamar "Dia do vencimento, no mês seguinte (1 a 28)", com a dica "Com 10, a mensalidade de dezembro vence em 10 de janeiro." A faixa 1 a 28 continua | Deixa claro o efeito sem a Diretoria precisar ler o guia |
| **PP-6** | **Mensalidades já geradas não mudam** (como o valor, S6 P-4). Quem quiser o vencimento novo cancela e gera de novo | Hoje só há dados de teste (ele disse que os dados do Postgres são só de teste). Nada de mexer em dado gravado |
| **PP-7** | **Relatório continua pelo mês da cobrança (C-1).** Ver a seção 4 | Bate com "janeiro eu pago de dezembro": o relatório de dezembro mostra o que dezembro deve e o que já entrou por ele (P-3) |
| **PP-8** | **Suspenso no dia da geração continua sem mensalidade automática** (RN-MEN-03). A prévia já mostra quantos suspensos ficam de fora; o texto ganha "Se ele usou a feira no mês, lance uma taxa." | Com a geração depois do mês, quem foi suspenso nos primeiros dias de janeiro não recebe a de dezembro. O sistema não guarda desde quando a pessoa está suspensa, então cobrar sozinho exigiria guardar esse histórico (P-4) |
| **PP-9** | **Taxa avulsa sem mudança:** a Diretoria continua escolhendo o vencimento | Uma taxa pode ser de uso passado ou futuro; quem sabe é a Diretoria |
| **PP-10** | **Inadimplência e tolerância sem mudança de regra.** A rotina das 00:10, o alerta e a banca oculta só passam a partir do vencimento no mês seguinte | Nada a construir; os testes conferem as datas novas |
| **PP-11** | **Pix Copia e Cola, comprovante, "Informar pagamento" e a mensagem do WhatsApp sem mudança.** A mensagem já leva a descrição e o vencimento ("Mensalidade 12/2026", vencimento 10/01/2027) | Dependem do lançamento, não do mês |
| **PP-12** | **Aviso ao cancelar data sem mudança:** cancelar uma data de dezembro continua mostrando as mensalidades de dezembro | A data e a competência continuam do mesmo mês |
| **PP-13** | **Começo do piloto:** se o piloto começar em fevereiro, a primeira mensalidade gerada no sistema é a de fevereiro, que vence em março. Para receber pelo sistema em fevereiro, a Diretoria gera também **janeiro** (a geração aceita até 12 meses para trás) | Sem isso, o primeiro mês do piloto não tem nada para pagar. Entra no gate de piloto |

---

## 4. Efeito no relatório pelo mês da cobrança

O resumo do mês (F2-S7) conta as mensalidades pela competência (C-1). Com a opção A:

- O que entra em **janeiro** pela mensalidade de **dezembro** aparece no relatório de **dezembro**.
- O relatório de dezembro só fica completo depois do vencimento em janeiro. Olhado em 20/12, mostra tudo "em aberto"
  e nada vencido; olhado em 15/01, mostra o recebido em janeiro por dezembro e, como vencido, quem não pagou até 10/01.
- O relatório de **janeiro** fica vazio de mensalidades até a Diretoria gerar janeiro, no começo de fevereiro.
- As **taxas** continuam pelo mês do vencimento: uma taxa que vence em janeiro aparece em janeiro.
- A planilha já leva a data da baixa, então o contador consegue montar o recorte pelo dia do pagamento sem nada novo.

Exemplo, com 3 feirantes de R$ 162,50 em dezembro (5 quintas a R$ 32,50), dois pagam em 08/01 e um não paga:

| Relatório | Olhado em 20/12/2026 | Olhado em 15/01/2027 |
|---|---|---|
| Dezembro/2026 | Previsto R$ 487,50 · Recebido R$ 0,00 · Em aberto R$ 487,50, dos quais vencido R$ 0,00 | Previsto R$ 487,50 · Recebido R$ 325,00 · Em aberto R$ 162,50, dos quais vencido R$ 162,50 |
| Janeiro/2027 | Vazio | Vazio (janeiro é gerado em fevereiro) |

Se o contador preferir pelo dia do pagamento (regime de caixa), o recebido de dezembro passaria para janeiro. Isso
é a pergunta R-1 do relatório, que já está aberta para o contador; aqui vira a P-3.

---

## 5. Perguntas para ele (respondidas em 19/12/2026: as 4 recomendações)

| Código | Pergunta | Opções | Recomendação (escolhida por ele) |
|---|---|---|---|
| **P-1** | A mensalidade de um mês vence sempre no mês seguinte, no dia da configuração? | **A:** sempre no mês seguinte · **B:** a Diretoria escolhe na configuração | **A**, mais simples, sem migration (seção 2) |
| **P-2** | Quando a Diretoria gera as mensalidades? | **Depois que o mês termina**, com aviso se gerar antes (PP-2) · só deixar gerar depois que o mês termina | **Deixar gerar o mês atual com aviso**, para não travar a Diretoria |
| **P-3** | O relatório do mês continua pelo mês da cobrança (dezembro pago em janeiro aparece em dezembro)? | **Pelo mês da cobrança**, como hoje · pelo dia do pagamento | **Pelo mês da cobrança** até o contador responder a R-1 (seção 4) |
| **P-4** | Quem é suspenso depois do fim do mês e antes da geração recebe a mensalidade do mês que usou? | **Não**, a Diretoria lança uma taxa se for o caso (PP-8) · sim, o sistema cobra sozinho (exige guardar desde quando a pessoa está suspensa) | **Não**, e a prévia lembra a taxa |

---

## 6. O que muda por dentro (para a opção A)

| Onde | Mudança |
|---|---|
| `GeracaoMensalidades.planejar` | `vencimento = mes.plusMonths(1).atDay(diaVencimento)` |
| `Competencia.ler` | A geração aceita de 12 meses atrás até o **mês atual**; o relatório mantém a faixa de hoje (separar o limite da geração do limite do relatório) |
| `Previa` | Campo novo `mesAindaNaoTerminou` para o aviso do PP-2. O aviso "Esta competência já venceu" continua (agora só aparece se gerar depois do dia 10 do mês seguinte) |
| `cobrancas.ts` | Prévia e confirmação com "vence em" por extenso (PP-3), aviso do mês não terminado, texto dos suspensos (PP-8) |
| `configuracao-cobranca.ts` | Rótulo e dica do dia do vencimento (PP-5) |
| Banco | **Nada.** Sem migration na opção A. Na opção B, `V22` com a coluna da escolha |

Nada muda em `Vencimento`, `SituacaoDeInadimplencia`, `RotinaDeInadimplencia`, `ResumoDoMes`, `CobrancaDoFeirante`,
`MensagemDePagamento`, Pix, comprovante, taxa avulsa ou `lugares.ts`.

### Testes previstos

- Gerar dezembro/2026 com dia 10: vencimento 10/01/2027 (virada de ano); gerar novembro: 10/12/2026.
- Gerar o mês que vem é recusado; gerar o mês atual mostra o aviso de mês não terminado.
- Inadimplência: com a mensalidade de dezembro em aberto, ninguém fica inadimplente em 11/12 nem em 10/01; fica em
  11/01; a banca aparece em 25/01 e some em 26/01; a baixa a traz de volta na hora.
- Gerar dezembro em 15/01: nasce vencido e a reavaliação acontece na hora (o caso de hoje, com a data nova).
- Relatório: o recebido em janeiro por dezembro conta em dezembro; vencido conferido em 20/12 e em 15/01.
- Ajustar os testes que esperam o vencimento no mesmo mês: `GeracaoMensalidadesIT`, `RotinaDeInadimplenciaIT`,
  `GatilhosDeReavaliacaoIT`, `LancamentosIT`, `InadimplenciaBase`, `CobrancaBase` e o E2E da cobrança da Diretoria e
  do feirante.

### Documentos

- PRD: RN-MEN-01 (o dia do vencimento é do mês seguinte) e nota em RN-MEN-03 (suspenso no dia da geração).
- `s6-cobranca-diretoria.md` 6.2: nota de que o vencimento passou para o mês seguinte.
- `f2-s7-relatorio-financeiro-simples.md`: nota em C-1 com o exemplo da seção 4.
- Guia da associação (configuração e cobrança), manual da Diretoria (gerar mensalidades e resumo do mês), guia do
  feirante (mensalidade): explicar "usa em dezembro, paga até 10 de janeiro"; PDFs refeitos.
- `gate-de-piloto.md`: no item da configuração, o dia do vencimento no mês seguinte; item novo para gerar o mês
  anterior ao início (PP-13); conferir no piloto que ninguém fica inadimplente antes do vencimento.

---

## 7. Riscos

| Código | Risco | O que reduz |
|---|---|---|
| **R-1** | Gerando depois do mês, uma mudança feita em janeiro nos **dias de feira** (um dia deixa de ter feira) ou no **lugar de costume** (outro lugar, outro valor) muda a conta de dezembro, porque a geração usa os dias e lugares do dia em que é feita. Na regra mensal por box, vale o box vinculado no dia da geração | Gerar nos primeiros dias do mês, antes de mudar dias e lugares; a prévia mostra a regra e o total, e cada mensalidade mostra como a conta foi feita. Guardar o histórico dos dias e lugares fica fora (só se acontecer no piloto) |
| **R-2** | Quem sai da associação e é suspenso antes da geração não recebe a mensalidade do último mês | Prévia lembra a taxa (PP-8, P-4); o guia da associação diz para gerar antes de suspender |
| **R-3** | Mensalidades de teste já geradas ficam com o vencimento antigo | Só dados de teste (PP-6); cancelar e gerar de novo |
| **R-4** | O feirante vê "Mensalidade 12/2026, vence em 10/01/2027" e acha que está atrasado | Guia do feirante explica; a Diretoria avisa no comunicado de início |
| **R-5** | O relatório de um mês só fecha no mês seguinte | Seção 4 e manual da Diretoria |

---

## 8. Fora deste plano

- Guardar o histórico dos dias de feira, dos lugares e dos boxes para a conta não mudar com mudanças posteriores
  (R-1).
- Gerar as mensalidades sozinho no começo do mês (a geração continua manual).
- Mudar o relatório para o dia do pagamento (só se o contador pedir, P-3).
- Anonimização LGPD (o nome nos pagamentos de quem sai fica 5 anos, decidido por ele em 19/12/2026): não muda com
  este plano.

---

## 9. Próximos passos

1. ~~Ele responde P-1 a P-4.~~ Feito em 19/12/2026: as 4 recomendações.
2. ~~Levar este plano para a `main`.~~ Feito em 19/12/2026, com o "direto na main" dele.
3. ~~Construir só com o pedido dele, numa fatia: cálculo, prévia, telas, testes, documentos, guias e PDFs.~~ Feito em
   19/12/2026 na branch `claude/cobranca-pos-paga` (seção 10), esperando o "direto na main" dele.
4. No gate de piloto: gerar o mês anterior ao início (PP-13) e conferir as datas da inadimplência.

---

## 10. Construção (19/12/2026)

Pedido dele: "Construir a cobrança" (19/12/2026). Branch `claude/cobranca-pos-paga`, sobre a `main` em `00e07ad`.
Opção A com as 4 recomendações (P-1 a P-4). **Sem migration.**

### 10.1 O que mudou

| Onde | Mudança |
|---|---|
| `Competencia` | `vencimento(mes, dia)` = dia do mês seguinte (PP-1). `lerParaGerar` aceita de 12 meses atrás até o mês atual (PP-2); `ler` continua com a faixa do relatório (até 1 mês à frente, C-10) |
| `GeracaoMensalidades` | Vencimento pelo `Competencia.vencimento`; geração e prévia pela faixa nova; `Previa.mesAindaNaoTerminou` (a competência é o mês de hoje) |
| `cobrancas.ts` | Lista de meses de 12 atrás até o atual; o diálogo abre no mês passado; prévia com "Mensalidade 12/2026, vence em 10/01/2027." (PP-3); aviso do mês não terminado; texto dos suspensos (PP-8); o aviso depois de gerar repete o vencimento |
| `configuracao-cobranca.ts` | Rótulo "Dia do vencimento, no mês seguinte (1 a 28)" e a dica do exemplo (PP-5) |
| Testes | `CobrancaPosPagaIT` novo (datas fixas de 2031 e 2032: virada do ano, inadimplência em 11/01, banca visível em 25/01 e oculta em 26/01, baixa traz de volta, mês que vem recusado, gerar depois do vencimento, relatório da seção 4). Ajustados: `CalculoMensalidadeTest`, `GeracaoMensalidadesIT`, `GatilhosDeReavaliacaoIT`, `LancamentosIT`, `ResumoDoMesIT`, `cobranca.spec.ts`, E2E `cobranca-diretoria.spec.ts` |
| Documentos | PRD (RN-MEN-01 e RN-MEN-03), `s6-cobranca-diretoria.md` 6.2, `f2-s7-relatorio-financeiro-simples.md` 4.1, guia do feirante 1.20, guia da associação 1.17, manual da Diretoria 1.21 (seção 20 nova), gate de piloto 1.6 |
| Telas dos guias | `dados-de-exemplo.ts` gera o mês retrasado (pago no mês passado, menos o Carlos) e o mês passado (vence neste mês); o print da geração mostra o mês atual com o aviso; o resumo do mês é o do mês passado |

### 10.2 Escolhas feitas na construção (não revisadas por ele)

| Código | Escolha | Por quê |
|---|---|---|
| **CC-1** | Dois limites em `Competencia`: `lerParaGerar` (até o mês atual) e `ler` (relatório, até 1 mês à frente, como antes) | O plano separa os dois (seção 6); o relatório não muda |
| **CC-2** | O diálogo **Gerar mensalidades** abre no **mês passado** (o que acabou de terminar), e não no mês atual | É o mês recomendado no PP-2; abrir no atual mostraria o aviso toda vez |
| **CC-3** | A prévia começa com "**Mensalidade 12/2026, vence em 10/01/2027.**" em negrito, antes de "N associados vão receber..."; o aviso de sucesso diz "2 mensalidades criadas: Mensalidade 12/2026, vence em 10/01/2027." | PP-3, nas palavras do plano |
| **CC-4** | O aviso do mês não terminado é a faixa amarela de alerta, com o nome do mês: "Dezembro ainda não terminou. Feira cancelada ou dia mudado depois de gerar não muda a mensalidade." | Texto do PP-2; mesma faixa do aviso "Esta competência já venceu" |
| **CC-5** | Texto dos suspensos no plural: "1 suspensos: não recebem agora. Se algum usou a feira no mês, lance uma taxa." | A linha da prévia já é no plural; um texto só serve para 1 ou mais |
| **CC-6** | O texto do diálogo passou a ser "Escolha o mês que a feira usou. A mensalidade vence no mês seguinte. Quem já tem a mensalidade desse mês não recebe outra." | Diz o efeito antes de escolher |
| **CC-7** | A dica da configuração junta o exemplo com a frase que já existia: "Com 10, a mensalidade de dezembro vence em 10 de janeiro. Sem o dia do vencimento não é possível gerar mensalidades." | PP-5 sem perder o aviso antigo |
| **CC-8** | O mês que vem é recusado com a mesma mensagem da faixa ("Escolha um mês entre 12/2025 e 12/2026.") | Sem mensagem nova; a tela nem oferece o mês que vem |
| **CC-9** | Testes que contavam com "o mês passado já venceu" passaram a usar o mês de **dois meses atrás**, e o teste novo usa datas fixas | O mês passado agora vence no dia N deste mês: o resultado mudaria com o dia em que o teste roda |
| **CC-10** | Seção 20 nova no manual da Diretoria com o exemplo completo (gerar, aviso, suspensos, primeiro mês, mensalidades antigas) | O manual não tinha uma seção de gerar mensalidades fora da cobrança por dia |
| **CC-11** | Versões dos guias: feirante 1.20, associação 1.17, manual 1.21, gate 1.6. A branch `claude/historico-do-cliente` usa os mesmos números | Quem for para a `main` por último renumera as versões e refaz os PDFs |
