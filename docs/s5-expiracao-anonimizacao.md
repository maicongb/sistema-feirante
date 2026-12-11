# Plano Detalhado da Fatia S5 — Reservas que ninguém atendeu expiram sozinhas e os dados do cliente somem em 30 dias

| Campo | Valor |
|---|---|
| Versão | 1.0 (**para revisão, antes do código**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seção 3.3, S5), `docs/prd.md` v1.2 (US-33, US-36, US-38, RN-RES-04, 06 e 10, RN-DIA-04, RNF-SEG-06, D5), `docs/architecture.md` (3.3, 3.4, 3.5, 5.4, 6.9, AR-5, AR-7, AR-9), `docs/s4-reserva.md` (premissas, seção 8 e riscos), `docs/roadmap-fases.md` |
| Estado | **Concluída e commitada em 11/12 (commit `3d4ca68`, branch `claude/project-phase-b7c72b`).** Decisões Q-1 a Q-6 na seção 13; diferenças do plano na seção 14 |
| Convenção | **[Premissa]** = escolha de mecânica onde o plano não decide, a confirmar no review · **Pergunta aberta** = decisão que precisa de você antes do código, sem palpite meu além da recomendação indicada |

> Nome do arquivo de referência: o plano da S3 chama-se `docs/s3-banca-e-vitrine.md` (não `s3-vitrine.md`). O formato seguido é o dele e o da S4.

---

## 1. Objetivo e escopo

### 1.1 Jornada
Ao fim do dia de feira, reservas que ninguém respondeu **expiram** e as confirmadas que ninguém marcou como retiradas **se encerram**, sem ninguém apertar nada. Passados 30 dias da reserva, **nome, telefone e observação** do cliente desaparecem, e itens, estado e datas continuam como histórico da banca. Se o sistema ficou fora do ar na hora agendada, ao voltar ele recupera o que ficou para trás. O feirante que tenta responder uma reserva já vencida, com ou sem rede, vê o motivo em português.

### 1.2 Histórias

| História | Na S5 |
|---|---|
| US-33 Expirar reservas automaticamente | Completa: `PENDENTE` → `EXPIRADA`, `CONFIRMADA` → `ENCERRADA`, confirmar expirada informa que expirou |
| US-36 Anonimizar dados após 30 dias | Completa: rotina diária em lotes, verificável |
| US-38 (parte: "ação na fila que ficou inválida, ex.: reserva já expirada") | A fila **já** mostra o motivo do 409 desde a S4. A S5 prova o caso com teste e ajusta as mensagens (seção 6) |

### 1.3 Pronto quando (plano do PO, com relógio de teste)
1. Reserva pendente vira `EXPIRADA` depois do fechamento; confirmar uma expirada devolve "a reserva expirou".
2. Reserva confirmada e não concluída vira `ENCERRADA`.
3. Reserva com mais de 30 dias perde nome, telefone e observação e mantém itens, estado e datas; com 30 dias ou menos nada muda; rodar de novo não altera nada.
4. Reiniciar o sistema depois do horário agendado recupera o que ficou pendente.

### 1.4 Fora da S5 (não construir agora)
- Painel, relatório ou tela da Diretoria sobre reservas, expiradas ou anonimizadas (S6 em diante).
- Rotina de inadimplência e visibilidade (S7). A Arquitetura 3.3 lista os três jobs juntos; **só dois são desta fatia**.
- Aviso automático ao cliente de que a reserva expirou, página de acompanhamento (PM-11, Fase 2).
- Apagar linhas de reserva (a retenção é de **anonimização**, o histórico permanece, RN-RES-10).
- Endpoint para disparar as rotinas à mão, ShedLock ou Quartz (instância única, AR-9).
- Retenção de **backup** e teste de restauração (S9, AR-7). Ver risco R-2.
- Qualquer coisa de cobrança, Pix ou configuração de mensalidade (S6/S7).

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Agendamento ligado e controlável.** Habilitar `@Scheduled` e criar uma chave de configuração para ligar e desligar as rotinas. Nos testes elas ficam **desligadas** por padrão, para não competirem com o relógio de teste | A aplicação sobe com as rotinas ligadas e desligadas. As suítes existentes (206 testes) seguem verdes |
| 2 | **Expiração** (`reserva.service`): dois `UPDATE` em massa condicionados ao estado e a `fechamento_em <= agora`, numa transação | `ExpiracaoReservaIT` com `RelogioDeTeste`: antes do fechamento nada muda; depois, `PENDENTE` → `EXPIRADA` e `CONFIRMADA` → `ENCERRADA`; outros estados intactos; segunda execução não altera nada |
| 3 | **Defesa na consulta ampliada** (depende de Q-3): `concluir` também compara `fechamento_em`; mensagens próprias para `EXPIRADA` e `ENCERRADA` | `RespostaReservaIT`: confirmar, recusar e concluir reserva vencida, **antes e depois** da rotina, dão o mesmo 409 e a mesma mensagem |
| 4 | **Anonimização** em lotes: `cliente_nome`, `cliente_telefone` e `observacao` viram `NULL`, grava `anonimizado_em`. Lote padrão de 500, cada lote em transação própria, repetindo até o lote vir menor que o tamanho | `AnonimizacaoReservaIT`: limite de 30 dias (exato e 1 segundo depois), idempotência, vários lotes (com lote pequeno de teste), itens e datas preservados, `CHECK` do banco satisfeito |
| 5 | **Agendar e recuperar**: expiração a cada 5 minutos, anonimização diária às 03:30, e **uma execução de cada ao iniciar** | `RotinasDeReservaIT`: ao disparar o evento de partida com o relógio adiantado, as duas rotinas tratam o que ficou para trás. Teste unitário confere a expressão e o fuso do agendamento |
| 6 | **Regras de arquitetura**: as rotinas ficam em `reserva`, sem novas dependências | `ArquiteturaTest` verde, sem regra nova |
| 7 | **Frontend**: estados `Expirada` e `Encerrada` sem ações, "dados apagados" na lista e no detalhe, poda do que ficou no aparelho (Q-5), fila com ação sobre reserva vencida | Specs de reservas e da fila; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` seguem verdes |
| 8 | **Documentação**: fechar este plano (estado e diferenças), nota na Arquitetura 3.5 sobre a numeração das migrations, riscos da S4, README | Revisão por leitura; links e números conferem com o código |
| 9 | **Suítes completas**: backend com `-Duser.timezone=UTC`, frontend, build com limite de bundle e E2E de regressão | Tudo verde. Nenhum E2E novo (seção 9) |

---

## 3. Banco de dados

### 3.1 Migration: **nenhuma é necessária** [Premissa P-1]
A `V3__reservas.sql` (S4) já trouxe tudo o que a S5 usa:

| Necessidade | Já existe |
|---|---|
| Achar reservas vencidas para expirar | `ix_reserva_expiracao (estado, fechamento_em) WHERE estado IN ('PENDENTE','CONFIRMADA')` |
| Achar reservas com mais de 30 dias para anonimizar | `ix_reserva_anonimizacao (criado_em) WHERE anonimizado_em IS NULL` |
| Garantir que a anonimização é consistente | `ck_reserva_anonimizacao`: anonimizada exige nome, telefone e observação nulos; não anonimizada exige nome e telefone preenchidos |
| Estados `EXPIRADA` e `ENCERRADA` | `ck_reserva_estado` já os aceita |

Não há coluna de auditoria nova: a S4 já decidiu que escritas de reserva não são auditadas (RNF-SEG-07), e `anonimizado_em` registra o momento. **Se o review pedir uma `V4__...sql`** (por exemplo, para um índice por `dia_feira`), ela entra com a numeração por ordem de chegada (D-1) e só com o que a S5 usa. A Arquitetura 3.5 chama a migration de reservas de `V4`; na prática ela é a `V3`, então o plano propõe só atualizar essa tabela do documento.

### 3.2 O que as rotinas escrevem

| Rotina | Escreve | Não mexe |
|---|---|---|
| Expiração | `estado`, `atualizado_em` (= agora) | `respondido_em` (ninguém respondeu), dados do cliente |
| Anonimização | `cliente_nome`, `cliente_telefone`, `observacao` = `NULL`; `anonimizado_em` = agora; `hash_requisicao` (ver Q-1) | `estado`, `dia_feira`, `retirada_horario`, `fechamento_em`, `criado_em`, `atualizado_em`, `codigo`, itens |

---

## 4. Rotinas

### 4.1 Expiração [Premissa P-2]
Duas instruções, na mesma transação, cada uma condicionada ao estado atual (por isso repetir é seguro, Arquitetura 3.3):
1. `PENDENTE` com `fechamento_em <= agora` → `EXPIRADA`.
2. `CONFIRMADA` com `fechamento_em <= agora` → `ENCERRADA`.

`fechamento_em` já foi gravado na criação da reserva (S4), então a rotina **não recalcula** dia de feira nem fuso. `RECUSADA` e `CONCLUIDA` são finais e nunca mudam. Roda a cada 5 minutos (atraso fixo entre execuções, não relógio de parede) e uma vez ao iniciar.

### 4.2 Anonimização [Premissa P-3]
- Alvo: `anonimizado_em IS NULL` e `criado_em < agora − 30 dias` ("mais de 30 dias": **exatamente 30 dias não muda**, RN-RES-10 e US-36).
- Vale para **qualquer estado**, inclusive `PENDENTE` (caso raro: sistema parado por semanas). O dado pessoal sai em 30 dias mesmo que o estado nunca tenha sido tratado.
- Em lotes de 500 (propriedade configurável, para o teste usar lote pequeno), cada lote numa transação própria, selecionando pelo índice parcial. Repete até o lote vir incompleto. Uma falha num lote não desfaz os anteriores.
- Roda **diariamente às 03:30** e uma vez ao iniciar.
- A resposta do feirante já trata o resultado: `clienteNome`, `clienteTelefone` e `observacao` vêm ausentes e a `mensagemSugerida` não é gerada sem telefone (comportamento da S4, coberto por teste novo).

### 4.3 Agendamento, partida e fuso [Premissa P-4]
- **Instante é UTC**: `fechamento_em`, `criado_em` e `anonimizado_em` são `timestamptz`, comparados com o `Clock` injetável (`Instant`). A comparação **não depende de fuso**, então os testes rodam com `-Duser.timezone=UTC` como no CI.
- O **fuso só entra no horário agendado** da anonimização (03:30 em `America/Sao_Paulo`, AR-5, propriedade `feira.fuso` já existente). A expiração é por intervalo e não tem horário de parede.
- **Partida**: um ouvinte do evento de aplicação pronta executa as duas rotinas uma vez. Como são idempotentes, partidas repetidas e execução duplicada são inofensivas.
- **Uma instância** (AR-9): sem ShedLock. Se um dia houver duas, a idempotência evita dano, mas a execução dobrada gastaria trabalho.
- **Falha**: uma exceção na rotina é registrada com nível de erro (sem dado pessoal) e a próxima execução tenta de novo. Não derruba a aplicação.
- **Registro**: uma linha de log por execução com **contagens** ("expiradas: 3, encerradas: 1", "anonimizadas: 12"). Nunca nome, telefone nem observação (S4, seção 8).

### 4.4 Concorrência com o feirante [Premissa P-5]
A resposta do feirante já bloqueia a linha (`FOR UPDATE`) e a rotina atualiza por instrução condicionada ao estado. Duas situações possíveis, ambas seguras:
- O feirante confirma **antes** da rotina: a reserva vira `CONFIRMADA` e, passado o fechamento, `ENCERRADA`.
- A rotina expira **antes**: a confirmação do feirante recebe 409 `RESERVA_EXPIRADA`.

Não há estado intermediário nem perda de ação. Um teste de concorrência prova que o estado final é sempre um desses dois.

---

## 5. Contratos de API

**Nenhum endpoint novo e nenhuma mudança de formato.** As rotinas são internas (Arquitetura 6.9). O que muda é o conteúdo devolvido pelos endpoints da S4:

| Endpoint | Muda |
|---|---|
| `GET /feirante/reservas` e `/{id}` | Passam a poder trazer `estado` `EXPIRADA` ou `ENCERRADA`. Reserva anonimizada vem **sem** `clienteNome`, `clienteTelefone`, `observacao` e `mensagemSugerida` (o frontend da S4 já tolera os campos ausentes) |
| `POST /feirante/reservas/{id}/confirmacao` e `/recusa` | Sobre reserva vencida: 409 `RESERVA_EXPIRADA` ("Esta reserva expirou."), antes e depois da rotina. Sobre `ENCERRADA`: 409 com mensagem própria (Q-3) |
| `POST /feirante/reservas/{id}/conclusao` | Sobre `ENCERRADA` e `EXPIRADA`: 409 (Q-3). Repetir sobre `CONCLUIDA` segue 200 sem mudar |

Códigos: reaproveita `RESERVA_EXPIRADA` e `RESERVA_ESTADO_INCOMPATIVEL`. Se a Q-3 for resolvida com mensagem separada para `ENCERRADA`, entra o código `RESERVA_ENCERRADA` (novo, anotado na Arquitetura 6.1).

---

## 6. Interface e fila offline

### 6.1 O que muda nas telas (todas já existem desde a S4)

| Tela | Mudança |
|---|---|
| **T-F7 Reservas** | Selos "Expirada" e "Encerrada" (já existem em `selo-reserva`). Aparecem em "Todas" e não em "Pendentes" nem "Confirmadas". Reserva anonimizada mostra "Dados apagados" no lugar de "Cliente" |
| **T-F8 Reserva** | Reserva `EXPIRADA`/`ENCERRADA`: **sem botões de ação** e com uma frase curta do porquê ("Esta reserva expirou porque a feira fechou sem resposta"). Anonimizada: "Dados apagados (30 dias)" (já existe) e sem botão de WhatsApp |
| **T-C3 Reservar** | Sem mudança. O aviso "apagados em 30 dias" passa a ser verdadeiro |

### 6.2 Fila offline do feirante
- **Caso:** o feirante confirma sem rede às 11:55; a rede volta às 12:10, depois do fechamento. O servidor julga pela **hora da chegada**, então responde 409 `RESERVA_EXPIRADA`. A fila (S3) já trata 4xx como falha imediata: o selo vira "Falhou", com o motivo em português e as opções "Tentar de novo" e "Descartar".
- **Estado provisório:** enquanto a ação está pendente, a tela mostra o estado esperado ("Confirmada"). Quando a fila recebe o 409, esse estado provisório **precisa voltar** ao estado real (`Expirada`) depois de recarregar a reserva. A S5 cobre isso com teste.
- **Mensagens** (seção 5): "Esta reserva expirou." (expirada), "Esta reserva foi encerrada ao fim da feira." (Q-3) no lugar do genérico "Esta reserva já foi respondida".
- **Dado no aparelho (LGPD) [Pergunta Q-5]:** a lista de reservas fica no IndexedDB. Um aparelho que ficou semanas offline continua com nome e telefone de reservas já anonimizadas no servidor.

---

## 7. Segurança e LGPD

- **Prazo contado em `criado_em`** (RN-RES-10: "a partir da data da reserva"). Ver Q-2.
- **O `hash_requisicao` guarda um resumo de nome e telefone** (S4: SHA-256 do corpo normalizado). Telefone tem poucas combinações possíveis, então o resumo pode ser revertido por força bruta. **Depois da anonimização o resumo continuaria no banco.** Ver Q-1.
- A chave de idempotência é um UUID aleatório do aparelho e não identifica a pessoa.
- Nada pessoal em log, na mensagem de erro nem no relatório da rotina (só contagens).
- Backup contém dados ainda não anonimizados. Retenção do backup é da S9 (AR-7).
- A S4 **continua sem poder ir a público sem a S5**. Com a S5 pronta, as duas entram juntas no piloto.

---

## 8. Estratégia de teste e relógio
- Todo teste de integração usa o `RelogioDeTeste` já existente (`avancar`, `zerar`) e Testcontainers com PostgreSQL, como as suítes anteriores, sempre com `-Duser.timezone=UTC`.
- As rotinas agendadas ficam **desligadas** nos testes. Os testes chamam o serviço diretamente depois de avançar o relógio, e só um teste liga o agendamento para provar a partida.
- Para criar reserva com `dia_feira` e `fechamento_em` controlados, os testes seguem o helper `abrirFeiraTodoDia()` da S4 (dias de feira pela API da Diretoria, não por SQL).
- Para criar reservas "antigas" (mais de 30 dias) o teste avança o relógio, em vez de gravar datas por SQL.

---

## 9. Critérios de aceite e onde são provados

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | Com o relógio antes do fechamento, nenhuma reserva muda. Depois dele, `PENDENTE` vira `EXPIRADA`. Confirmar a expirada devolve 409 "Esta reserva expirou." | `ExpiracaoReservaIT`, `RespostaReservaIT` |
| 2 | `CONFIRMADA` não concluída vira `ENCERRADA`. `RECUSADA` e `CONCLUIDA` não mudam | `ExpiracaoReservaIT` |
| 3 | Rodar a expiração de novo não altera nada (nem `atualizado_em`) | `ExpiracaoReservaIT` |
| 4 | Confirmar, recusar e concluir reserva vencida **antes** de a rotina rodar dá o mesmo 409 de depois dela | `RespostaReservaIT` |
| 5 | Reserva com mais de 30 dias perde nome, telefone e observação; **mantém** itens, estado, código, dia, horário e datas; `anonimizado_em` é gravado | `AnonimizacaoReservaIT` |
| 6 | Com exatamente 30 dias nada muda. Com 30 dias e 1 segundo, anonimiza | `AnonimizacaoReservaIT` |
| 7 | Rodar a anonimização de novo não altera nada | `AnonimizacaoReservaIT` |
| 8 | Com mais reservas que o tamanho do lote, **todas** são anonimizadas | `AnonimizacaoReservaIT` (lote pequeno) |
| 9 | Reserva anonimizada, aberta pelo feirante, vem sem nome, telefone, observação e mensagem sugerida; a lista também | `AnonimizacaoReservaIT` (via API) |
| 10 | Reiniciar depois do horário agendado recupera o que ficou: reservas vencidas e reservas com mais de 30 dias são tratadas na partida | `RotinasDeReservaIT` |
| 11 | O agendamento está no fuso configurado (03:30) e a expiração roda a cada 5 minutos | `AgendamentoReservaTest` |
| 12 | Rotina e feirante agindo ao mesmo tempo terminam sempre em estado coerente (nenhuma ação perdida) | `ExpiracaoReservaIT` (concorrência) |
| 13 | O log das rotinas traz só contagens, sem nome, telefone ou observação | `RotinasDeReservaIT` (captura de log) |
| 14 | Se Q-1 for aceita: depois da anonimização o `hash_requisicao` não permite reconstruir nome nem telefone | `AnonimizacaoReservaIT` |
| 15 | Fila: confirmar com a rede desligada e religar depois do fechamento mostra "Falhou" com "Esta reserva expirou." e o estado volta a "Expirada" | `offline.spec.ts`, `reservas.spec.ts` |
| 16 | Telas mostram "Expirada" e "Encerrada" sem botões de ação, e "Dados apagados" na lista e no detalhe. Cabem em 360 px e passam em contraste e alvo de toque | `reservas.spec.ts`, `acessibilidade.spec.ts`, `tokens-ux.spec.ts` |
| 17 | Se Q-5 for aceita: reservas com mais de 30 dias saem do nome e do telefone no aparelho ao abrir a lista | `reservas.spec.ts` |
| 18 | Nenhum módulo novo depende de `reserva` e as dependências da S4 não mudam | `ArquiteturaTest` |
| 19 | Regressão da S4: 206 testes de backend, 202 de frontend e os 20 E2E da reserva seguem verdes | Suítes completas |

**E2E: nenhum novo [Pergunta Q-6].** A expiração e a anonimização dependem de **passar o tempo** (fechamento do dia de feira e 30 dias). O E2E roda contra a stack real, sem relógio controlável, e os dias de feira são globais (a S4 já registrou a corrida entre testes). Forçar isso exigiria gravar datas por SQL ou criar um mecanismo só de teste dentro do produto, e o plano recomenda **não** fazer nenhum dos dois. A cobertura vem dos testes de integração com relógio de teste e dos specs do frontend. O E2E da S4 serve de regressão e roda com as rotinas **ligadas**, como em produção.

---

## 10. Premissas e decisões abertas

### 10.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | **Sem migration** na S5, porque a `V3` já tem índices, `CHECK` e estados | Criar `V4` só se o review pedir algo concreto |
| P-2 | Expiração por duas instruções condicionadas, a cada 5 minutos, sem horário de parede | Uma por reserva (mais lenta) ou horário fixo (atrasa a expiração) |
| P-3 | Anonimização de **qualquer estado**, em lotes de 500, diária às 03:30 e na partida | Só estados finais |
| P-4 | Instantes em UTC e comparados com o `Clock`; fuso `America/Sao_Paulo` (AR-5) só no horário agendado | Rodar tudo em UTC (03:30 UTC seriam 00:30 em Brasília) |
| P-5 | Sem bloqueio novo: linha bloqueada na resposta do feirante e instruções condicionadas na rotina | Bloqueio explícito por tabela |
| P-6 | Rotinas ligáveis por propriedade, desligadas nos testes | Sempre ligadas |
| P-7 | `atualizado_em` **não** muda na anonimização (é uma data que "permanece"); `anonimizado_em` marca o momento | Atualizar |
| P-8 | Log com contagens, nível de erro em falha, sem alerta (alerta e monitoramento são da S9) | Métricas já nesta fatia |

### 10.2 Perguntas abertas (precisam da sua resposta antes do código)

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | O `hash_requisicao` é um SHA-256 de nome, telefone e itens. Telefone é fácil de adivinhar por força bruta, então o resumo ainda identificaria a pessoa depois da anonimização. **Na anonimização, sobrescrever o resumo com uma constante (64 zeros)?** Efeito: um reenvio com a mesma chave **depois de 30 dias** daria 409 em vez de devolver a reserva, o que na prática não acontece (o reenvio é de segundos). Não precisa de migration | **Sim, sobrescrever** |
| **Q-2** | Os 30 dias contam da **data da reserva** (`criado_em`, como a Arquitetura e RN-RES-10) ou da **data da feira** (`dia_feira`, até 7 dias depois)? | **`criado_em`**, por ser o texto do PRD |
| **Q-3** | Depois do fechamento, o feirante ainda pode marcar "retirada" numa reserva `CONFIRMADA`? Hoje a S4 deixa (a defesa na consulta só cobre `PENDENTE`), mas quando a rotina roda ela vira `ENCERRADA` e a conclusão passa a dar 409. A janela de 5 minutos é incoerente. **Opção A:** nunca depois do fechamento (a `ENCERRADA` é final, como a Arquitetura 3.4 e o US-33). **Opção B:** permitir `ENCERRADA` → `CONCLUIDA` (muda a máquina de estados e o PRD). Em qualquer caso, `ENCERRADA` ganha mensagem própria ("Esta reserva foi encerrada ao fim da feira.") | **A**, por ser o que o PRD escreve. Diga se na feira real o feirante costuma marcar a retirada depois de fechar |
| **Q-4** | Ação feita **sem rede antes do fechamento** e entregue **depois** dele (fila offline) é julgada pela hora da chegada e falha com "Esta reserva expirou". O plano **não** confia no relógio do aparelho. Aceitar isso, ou aceitar uma tolerância de entrega (ex.: ações com horário anterior ao fechamento, enviado pelo app, valem por até X minutos)? | **Aceitar** na S5 e medir no piloto. A tolerância muda o contrato e confia no relógio do celular |
| **Q-5** | O aparelho do feirante guarda a lista de reservas (IndexedDB) com nome e telefone. Ao abrir a lista, **podar** os dados pessoais de reservas com mais de 30 dias que ficaram guardadas? | **Sim.** Sem isso o app guarda dado que o servidor já apagou |
| **Q-6** | Aceita **não** ter E2E novo para expiração e anonimização, cobrindo com integração e specs (seção 9)? | **Sim** |

---

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-1 | **A S4 só pode ir ao piloto junto com a S5.** Sem a rotina, o aviso "apagados em 30 dias" seria falso | Liberar as duas na mesma entrega. Ao fim da S5 a trava de S4 cai |
| R-2 | **Backup com dado não anonimizado** (AR-7): um backup antigo restaurado traz de volta nomes e telefones já apagados | S9 define retenção do backup curta. Não é resolvido nesta fatia |
| R-3 | **Rotina falha em silêncio** (banco indisponível, exceção) e reservas ficam abertas ou dados passam de 30 dias | A defesa na consulta cobre a expiração. A anonimização tenta de novo a cada partida e a cada dia. Há log de erro. Alerta é da S9 |
| R-4 | **Feirante perde ação offline** por chegar depois do fechamento (Q-4) | Mensagem clara na fila; medir no piloto |
| R-5 | **Reserva criada de madrugada para a mesma feira** com `fechamento_em` no mesmo dia: rotina e criação concorrentes | `fechamento_em` é gravado na criação e só lido pela rotina. Sem recálculo, sem corrida |
| R-6 | **Hash reversível** depois da anonimização (seção 7) | Q-1 |

---

## 12. O que este plano não faz
- Não escreve código de produção, migration nem teste.
- Não altera `docs/s4-reserva.md`, `docs/architecture.md` nem `docs/prd.md` agora. As notas sobre a numeração das migrations e a trava de piloto entram no passo 8.
- Não faz `git commit`. Para no plano, à espera da revisão das perguntas Q-1 a Q-6.

---

## 13. Decisões fechadas (aprovadas em 11/12)

| # | Decisão | Como ficou no código |
|---|---|---|
| Q-1 | Anonimizar também o `hash_requisicao`, para o resumo não permitir reconstruir o telefone por força bruta | A anonimização grava 64 zeros no lugar do resumo. Reenviar a mesma chave depois disso dá 409 `IDEMPOTENCY_KEY_REUSADA` (`AnonimizacaoReservaIT`) |
| Q-2 | Os 30 dias contam de `criado_em` | `criado_em < agora − 30 dias`; exatamente 30 dias não muda |
| Q-3 | Depois de `fechamento_em`, marcar retirada dá 409 sem depender da rotina | `conclusao` sobre `CONFIRMADA` vencida e qualquer ação sobre `ENCERRADA` respondem 409 `RESERVA_ENCERRADA` ("Esta reserva foi encerrada ao fim da feira."). Pendente vencida segue 409 `RESERVA_EXPIRADA` |
| Q-4 | Ação offline feita antes do fechamento e entregue depois falha com "Esta reserva expirou", pelo relógio do servidor | Sem mudança de contrato: a fila da S3 já trata o 409 como falha imediata e mostra o motivo (spec novo) |
| Q-5 | Podar nome e telefone do armazenamento local | `core/offline/retencao.ts`: ao abrir a lista ou o detalhe sem rede, reservas criadas há mais de 30 dias perdem nome, telefone, observação e mensagem pronta, e a lista guardada é regravada. Com rede, a lista nova do servidor (já anonimizada) substitui a guardada. Reservas **expiradas** dentro dos 30 dias mantêm os dados, porque a retenção é de 30 dias (RN-RES-10) |
| Q-6 | Sem E2E novo | Cobertura por integração e specs (seção 9). O E2E da S4 segue como regressão |

## 14. Diferenças entre o plano e o que foi construído

- A configuração ganhou `feira.rotinas.habilitadas` (padrão ligado; `FEIRA_ROTINAS_HABILITADAS`) e `feira.rotinas.lote-anonimizacao` (padrão 500; `FEIRA_ROTINAS_LOTE_ANONIMIZACAO`). Nos testes as rotinas ficam desligadas e o lote é 2.
- Código novo, todo em `reserva` e `shared.config`: `CicloDeVidaDaReserva` (as duas operações), `RotinasDeReserva` (agendamento e partida) e `AgendamentoConfig` (`@EnableScheduling`).
- A seleção do lote usa `FOR UPDATE SKIP LOCKED`: uma reserva em uso naquele instante pelo feirante fica para a próxima execução.
- Sem migration, como previsto (P-1): continua a `V3`.
- `RESERVA_ENCERRADA` é um código novo (409). Anotado na seção 5; entra na lista de códigos da Arquitetura 6.1 junto da nota sobre a numeração das migrations.

