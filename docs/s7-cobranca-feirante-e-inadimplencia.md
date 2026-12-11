# Plano Detalhado da Fatia S7 — O feirante vê e informa o pagamento, e a inadimplência passa a valer

| Campo | Valor |
|---|---|
| Versão | 1.1 (**plano aprovado; construída, aguardando validação final**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seções 2.5, 3.3 S7, 3.4, 4.2 Q-3, US-17 a US-19), `docs/prd.md` v1.2 (D2, D3, RN-STA-01 a 05, RN-MEN-05 a 09, US-15 a US-19, US-23, US-31, RNF-USA-02, RNF-RES-01 a 06, RNF-PWA-04), `docs/architecture.md` (1.6, 3.2, 3.3, 3.5, 5.1, 5.3, 5.4, 6.3, 6.5, AR-5, AR-9, AR-10), `docs/s6-cobranca-diretoria.md` (seções 1.4, 1.5, 14 e 15), `docs/s4-reserva.md` e `docs/s5-expiracao-anonimizacao.md` (rotinas, fila, relógio de teste), `docs/ux-tokens.md`, `docs/roadmap-fases.md` |
| Código lido | Estado do commit `d59f3ac` (S6): `Associado.mudarStatus`, `DiretorioDosAssociados`, `ResumoFinanceiroDoAssociado`, `LancamentoService`, `RotinasDeReserva`, `FilaDeEnvio`, `FeiranteLayout`, `V4__cobranca.sql` |
| Decisões aplicadas | D-1 (numeração das migrations por ordem de chegada; **a S7 não cria migration**, a próxima continua sendo a 5, dos comunicados), D-3 (tokens de UX), Q-3 do PO (reativação de `suspenso` com vencido) |
| Estado | **Aprovado em 2026-12-11** (15 passos, 39 critérios, 15 premissas e Q-1 a Q-11 conforme recomendado). **Implementado e não commitado**: a Diretoria valida antes do `git commit`. Veja a seção 14 (registro da implementação) |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem, a confirmar no review · **Q-n** = decisão de produto ou de escopo que precisa de você antes do código, com a minha recomendação |

> **Onde está a S6.** O commit da S6 (`d59f3ac`) está na branch `claude/new-session-18ea57` e **ainda não está na `main`** (os da S4 e S5 também não). Este plano foi escrito sobre esse commit: a branch desta sessão foi avançada até ele (avanço simples, sem merge). O roadmap foi atualizado para "S6 concluída e commitada".

> **Nome do arquivo.** O roadmap não fixa o nome do plano da S7. Usei o nome pedido, `s7-cobranca-feirante-e-inadimplencia.md`, no padrão `s<N>-<jornada>.md`.

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante abre **"Mensalidades"** e vê o que está em aberto, vencido, pago e cancelado, cada um com valor, vencimento e selo em texto e ícone. Toca em **"Copiar chave Pix"** e a chave vai para a área de transferência ("Chave copiada"), ou aparece em texto para selecionar quando o aparelho não deixa copiar. Paga pelo banco e toca em **"Informar pagamento / Enviar no WhatsApp"**: o WhatsApp da associação abre com a mensagem pronta e o lançamento ganha a marca **"pagamento informado"**; sem rede, o aviso entra na fila e mostra "Pendente de envio". O lançamento **continua em aberto** até a Diretoria dar baixa. A Diretoria filtra "pagamento informado", confere e dá a baixa.

Do outro lado, **todo dia às 00:10** (e ao iniciar o sistema) o sistema olha os lançamentos: quem tem lançamento em aberto com vencimento passado vira `inadimplente`; enquanto estiver dentro da **tolerância** a banca segue na vitrine e o feirante vê um alerta com os dias restantes; **esgotada a tolerância** a banca some da vitrine (o link direto responde "não encontrada") e **novas reservas são recusadas**, e o feirante vê que a banca está oculta até regularizar. Quando a Diretoria dá a baixa do último vencido, o associado volta a `ativo` e a banca reaparece **na hora**. A Diretoria é a única que suspende e reativa; o sistema nunca suspende.

### 1.2 Histórias

| História | Na S7 |
|---|---|
| US-17 Feirante consulta sua situação | Completa: lista de lançamentos, status, alerta com dias restantes e alerta de banca oculta |
| US-18 Copiar chave Pix | Completa, com os três cenários do PRD (copia, mostra para selecionar, chave não configurada). Ver Q-1 |
| US-19 Informar pagamento / enviar no WhatsApp | Completa, **inclusive pela fila** (E08). Ver Q-2, Q-6 e Q-9 |
| US-15 (critério adiado na S6) | **Fecha:** a baixa do último lançamento vencido devolve `ativo` automaticamente |
| US-16 (critério adiado na S6) | **Fecha:** filtro "pagamento informado" na lista de associados e na lista de lançamentos da Diretoria |
| US-23 e US-31 (critérios adiados) | **Fecham:** com a tolerância esgotada a banca some da vitrine e a nova reserva é recusada; reservas já confirmadas continuam valendo (RN-STA-04) |
| US-11 (efeito adiado) | **Fecha:** alterar a tolerância passa a recalcular a visibilidade (Arquitetura 6.5) |

### 1.3 Pronto quando (plano do PO, com o recorte detalhado na seção 9)
1. Dentro da tolerância, o feirante vê o alerta com os dias restantes, e a banca continua visível e reservável.
2. Com a tolerância esgotada, a banca some da vitrine, o link direto responde "não encontrada" e a nova reserva é recusada; reservas já confirmadas continuam valendo.
3. A baixa do último lançamento vencido devolve `ativo` e a banca volta.
4. "Copiar chave Pix" confirma com "Chave copiada"; sem permissão do aparelho, mostra a chave para selecionar.
5. "Informar pagamento" abre o WhatsApp da associação com a mensagem pronta e marca o lançamento; com a rede desligada, o aviso é enfileirado; o lançamento só vira `pago` pela baixa da Diretoria.

### 1.4 Fora da S7 (não construir agora)
- **Comunicados** (S8) e **cache offline geral, instalação PWA, deploy e backup** (S9). O cache de leitura da tela de mensalidades segue o padrão das fatias anteriores (cada fatia guarda o que é seu) e está em Q-6; o service worker e o restante de US-37 continuam da S9.
- Upload de comprovante, Pix dinâmico, QR Code, conciliação, gateway, cobrança automática (RN-MEN-08, D2, Fase 2).
- **Régua de cobrança**, lembrete, e-mail, SMS, push ou aviso automático de vencimento (Fase 2, notificação automática).
- Juros, multa, desconto, parcelamento, relatórios financeiros (PRD seção 5).
- "Desfazer competência" em lote, expurgo de lançamentos (S6 Q-6 e Q-10).
- Qualquer tela nova da Diretoria além dos **filtros e indicadores** da seção 7.3. Nenhum painel de inadimplência.
- Mudar a regra de reserva (S4/S5). A S7 só **alimenta** o que a reserva já lê (`visivel_vitrine`).

### 1.5 Fronteira S6 × S7 (o que muda no que já existe)

| Assunto | Como está (S6) | Como fica (S7) |
|---|---|---|
| `associado.status` e `visivel_vitrine` | Intocados por cobrança. `Associado.mudarStatus` só liga a visibilidade para `ativo` | A rotina e o recálculo imediato escrevem os dois. `visivel_vitrine` passa a depender da tolerância (seção 6.2) |
| `inadimplente_desde` | Coluna existe desde a V1, **ninguém escreve** | Escrita só pela reavaliação (seção 6) |
| Tolerância | Guardada e validada, sem efeito | Aplicada. A dica da tela T-A8 deixa de dizer "ainda não tem efeito" |
| `pagamento_informado_em` | Existe na V4, sem uso | Escrita pelo feirante, lida pela Diretoria |
| Teste `cobrancaNaoMudaStatusNemVisibilidade` (critério 27 da S6, em `SituacaoDiretoriaIT`) | Prova que cobrança **não** muda status | **Deixa de valer e é reescrito** (passo 12): vira a prova do efeito contrário |
| `ResumoFinanceiroDoAssociado.Resumo` | `{emAberto, vencido}` | Ganha `pagamentoInformado` (campo novo, compatível) |
| `PATCH /admin/associados/{id}/status` | Reativar `suspenso` devolve `ativo` | Reativar reavalia na hora e pode devolver `inadimplente` (Q-4) |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Linha de base.** Registrar no PR a contagem de testes (backend, frontend, E2E; esperado 273 e 234 pelo plano da S6, **medir de novo**) e o JS inicial (`npm run check:bundle`; esperado 84,0 KB gzip) | Números anotados, de onde o resto compara |
| 2 | **Confirmar que não há migration.** Conferir contra o `V1` e o `V4` que cada coluna que a S7 precisa já existe (seção 3) | `MigracaoIT` passa **sem alteração**; nenhum arquivo novo em `db/migration` |
| 3 | **Regra pura de situação** (módulo `cobranca.domain`): dado o vencido mais antigo, a tolerância e "hoje", devolve status, `inadimplente_desde`, visibilidade e dias restantes. Sem banco | `SituacaoDeInadimplenciaTest` (unitário, sem Spring), incluindo a virada do dia em Brasília e tolerância 0 |
| 4 | **Interfaces de associação** (`associacao.api`): `SituacaoDoAssociado` (aplica o resultado) e `ReavaliadorDeInadimplencia` (a cobrança implementa; a associação chama). `Associado` ganha o método que grava status, desde e visibilidade juntos. `mudarStatus` deixa de calcular a visibilidade sozinho. **Conflito de versão** vira 409 com mensagem em português | `ArquiteturaTest` verde com as regras novas (seção 4); testes da S2 (`StatusAssociadoIT`) seguem verdes |
| 5 | **Reavaliação de um associado** e **de todos**, com linha do associado bloqueada, histórico `SISTEMA` e idempotência | `ReavaliacaoDeInadimplenciaIT` (seção 9) |
| 6 | **Gatilhos imediatos:** baixa, estorno, cancelamento, taxa avulsa, geração, mudança de status pela Diretoria e mudança da tolerância chamam a reavaliação **na mesma transação** | `GatilhosDeReavaliacaoIT` |
| 7 | **Rotina agendada:** 00:10 em `America/Sao_Paulo`, mais uma execução ao iniciar, ligada por `feira.rotinas.habilitadas` | `RotinaDeInadimplenciaIT` e `AgendamentoInadimplenciaTest` |
| 8 | **Efeito na vitrine e na reserva** (leitura do que já existe): banca de `inadimplente` esgotado some, link direto dá 404, reserva nova recusada, reserva confirmada segue valendo | `InadimplenciaVitrineIT` (estende o que `VisibilidadeVitrineIT` já cobre) |
| 9 | **API do feirante:** `/feirante/situacao`, `/feirante/lancamentos`, `/feirante/pagamento` e `POST .../pagamento-informado` | `SituacaoFeiranteIT`, `PagamentoInformadoIT`, `MensagemDePagamentoTest` |
| 10 | **Filtro "pagamento informado" da Diretoria** (lançamentos e associados) e campos novos de situação na lista e na ficha | `PagamentoInformadoDiretoriaIT` |
| 11 | **Frontend do feirante:** tela T-F9 Mensalidades, faixa de alerta, "Copiar chave Pix", "Informar pagamento" com fila e selo, cache de leitura (Q-6) | Specs de cada peça; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` seguem verdes |
| 12 | **Frontend da Diretoria:** filtro e selo "pagamento informado", colunas de situação, dica da tolerância corrigida, aviso na prévia e no estorno; **reescrever** o teste do critério 27 da S6 | Specs de `cobrancas`, `lista-associados`, `detalhe-associado`, `configuracao-cobranca` |
| 13 | **E2E** do feirante e da Diretoria (seção 9) | Verde contra a stack real, em modo serial |
| 14 | **Documentação:** fechar este plano (estado e diferenças), notas na Arquitetura (3.3, 3.5, 6.3, 6.5), README e roadmap | Revisão por leitura; links e números conferem com o código |
| 15 | **Suítes completas** (backend com `-Duser.timezone=UTC` no JDK 25, frontend, build com limite de bundle, E2E) | Tudo verde, JS inicial dentro do orçamento (seção 8) |

---

## 3. Banco de dados: migration [Premissa P-1]

### 3.1 Conclusão: **nenhuma migration é necessária**
Como a S5, a S7 usa o que a V1 e a V4 já criaram. A conferência, coluna por coluna:

| O que a S7 precisa | Onde já está | Precisa mudar? |
|---|---|---|
| Marca de pagamento informado | `lancamento.pagamento_informado_em timestamptz` (V4, criada de propósito na S6) | Não. O `CHECK` da baixa (`ck_lancamento_baixa`) não a menciona, então escrevê-la não conflita |
| Data do vencido mais antigo | `associado.inadimplente_desde date` (V1) | Não. Nunca foi escrita; a S7 passa a escrevê-la |
| Visibilidade materializada | `associado.visivel_vitrine boolean` (V1) | Não |
| Status `inadimplente` | `associado.status`, `CHECK` da V1 já aceita os três valores | Não |
| Histórico da mudança automática de status | `associado_status_hist` (V1): `origem` aceita `SISTEMA`, `usuario_id` e `motivo` são nulos permitidos | Não. Cobre "quem, quando, de quê para quê" da rotina (RN-ASS-05, RNF-SEG-07) |
| Consulta da rotina | índice `(estado, vencimento)` em `lancamento` (V4, criado "para a S7") | Não |
| Filtro "pagamento informado" | Cobre-se com `estado = 'EM_ABERTO' AND pagamento_informado_em IS NOT NULL` | Não. Centenas de linhas no máximo; um índice parcial seria bloat (AGENTS.md) |
| Tolerância | `configuracao_associacao.tolerancia_dias` (V4) | Não |

**Numeração preservada:** a próxima migration continua sendo a **5**, dos comunicados (S8, `po-execution-plan.md` 3.4). Se o passo 2 encontrar algo que falte, o plano **para e pergunta** antes de criar `V5` (isso empurraria a numeração da S8).

### 3.2 Escritas novas
- `associado`: `status`, `inadimplente_desde`, `visivel_vitrine`, `atualizado_em` e **`versao`** (a atualização feita pela rotina precisa incrementar a versão, senão uma edição da Diretoria aberta antes da rotina grava por cima do resultado; ver R-3).
- `lancamento`: só `pagamento_informado_em` e `atualizado_em`.
- `associado_status_hist`: uma linha por mudança de **status** feita pelo sistema (`origem = SISTEMA`, `usuario_id` nulo, `motivo` curto fixo).

---

## 4. Módulos do backend [Premissa P-2]

Regra de partida (AR-10, S6 seção 4): `cobranca` depende só de `associacao.api` e `shared`; **a `associacao` não conhece a `cobranca`**. A rotina precisa dos dois lados (lançamentos de um, status do outro), então são **duas interfaces em `associacao.api`, uma em cada sentido**, no mesmo estilo de `ResumoFinanceiroDoAssociado`:

| Interface (em `associacao.api`) | Quem implementa | Para quê |
|---|---|---|
| `SituacaoDoAssociado` | `associacao.service` | A cobrança chama: lista os ids de associados **não suspensos**, **bloqueia** a linha de um associado e **aplica** `{inadimplenteDesde ou nulo, hoje}`. Quem decide status, `inadimplente_desde`, visibilidade e histórico é a associação, porque a coluna é dela |
| `ReavaliadorDeInadimplencia` | `cobranca.service` | A associação chama depois de mudar o status pela Diretoria (`reavaliar(associadoId)`) e depois de mudar a tolerância (`reavaliarTodos()`). A cobrança consulta os lançamentos e chama de volta `SituacaoDoAssociado` |

- Não há ciclo de **pacotes** (a associação só importa `associacao.api`; a cobrança só importa `associacao.api`) nem de **beans** (a implementação de `SituacaoDoAssociado` não depende de `AssociadoService`).
- `cobranca` ganha: a regra pura (`cobranca.domain`), a reavaliação, a rotina, e os controladores do feirante. O associado do feirante vem do claim `associadoId` do token, no mesmo padrão de `AssociadoDoToken` dos módulos `feirante` e `reserva` (esta é a terceira cópia de uma classe de 10 linhas; **só extraio para `auth.api` se você preferir**, é decisão de limpeza, não de produto).
- `associacao.api` ganha ainda `BoxesDoAssociado` (ou método equivalente em `DadosDoAssociado`): os números de box de **um** associado, para a mensagem de WhatsApp. Hoje só existe a lista de todos (`BoxesParaCobranca.todos()`).
- `reserva`, `feirante` e `vitrine` **não mudam**: continuam lendo `visivel_vitrine` por `DiretorioPublico`.
- **Alternativa [Premissa]:** eventos de domínio do Spring (`@EventListener`, sem biblioteca) em vez da interface de volta. Descartei porque a interface é explícita, testável com `ArchUnit` e já é o padrão da S6.

Regras novas em `ArquiteturaTest`: a `associacao` continua sem depender de `cobranca`; `cobranca` só usa `..associacao.api..`, `..auth.api..` e `shared`; ninguém fora de `cobranca` depende dela. Sem biblioteca nova.

---

## 5. Contratos de API (prefixo `/api/v1`)

Erros em `application/problem+json`, como em todo o sistema. Feirante sem token: 401. Perfil errado: 403. **Associado de outro feirante ou id inexistente: sempre 404**, para não revelar que o lançamento existe.

### 5.1 Feirante (perfil `FEIRANTE`; **funcionam em qualquer status**, inclusive `suspenso`, RN-STA)

| Método | Endpoint | Resposta | Erros |
|---|---|---|---|
| GET | `/feirante/situacao` | `{status, inadimplenteDesde, diasToleranciaRestantes, visivelNaVitrine, totalEmAberto, totalVencido}` | 401 |
| GET | `/feirante/lancamentos` | Lista do **próprio** associado. Item: `{id, tipo, competencia, descricao, valor, vencimento, estado, vencido, pagoEm, forma, pagamentoInformadoEm, mensagemSugerida}` | 401 |
| GET | `/feirante/pagamento` | `{chavePix, whatsappAssociacao}` (nulos quando a Diretoria ainda não preencheu) | 401 |
| POST | `/feirante/lancamentos/{id}/pagamento-informado` | 200 `{informadoEm, whatsappAssociacao, mensagemSugerida}`. **Não dá baixa. Idempotente** | 404 · 409 `LANCAMENTO_JA_PAGO` · 409 `LANCAMENTO_ESTADO_INCOMPATIVEL` (cancelado) |

Detalhes:
- **`diasToleranciaRestantes`**: `null` quando o status não é `inadimplente`; senão `max(0, inadimplenteDesde + toleranciaDias − hoje)` (seção 6.2). O alerta se apoia em `visivelNaVitrine` e nesse número; o **estado** vem do que está gravado, não é recalculado na leitura (a GET não tem efeito colateral).
- **`/feirante/lancamentos`** [Premissa P-6]: todos os lançamentos `EM_ABERTO` (inclui vencidos) e os `PAGO` e `CANCELADO` dos **últimos 12 meses**, no máximo 100, em aberto primeiro (vencimento crescente) e depois os demais (vencimento decrescente). Sem paginação: é uma lista pequena, cabe inteira no cache do aparelho (Q-6). **Não** traz `observacao` da baixa, autor da baixa, nem dado de outro associado.
- **`mensagemSugerida`** [Premissa P-7]: o servidor a monta **só para lançamentos `EM_ABERTO`**, com nome, box(es), descrição, vencimento e valor, e a lista a entrega pronta. Assim "Informar pagamento" funciona **sem rede**, a partir do cache, sem duplicar o texto no aplicativo. A resposta do POST repete a mensagem, como diz a Arquitetura 6.5. Exemplo: `Olá! Sou Maria Silva (box 12). Estou informando o pagamento de "Mensalidade 12/2026", vencimento 10/12/2026, no valor de R$ 120,00. Aguardo a conferência.`
- **`pagamento-informado`** [Premissa P-8]: grava `pagamento_informado_em = COALESCE(pagamento_informado_em, agora)`, então repetir devolve 200 com **a data do primeiro informe** (RNF-RES-04). Lançamento `PAGO` dá 409 `LANCAMENTO_JA_PAGO` ("Esta cobrança já foi paga. Não precisa informar."), `CANCELADO` dá 409 `LANCAMENTO_ESTADO_INCOMPATIVEL`. Em ambos, nada muda. O motivo aparece em português na fila (4xx não é retentável, Arquitetura 5.3).
- A chave Pix **só sai** para feirante autenticado (R-6 da S6). Não vai para log nem auditoria. Quanto ao cache do navegador, **não confirmei no código** que as respostas autenticadas saem com `no-store` (só as públicas têm cabeçalho próprio, em `CabecalhosPublicosConfig`); o passo 9 inclui um teste que confere `Cache-Control: no-store` em `/feirante/pagamento` e, se faltar, o acrescenta.
- Quem está `suspenso` vê tudo, mas a tela **não** mostra "Informar pagamento" como se resolvesse a suspensão: o texto diz que a reativação é da Diretoria (seção 7.1).

### 5.2 Diretoria (acréscimos compatíveis: só campos e filtros novos)

| Endpoint | O que muda |
|---|---|
| `GET /admin/lancamentos` | Novo filtro **`pagamentoInformado=true`**: `EM_ABERTO` com a marca. Cada item ganha `pagamentoInformadoEm`. Com o filtro ligado, ordena pelo **informe mais antigo primeiro** [Premissa P-9] |
| `GET /admin/associados` | Novo filtro **`pagamentoInformado=true`** (associado com pelo menos um lançamento em aberto marcado). Cada item ganha `pagamentoInformado`, `inadimplenteDesde` e `visivelNaVitrine` |
| `GET /admin/associados/{id}` | Os mesmos três campos |
| `PATCH /admin/associados/{id}/status` | A resposta mantém `statusNovo` (o pedido) e ganha **`statusAtual`** e **`visivelNaVitrine`**, porque reativar pode devolver `inadimplente` (Q-4) |
| `PUT /admin/configuracao` | Se `toleranciaDias` mudou, a visibilidade é recalculada **na mesma transação** (Arquitetura 6.5). A resposta e a auditoria não mudam |
| `GET /admin/mensalidades/previa` | Ganha `vencimentoJaPassou` (booleano). A tela usa para avisar que gerar essa competência cria lançamentos vencidos (Q-7) |

### 5.3 Público
**Nenhum endpoint muda.** `/public/bancas`, `/public/bancas/{id}`, `/public/produtos` e `POST /public/bancas/{id}/reservas` já filtram por `visivel_vitrine` (`DiretorioPublico`), e é essa coluna que a S7 passa a manter. Banca oculta responde **404 `BANCA_NAO_ENCONTRADA`** na reserva, como já faz para `suspenso` desde a S4 (a Arquitetura 6.9 lista `RESERVA_BLOQUEADA` 422; o código real é o 404, e a nota na Arquitetura entra no passo 14).

**Latência de ocultação (RNF-PWA-03):** a leitura pública tem `Cache-Control: public, max-age=60` e o service worker pode servir dado de até 5 minutos. A banca some **no servidor na hora**, mas um visitante com a lista em cache pode vê-la por até esse prazo. A **reserva** não sofre isso (o `POST` não é cacheado e confere a visibilidade a cada pedido).

### 5.4 Códigos de erro novos
Nenhum. `LANCAMENTO_JA_PAGO` e `LANCAMENTO_ESTADO_INCOMPATIVEL` já existem desde a S6.

---

## 6. Regras de inadimplência

### 6.1 Quem é inadimplente (RN-STA-02) [Premissa P-3]
- **Vencido** = lançamento `EM_ABERTO` com `vencimento < hoje`, `hoje` na data de `America/Sao_Paulo` (AR-5), do `Clock` injetável. Começa no **dia seguinte** ao vencimento (igual à S6, seção 6.3). Vale para mensalidade **e** taxa avulsa (RN-STA-02: "mensalidade ou taxa").
- **Vencido mais antigo** do associado = o menor `vencimento` entre os vencidos. É o `inadimplente_desde` (RN-STA-01).
- **Transições** (a regra pura, seção 2 passo 3):

| Status atual | Tem vencido? | Resultado |
|---|---|---|
| `ativo` | sim | `inadimplente`, `inadimplente_desde` = vencido mais antigo, histórico `SISTEMA` |
| `ativo` | não | nada |
| `inadimplente` | sim | continua; atualiza `inadimplente_desde` se o vencido mais antigo mudou |
| `inadimplente` | não | `ativo`, `inadimplente_desde` nulo, histórico `SISTEMA` |
| `suspenso` | qualquer | **nada muda** (RN-STA-03: o sistema nunca suspende nem reativa) |

### 6.2 Tolerância e visibilidade (RN-STA-01, PM-1, D3) [Premissa P-4, ver Q-5]
`visivel_vitrine` fica assim, e é o que a vitrine e a reserva leem:

| Status | `visivel_vitrine` |
|---|---|
| `ativo` | `true` |
| `suspenso` | `false` |
| `inadimplente` | `true` enquanto **`hoje <= inadimplente_desde + tolerancia_dias`**; `false` depois |

A conta é **inclusiva**: o último dia visível é o vencimento mais a tolerância. Exemplo com vencimento em 10/12 e tolerância de 15 dias:

| Dia | Status | `diasToleranciaRestantes` | Banca |
|---|---|---|---|
| 10/12 (vencimento) | `ativo` | n/a | visível |
| 11/12 (1º dia vencido) | `inadimplente` | 14 | visível |
| 25/12 | `inadimplente` | **0** ("hoje é o último dia") | visível |
| 26/12 | `inadimplente` | 0, esgotada | **oculta**; reserva nova recusada |

Com **tolerância 0**: a banca some no 1º dia vencido (S6 Q-7). Se a Diretoria **aumenta** a tolerância, quem estava oculto pode voltar na hora; se **diminui**, quem estava visível pode sair na hora (é o `reavaliarTodos`).

### 6.3 Quando a reavaliação roda [Premissa P-5]
A reavaliação **recalcula a partir dos dados**, nunca "incrementa" (Arquitetura 3.3). Por isso o mesmo código serve a todos os gatilhos:

| Gatilho | Reavalia | Observação |
|---|---|---|
| Rotina diária 00:10 | todos os não suspensos | porque a tolerância expira com o tempo, sem evento algum |
| Partida do sistema | todos os não suspensos | recupera o que ficou pendente com o sistema parado |
| Baixa | o associado do lançamento | US-15: volta a `ativo` na hora (Q-3) |
| Estorno | o associado | pode voltar a `inadimplente` e **ocultar a banca** na hora (Q-3) |
| **Cancelamento** | o associado | **Lacuna da Arquitetura 3.3**, que não o lista: cancelar um vencido tira a inadimplência, e sem isso o associado esperaria até as 00:10. Entra por ser a mesma regra (Q-3) |
| Taxa avulsa | o associado | avulsa com vencimento passado já nasce vencida (S6 Q-11) |
| Geração de mensalidades | os associados abrangidos | competência passada gera vencidos (Q-7) |
| Mudança de status pela Diretoria | o associado | reativar `suspenso` com vencido recalcula na hora (Q-4) |
| Mudança da tolerância | todos os não suspensos | Arquitetura 6.5 |

**Pagamento informado não reavalia nada** (Q-2).

### 6.4 Rotina agendada [Premissa P-10]
- **Quando:** `@Scheduled(cron = "0 10 0 * * *", zone = "${feira.fuso}")` (00:10 de Brasília) mais **uma execução ao iniciar** (`ApplicationReadyEvent`), no mesmo molde de `RotinasDeReserva` (S5). Ligada e desligada pela mesma chave `feira.rotinas.habilitadas`; os testes a desligam e chamam o serviço direto com o relógio de teste.
- **Como:** uma consulta agrupada devolve `associado_id → menor vencimento` dos vencidos; para cada associado não suspenso, **uma transação própria** bloqueia a linha do associado (`FOR UPDATE`), **relê** o vencido mais antigo e aplica o resultado. Volume: algumas centenas de associados, sem lote.
- **Idempotente:** só grava (e só cria histórico) quando o resultado calculado **difere** do gravado. Rodar duas vezes seguidas não gera nenhuma linha nova de histórico.
- **Isolamento de falha:** uma falha em um associado é registrada e **não interrompe os demais**; a próxima execução recalcula tudo. Uma falha geral é registrada e nunca derruba a aplicação. A rotina escreve no log o resumo (verificados, mudaram para `inadimplente`, voltaram a `ativo`, ocultados, reexibidos).
- **Concorrência com a baixa:** a baixa já bloqueia a linha do lançamento e chama a reavaliação **na mesma transação**; a reavaliação bloqueia o associado e relê os lançamentos. A rotina bloqueia o associado primeiro e **não** bloqueia lançamentos, então não há ordem invertida de bloqueios (sem impasse). Uma baixa que termina no meio da rotina é vista pela releitura.
- **Concorrência com a Diretoria (`@Version`):** a atualização incrementa `versao`. Uma edição ou mudança de status da Diretoria que perde a corrida recebe o conflito de versão. **Hoje o código não trata `OptimisticLockException`** (verifiquei: não há tratador), então o passo 4 inclui mapeá-la para um 409 com "Os dados mudaram. Recarregue e tente de novo." (achado novo, mecânica, sem decisão de produto).
- **Sem ShedLock nem Quartz** (uma instância, AR-9).

### 6.5 Suspensão manual × inadimplência automática (RN-STA-03, PO Q-3) [ver Q-4]
- O sistema **nunca** suspende, nunca reativa e **não toca** `suspenso`.
- Ao **suspender** um `inadimplente`, `inadimplente_desde` é zerado (é dado derivado e só existe para `inadimplente`) e a banca fica oculta.
- Ao **reativar** (`suspenso` → `ativo`), a reavaliação roda **na mesma transação**: se ainda há vencido, o associado vira `inadimplente` e a visibilidade segue a tolerância (que pode já estar esgotada). Ficam **duas linhas** de histórico, a da Diretoria (`SUSPENSO` → `ATIVO`) e a do sistema (`ATIVO` → `INADIMPLENTE`, motivo "Lançamento vencido em aberto"), e a tela da Diretoria diz o resultado final.
- Associado `suspenso` continua recebendo taxa avulsa (S6) e continua acumulando vencidos; nenhuma rotina o altera.

### 6.6 Efeito na reserva (RN-STA-04, US-31)
- Reserva **nova** em banca oculta: 404 `BANCA_NAO_ENCONTRADA` (comportamento existente).
- Reserva **já confirmada** continua valendo e pode ser concluída; reserva **pendente** já criada **continua respondível** pelo feirante (o código da S4 não confere visibilidade ao responder). Isso é o comportamento atual e o plano **não o altera**; fica provado por teste e pedido de confirmação em Q-10.

---

## 7. Interface

Tokens e componentes base da S1 valem: toque ≥ 48 px, texto ≥ 16 px, contraste ≥ 7:1, estado sempre em texto e ícone, nunca só cor, ação principal na metade inferior (RNF-USA-02). **Nenhum componente de biblioteca.**

### 7.1 Feirante

| Rota | Tela |
|---|---|
| `/mensalidades` | **T-F9 Mensalidades** (rota sob demanda dentro do layout do feirante) |

Como o item entra na navegação está em **Q-11** (a barra inferior já tem quatro itens e, a 16 px, cinco não cabem em 360 px).

| Peça | Conteúdo |
|---|---|
| **Faixa de alerta de cobrança** (no layout do feirante, `FaixaAviso`) | **Dentro da tolerância:** "Você tem mensalidade vencida. Sua banca continua na vitrine por mais N dias." (no último dia: "Hoje é o último dia."). **Esgotada:** "Sua banca está oculta e não recebe reservas até você regularizar." **Suspenso:** "Sua conta está suspensa. Fale com a Diretoria." Em dia: nenhuma faixa. Com link "Ver mensalidades" |
| **T-F9 Mensalidades** | Topo: resumo (em aberto, vencido) e o selo de status (`ATIVO`, `INADIMPLENTE`, `SUSPENSO`, `ux-tokens` 7.1). Bloco Pix: **"Copiar chave Pix"** (botão de 56 px, fixo acima da barra inferior) e a chave em texto selecionável. Lista em cartões: descrição, vencimento, valor, selo de estado (`EM ABERTO`, `VENCIDO`, `PAGO`, `CANCELADO`, e **`PAGAMENTO INFORMADO`** quando houver) e o botão **"Informar pagamento / Enviar no WhatsApp"** nos em aberto. Estados vazios: "Nenhuma mensalidade ainda." e, sem chave, "A Diretoria ainda não cadastrou a chave Pix. Fale com ela." |
| **Copiar** | Toque copia pela área de transferência do navegador e mostra "Chave copiada" (região `status`). Se o aparelho **não permite** copiar (sem contexto seguro, sem permissão ou erro), a chave aparece **em texto selecionável** com a instrução "Toque e segure para copiar". Nunca diz "Chave copiada" sem ter copiado |
| **Informar** | O toque **primeiro** abre o WhatsApp (`wa.me`) com a `mensagemSugerida` (o navegador só aceita abrir janela dentro do gesto do usuário), **depois** registra: com rede, chama o `POST`; sem rede ou com falha de rede, entra na fila com **"Pendente de envio"**. Nunca mostra "Enviado" antes de o servidor confirmar. Após a confirmação o cartão mostra "Informado em dd/mm" e **continua em aberto**. Texto fixo no cartão: "A Diretoria vai conferir. Seu prazo continua contando até ela dar a baixa." (Q-2) |
| **Sem WhatsApp configurado** | O botão continua marcando o lançamento (a Diretoria o vê no filtro) e mostra "A associação ainda não cadastrou o WhatsApp. Avisamos a Diretoria pelo sistema." [Premissa P-11] |
| **Suspenso** | Os cartões aparecem, mas o botão "Informar pagamento" continua válido (pagar é o caminho) e a faixa deixa claro que **só a Diretoria reativa** |

### 7.2 Fila offline (E08, Arquitetura 5.3) [Premissa P-12]
"Informar pagamento" é a ação de fila que a Arquitetura 5.3 já prevê. Entra no `FilaDeEnvio` como um terceiro `tipo` ao lado de `disponibilidade` e `reserva`, com `lancamentoId`, rota do `POST`, selo próprio por lançamento (`pendente`, `enviado`, `falhou`), FIFO, 5 tentativas em mais de 10 minutos, 401 pausa sem perder e **409 falha na hora com motivo** ("Esta cobrança já foi paga. Não precisa informar."). Repetir é seguro porque o servidor é idempotente. A faixa de conexão e o contador "Enviando N ações" já existem.

### 7.3 Diretoria (só filtros e indicadores, sem tela nova)

| Tela | Mudança |
|---|---|
| **T-A9 Cobranças** | Filtro **"Pagamento informado"**; selo `PAGAMENTO INFORMADO` com a data no cartão; nesse filtro o botão "Dar baixa" fica em destaque. O diálogo de **estorno** avisa: "Estornar pode marcar o associado como inadimplente e ocultar a banca." O diálogo de **prévia** de geração avisa quando `vencimentoJaPassou`: "Esta competência já venceu. Os lançamentos nascem vencidos e podem tornar associados inadimplentes agora." |
| **T-A2 Lista de associados** | Filtro **"Pagamento informado"** e marca no cartão; a lista passa a mostrar, para `inadimplente`, se a banca está **visível** ou **oculta** |
| **T-A4 Ficha** | No bloco "Cobrança": "Inadimplente desde dd/mm", dias de tolerância restantes e "Banca na vitrine: sim/não" |
| **T-A8 Configuração** | A dica da tolerância passa a dizer: "Dias depois do vencimento em que a banca continua aparecendo." (some o "ainda não tem efeito"). Alterar a tolerância mostra "Isso muda agora quem aparece na vitrine." |
| **Status do associado** (T-A4) | Ao reativar, a tela mostra o **status final** devolvido pela API ("Reativado. Como há mensalidade vencida, está INADIMPLENTE.") |

### 7.4 Offline do feirante [Premissa P-13, ver Q-6]
Recomendação: a leitura de `/feirante/situacao`, `/feirante/lancamentos` e `/feirante/pagamento` é gravada no IndexedDB, **com o carimbo "Atualizado em dd/mm hh:mm"**, no mesmo molde de banca, produtos e reservas (S3 e S4), e apagada no logout e na troca de feirante (`limparTudo`). Assim "Copiar chave Pix" e "Informar pagamento" funcionam sem rede, e a faixa de alerta se mostra com o último dado conhecido. O service worker e o restante da US-37 continuam da S9.

---

## 8. Orçamento de bundle e acessibilidade (RNF-PWA-04, ux-tokens seção 9) [Premissa P-14]

### 8.1 Bundle
- **Meta:** JS inicial ≤ 300 KB gzip (`frontend/scripts/check-bundle.mjs` falha o build). Medida da S6: **84,0 KB**.
- **Estimativa:** T-F9, o alerta e o código de cópia entram em **rotas sob demanda** dentro do layout do feirante (já sob demanda). O que pode entrar no JS inicial são as entradas de rota e os métodos e tipos novos do `ApiService` (a S6 somou +0,15 kB fazendo algo equivalente para a Diretoria). O novo `tipo` da fila e o selo de lançamento pertencem a chunks do feirante.
- **Critério:** variação do JS inicial **≤ 2 KB gzip** em relação ao número do passo 1 e **nenhum chunk novo no carregamento inicial**. Se passar, o plano **para e pergunta** antes de seguir. Passo 1 mede antes e passo 15 mede depois, com `npm run check:bundle` e a lista de chunks do `ng build`.
- **Sem dependência nova.** Cópia usa `navigator.clipboard`; WhatsApp usa `wa.me`; datas e dinheiro usam os utilitários próprios que já existem (`dinheiro.ts`, `data.ts`).
- Estilo: componentes novos respeitam `anyComponentStyle` (aviso em 4 kB) e reaproveitam as classes dos tokens.

### 8.2 Acessibilidade (axe)
- Telas novas e alteradas entram em `acessibilidade.spec.ts` (axe-core no jsdom, **sem violações críticas**): T-F9 (com lista, vazia, com Pix, sem Pix, com selo de fila), a faixa de alerta nos três estados, T-A9 com filtro de informado, T-A2/T-A4 com os campos novos.
- Contraste e tamanho de texto seguem em `tokens-ux.spec.ts` (o jsdom não calcula cor renderizada). Os pares novos (selo `PAGAMENTO INFORMADO`, três faixas de alerta) usam só cores já validadas; **qualquer cor nova entra nesse teste**.
- Regras específicas: a faixa e a confirmação "Chave copiada" são regiões `status` (anunciadas sem roubar o foco); a chave em texto selecionável tem rótulo; alvos ≥ 48 px; telas cabem em **360 px sem rolagem horizontal**; estado nunca só por cor (revisão em escala de cinza).
- **Medição na prática (E2E):** largura 360, axe real no navegador na T-F9 e na faixa (o E2E já roda o navegador de verdade), clique do "Copiar" com permissão de área de transferência concedida.

---

## 9. Critérios de aceite e onde são provados

Testes de integração: Testcontainers com PostgreSQL, **`-Duser.timezone=UTC` no JDK 25**, `RelogioDeTeste` (`avancar`, `zerar`), `feira.rotinas.habilitadas=false` por padrão, como nas S4 a S6. Virada do dia em Brasília: com o relógio em UTC, 02:59 UTC ainda é o dia anterior e 03:00 UTC é o dia seguinte.

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | A S7 **não** altera `db/migration`; `MigracaoIT` passa sem mudança e nenhum arquivo `V5` existe | `MigracaoIT` (passo 2) |
| 2 | Regra pura: sem vencido → mantém `ativo`; com vencido → `inadimplente` com `desde` = menor vencimento; `suspenso` nunca muda; volta a `ativo` quando não há vencido | `SituacaoDeInadimplenciaTest` |
| 3 | Visibilidade: `ativo` visível; `inadimplente` visível até `desde + tolerância` **inclusive**; oculto no dia seguinte; tolerância 0 oculta no 1º dia vencido; `suspenso` oculto | `SituacaoDeInadimplenciaTest` |
| 4 | Dias restantes: 14 no 1º dia vencido (tolerância 15), 0 no último dia visível, 0 e oculta depois; `null` se não é `inadimplente` | `SituacaoDeInadimplenciaTest`, `SituacaoFeiranteIT` |
| 5 | Virada de dia em Brasília: vencimento 10/12; às 02:59 UTC de 11/12 (23:59 de 10/12) o associado **não** é marcado; às 03:00 UTC (00:00 de 11/12) é | `SituacaoDeInadimplenciaTest`, `RotinaDeInadimplenciaIT` |
| 6 | A rotina marca `inadimplente` quem tem vencido, grava `inadimplente_desde`, cria **uma** linha de histórico `SISTEMA` com `usuario_id` nulo, e deixa `ativo` sem vencido intocado | `RotinaDeInadimplenciaIT` |
| 7 | **Idempotência:** rodar a rotina duas vezes seguidas não cria histórico novo nem muda nada na segunda; o resultado é o mesmo para qualquer número de execuções | `RotinaDeInadimplenciaIT` |
| 8 | A rotina **nunca altera `suspenso`** (status, visibilidade e `desde`), mesmo com vencido | `RotinaDeInadimplenciaIT` |
| 9 | A rotina esconde a banca quando a tolerância esgota **sem nenhum evento** (só o tempo passou) e **não** cria histórico de status nessa passagem | `RotinaDeInadimplenciaIT` |
| 10 | **Partida:** com o sistema "parado" por vários dias, `aoIniciar()` leva o associado direto ao estado correto de hoje (inclusive oculto); o cron é `0 10 0 * * *` e o fuso é `America/Sao_Paulo` | `RotinaDeInadimplenciaIT`, `AgendamentoInadimplenciaTest` |
| 11 | Falha em um associado não interrompe os demais; a execução seguinte conserta | `RotinaDeInadimplenciaIT` |
| 12 | A rotina incrementa `versao`: uma edição da Diretoria lida antes da rotina e salva depois recebe **409** (conflito de versão mapeado no passo 4) e **não** sobrescreve o status calculado | `ReavaliacaoDeInadimplenciaIT` |
| 13 | **Baixa do último vencido** devolve `ativo`, zera `desde`, torna a banca visível **na hora** e grava histórico `SISTEMA`; baixa de um vencido quando há outro mantém `inadimplente` e atualiza `desde` para o próximo mais antigo | `GatilhosDeReavaliacaoIT` |
| 14 | **Estorno** de um vencido volta a `inadimplente`, e se a tolerância já passou oculta a banca na hora | `GatilhosDeReavaliacaoIT` |
| 15 | **Cancelamento** do último vencido devolve `ativo`; taxa avulsa vencida marca `inadimplente`; gerar competência passada marca os abrangidos; gerar competência futura não marca ninguém | `GatilhosDeReavaliacaoIT` |
| 16 | **Alterar a tolerância** recalcula a visibilidade de todos na hora (aumentar reexibe, diminuir oculta); alterar outro campo da configuração não dispara nada | `GatilhosDeReavaliacaoIT` |
| 17 | Reativar `suspenso` **sem** vencido devolve `ativo`; **com** vencido devolve `inadimplente` na mesma resposta (`statusAtual`), com duas linhas de histórico (`DIRETORIA` e `SISTEMA`). Suspender zera `desde` | `SuspensaoEInadimplenciaIT` |
| 18 | **Vitrine:** dentro da tolerância a banca aparece na lista e no detalhe; esgotada, some da lista, do detalhe (404 `BANCA_NAO_ENCONTRADA`) e da busca de produtos; ao regularizar, volta | `InadimplenciaVitrineIT` |
| 19 | **Reserva:** dentro da tolerância a reserva nova é aceita; esgotada, é recusada (404); reserva **confirmada** antes continua valendo e pode ser concluída; reserva **pendente** antes continua respondível (Q-10) | `InadimplenciaVitrineIT` |
| 20 | Feirante `GET /feirante/situacao`: devolve status, `desde`, dias restantes, visibilidade, total em aberto e vencido **do próprio associado**; funciona para `ativo`, `inadimplente` e `suspenso` | `SituacaoFeiranteIT` |
| 21 | `GET /feirante/lancamentos`: só os do próprio associado; em aberto primeiro; `vencido` calculado; limite de 12 meses para pagos e cancelados; `mensagemSugerida` só nos em aberto; sem `observacao` nem autor da baixa | `SituacaoFeiranteIT` |
| 22 | `GET /feirante/pagamento`: devolve chave e WhatsApp; nulos quando não configurados; **visitante e Diretoria não acessam** (401 e 403); resposta com `Cache-Control: no-store`; a chave **não** aparece em log nem em auditoria | `SituacaoFeiranteIT`, `AuditoriaCobrancaIT` |
| 23 | **Informar pagamento:** marca `pagamento_informado_em`, **não** muda o estado nem dá baixa nem muda o status do associado; repetir devolve 200 com a data do **primeiro** informe; lançamento de outro feirante e id inexistente dão 404; `PAGO` e `CANCELADO` dão 409 e nada muda | `PagamentoInformadoIT` |
| 24 | A mensagem sugerida traz nome, box(es), descrição, vencimento e valor formatado; é determinística | `MensagemDePagamentoTest`, `PagamentoInformadoIT` |
| 25 | Diretoria: `GET /admin/lancamentos?pagamentoInformado=true` e `GET /admin/associados?pagamentoInformado=true` devolvem só quem tem lançamento **em aberto** marcado; baixa tira o lançamento do filtro; a ordem é do informe mais antigo; campos novos presentes sem quebrar o formato anterior | `PagamentoInformadoDiretoriaIT` |
| 26 | Lista e ficha da Diretoria trazem `inadimplenteDesde` e `visivelNaVitrine` sem N+1 (mesmo teste de contagem de comandos da S6) | `SituacaoDiretoriaIT` |
| 27 | **Reescrito:** o antigo critério 27 da S6 (`cobrancaNaoMudaStatusNemVisibilidade`) vira "baixar, estornar e cancelar **mudam** status e visibilidade como a seção 6.3 diz", e fica provado que **gerar competência futura e informar pagamento não mudam** | `SituacaoDiretoriaIT` (reescrito) + `GatilhosDeReavaliacaoIT` |
| 28 | `cobranca` e `associacao` sem ciclo; `associacao` não depende de `cobranca`; ninguém fora de `cobranca` depende dela; `reserva`, `feirante` e `vitrine` não dependem de `cobranca` | `ArquiteturaTest` |
| 29 | Frontend, T-F9: lista com selos em texto e ícone, `PAGAMENTO INFORMADO` sem esconder o `EM ABERTO`/`VENCIDO`, estado vazio, sem Pix | `mensalidades.spec.ts` |
| 30 | Frontend, copiar: com permissão, confirma "Chave copiada"; sem permissão ou com erro, **não** diz copiada e mostra a chave em texto selecionável | `mensalidades.spec.ts` |
| 31 | Frontend, informar: abre o WhatsApp com a mensagem no gesto do toque; com rede registra e mostra "Informado em"; sem rede entra na fila com "Pendente de envio"; 409 vira "Falhou" com motivo e "Descartar"; nunca mostra "Enviado" antes da confirmação | `mensalidades.spec.ts`, `offline.spec.ts` |
| 32 | Frontend, faixa de alerta: os três textos (dentro da tolerância com N dias, esgotada, suspenso) e nenhuma faixa em dia; vem do cache sem rede com "Atualizado em" | `faixa-cobranca.spec.ts` |
| 33 | Frontend, Diretoria: filtro e selo "pagamento informado", aviso no estorno e na prévia vencida, dica da tolerância corrigida, status final na reativação | specs de `cobrancas`, `lista-associados`, `detalhe-associado`, `configuracao-cobranca` |
| 34 | Cache offline: leitura gravada com carimbo, apagada no logout e na troca de feirante; sem rede, cópia do Pix e informar funcionam a partir do cache | `offline.spec.ts`, `retencao.spec.ts` |
| 35 | Telas novas cabem em 360 px, passam em axe, contraste e alvo de toque | `acessibilidade.spec.ts`, `tokens-ux.spec.ts` |
| 36 | **E2E do feirante** (viewport de celular): ver mensalidades, copiar a chave (área de transferência real), informar pagamento (WhatsApp interceptado), selo "informado", lançamento continua em aberto; com a rede desligada, o aviso fica "Pendente de envio" e sai ao voltar | E2E `cobranca-feirante.spec.ts` |
| 37 | **E2E da inadimplência:** a Diretoria lança taxa avulsa vencida, o feirante vê o alerta, a Diretoria dá baixa e o alerta some. A **passagem do tempo** não é reproduzível no E2E (S5 P-10), então o esgotamento e a ocultação ficam nos testes de integração com relógio | E2E `inadimplencia.spec.ts` + critérios 9, 18 e 19 |
| 38 | JS inicial dentro de 300 KB gzip, variação ≤ 2 KB, nenhum chunk novo no carregamento inicial | `npm run build` (com `check-bundle`) |
| 39 | Regressão: as suítes das S2 a S6 (contagens do passo 1) e os E2E existentes seguem verdes | Suítes completas |

**E2E [Premissa P-15]:** a configuração e a geração são **globais** (S6 P-10), então os arquivos novos rodam em **modo serial**, usam um associado próprio por teste e conferem por **diferença**. Como o E2E não avança o relógio, o lançamento "já vencido" é criado como **taxa avulsa com vencimento passado** (S6 Q-11), e a rotina é disparada pela **reavaliação imediata** que a própria taxa causa, não pelo cron. Sem esse recurso, o critério 37 não seria verificável.

---

## 10. Premissas e decisões abertas

### 10.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | **Sem migration.** Tudo o que a S7 precisa já está na V1 e na V4 | `V5` com colunas ou índices (empurraria a numeração da S8) |
| P-2 | Duas interfaces em `associacao.api`, uma em cada sentido (`SituacaoDoAssociado`, `ReavaliadorDeInadimplencia`); a rotina fica em `cobranca` | Eventos de domínio do Spring; rotina na `associacao` (violaria AR-10) |
| P-3 | Vencido = em aberto com vencimento antes de hoje, no fuso da feira; vale para mensalidade e taxa; `inadimplente_desde` = menor vencimento vencido | Contar só mensalidade (RN-STA-02 diz "mensalidade ou taxa") |
| P-4 | Conta inclusiva: último dia visível = `desde + tolerância` (ver Q-5) | Exclusiva (some um dia antes) |
| P-5 | **Um só código** de reavaliação para a rotina e para todos os gatilhos; recalcula do zero e grava só se diferir | Lógica separada por gatilho |
| P-6 | `/feirante/lancamentos` sem paginação: abertos + últimos 12 meses, máximo 100 | Paginar (complica o cache offline) |
| P-7 | O servidor monta a `mensagemSugerida` de cada lançamento em aberto na própria lista | Montar o texto no aplicativo (duplica o texto e exige box no cache) |
| P-8 | Informar é idempotente por `COALESCE` e dá 409 em pago e cancelado | 200 sem efeito em `PAGO` |
| P-9 | Filtro "informado" ordena pelo informe mais antigo primeiro | Ordem padrão por vencimento |
| P-10 | Rotina 00:10, mais partida, mesma chave `feira.rotinas.habilitadas`, uma transação por associado, sem lote | Lote único; chave própria |
| P-11 | Sem WhatsApp configurado, "Informar" ainda marca o lançamento | Bloquear o botão |
| P-12 | "Informar pagamento" é um novo `tipo` da fila existente (mesmo FIFO, mesmas esperas) | Chamada direta sem fila (contraria a Arquitetura 5.3) |
| P-13 | Cache de leitura da T-F9 no IndexedDB com carimbo, no molde de banca e reservas (ver Q-6) | Sem cache nesta fatia |
| P-14 | Telas novas em rotas sob demanda, sem dependência nova | n/a |
| P-15 | E2E serial, por diferença, com taxa avulsa vencida no lugar da passagem do tempo | Só integração |

### 10.2 Perguntas abertas (precisam da sua resposta antes do código)

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | **Formato do Pix.** O PRD (D2, RN-MEN-08) e a decisão da S6 (Q-2) dizem **chave Pix copiável como texto**. Mantém assim? Ou quer **"Pix Copia e Cola"** (BR Code estático gerado pelo servidor, com valor e identificador, sem PSP, e a baixa continua manual)? A escolha muda: o PRD (hoje é "copiar chave", não "copiar payload"), um gerador de BR Code com CRC, um campo de nome e cidade do recebedor na configuração e uma cópia **por lançamento** em vez de uma só | **(a) Texto puro**, validado só no tamanho, como na S6. O Copia e Cola é uma evolução boa para depois do piloto, **com mudança de PRD**, e não cabe nesta fatia sem ampliar o escopo |
| **Q-2** | **Informar pagamento sem baixa da Diretoria.** O PRD diz que informar **não dá baixa** (RN-MEN-07). Então o lançamento segue vencido e **a tolerância continua correndo**: o feirante que já pagou pode ver a banca sumir se a Diretoria demorar. Aceita? Alternativas: (b) o informe **pausa** a contagem por alguns dias (muda RN-STA-01 e exige regra nova) ou (c) o informe só aparece em destaque para a Diretoria com a idade ("informado há N dias") | **(a)+(c):** não pausa nada (a Diretoria é a fonte da verdade), o filtro ordena pelo informe mais antigo e a T-F9 diz com franqueza "Seu prazo continua contando até a Diretoria dar a baixa" |
| **Q-3** | **A baixa reativa a vitrine na hora?** PRD (US-15, RN-STA-02) e PO dizem que a baixa do último vencido devolve `ativo` **automaticamente**; a Arquitetura 3.3 diz "na hora". Confirma **na hora** (mesma transação) e que o **estorno** também reavalia na hora (pode ocultar a banca)? E aceita incluir o **cancelamento** e a **taxa avulsa vencida** entre os gatilhos, que a Arquitetura 3.3 não lista? | **Sim a tudo.** Sem o cancelamento como gatilho, cancelar um vencido deixaria o associado inadimplente até as 00:10, o que contradiz a regra "recalcula a partir dos dados" |
| **Q-4** | **Suspensão manual × automática.** Confirma: (a) o sistema **nunca** toca `suspenso`; (b) ao **reativar**, o sistema reavalia **na hora** e o associado pode voltar a `inadimplente` (a PO Q-3 falava em "na rotina do dia seguinte", mas o plano do PO 3.3 pede recálculo imediato na mudança de status); (c) ao **suspender**, o `inadimplente_desde` é zerado | **Sim aos três.** Esperar até o dia seguinte deixaria uma banca com dívida vencida aparecendo por até 24 horas depois de reativada, e a tela da Diretoria diria "ativo" sem ser verdade |
| **Q-5** | **Contagem da tolerância.** Confirma a conta **inclusiva**: com vencimento em 10/12 e 15 dias, a banca é visível até **25/12** e some em **26/12**; "dias restantes" é 14 em 11/12 e 0 em 25/12? E que a tolerância 0 oculta a banca no 1º dia vencido? (Segue a S6 Q-7, que já disse "contados do vencimento mais antigo", mas o PRD não dá exemplo numérico) | **Sim.** É a leitura literal de `hoje <= inadimplente_desde + tolerancia_dias` (Arquitetura 3.3) |
| **Q-6** | **Offline da tela de cobranças do feirante.** (a) **Sem cache:** sem rede a T-F9 só mostra "Sem conexão. Tente de novo."; copiar a chave e informar só funcionam se a tela já estava aberta. (b) **Cache de leitura** (situação, lançamentos e chave/WhatsApp, com "Atualizado em", apagado no logout), no molde de banca e reservas: copiar e informar funcionam sem rede, e o aviso sai pela fila. O cache guarda a **chave Pix** no aparelho, que só sai com o feirante autenticado e é apagada no logout. A US-37 completa e o service worker seguem na S9 | **(b).** O uso real é 4G caindo na feira, e "Copiar chave Pix" e "Informar pagamento" estão entre as ações que o PRD (RNF-USA-02) quer na mão. Custo pequeno porque o armazenamento já existe |
| **Q-7** | **Gerar competência passada derruba bancas na hora.** Com o recálculo imediato, gerar um mês já vencido (a S6 Q-5 permite até 12 meses para trás, útil para migrar o controle de papel) marca os abrangidos como `inadimplente` **no clique**, e quem já passou da tolerância some da vitrine. Aceita, com o **aviso na prévia** ("Esta competência já venceu...")? Alternativa: deixar a mudança só para as 00:10, dando uma noite para desfazer | **Aceitar com o aviso.** Recalcular depois só adia o mesmo efeito, e o cancelamento (também gatilho) desfaz na hora. Para a migração, a orientação operacional é gerar o passado **antes** de ligar a rotina em produção |
| **Q-8** | **Primeira rodada em produção.** Ao ligar, a rotina pode marcar muitos associados de uma vez (dados migrados com vencido antigo, risco R-2 da S6). Quer **(a)** ligar direto (a prévia e a ordem operacional mitigam) ou **(b)** uma chave de ambiente que faça a rotina **só registrar no log** o que faria, para você conferir a lista antes de aplicar? | **(a)**, para não criar um segundo caminho de código a manter e testar. Se o piloto tiver muitos vencidos antigos, (b) é pequeno de acrescentar |
| **Q-9** | **A marca "informado" depois da baixa e do estorno.** Após a **baixa**, mantém a marca como histórico (a data do informe fica visível na ficha)? Após o **estorno**, o lançamento volta a `EM_ABERTO`: a marca **reaparece** no filtro "pagamento informado" ou é limpa? | Baixa **mantém**; estorno **limpa**: o filtro significa "avisaram e ainda não conferi", e um estorno é "o dinheiro não confere". Se o feirante ainda quiser, informa de novo |
| **Q-10** | **Reserva pendente com a banca oculta.** O PRD só diz que reservas **confirmadas** continuam valendo (RN-STA-04). Hoje o feirante **consegue responder** as pendentes mesmo com a banca oculta (a S4 não confere visibilidade). Mantém? Alternativa: bloquear resposta a pendentes quando oculta (cliente fica sem retorno) | **Manter** (não bloquear). Bloquear pune o cliente, que já fez o pedido, e cria mais um caminho de erro. Entra como teste de caracterização |
| **Q-11** | **Onde fica "Mensalidades" na navegação do feirante.** A barra inferior tem 4 itens (`Reservas`, `Produtos`, `Minha banca`, `Carteirinha`). A 16 px (mínimo do projeto), uma palavra como "Mensalidades" **não cabe** em 1/5 de 360 px. Opções: **(a)** 5ª aba com o rótulo quebrado ou menor que 16 px (fere RNF-USA-03); **(b)** reunir `Carteirinha` e `Mensalidades` numa aba só ("Associação"); **(c)** **sem aba nova**: a T-F9 abre pela **faixa de alerta**, por um cartão "Mensalidades" na Carteirinha e por link direto | **(c)**, porque a Carteirinha já é a "situação na associação" e o alerta cobre quem está em risco. Se o piloto mostrar que feirante em dia não acha o Pix, promove a aba depois. (b) é a segunda melhor |

---

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-1 | **Primeira rodada derruba muitas bancas** por dados migrados ou competência passada | Aviso na prévia (Q-7), ordem operacional (gerar passado antes de ligar a rotina), Q-8, cancelamento desfaz na hora, histórico `SISTEMA` mostra o que aconteceu |
| R-2 | **Rotina falha às 00:10 e a tolerância vencida não oculta a banca** (a visibilidade é materializada, decisão 5 da Arquitetura) | Falha isolada por associado, log de erro com resumo, a execução do dia seguinte e a partida recalculam tudo. Pior caso: a banca fica visível por até 24 h além da tolerância. Aceito. **Se não for aceitável**, um segundo disparo horário é uma linha de agendamento |
| R-3 | **Rotina e Diretoria editam o mesmo associado ao mesmo tempo** (`@Version`) | A rotina incrementa `versao`; a edição perdedora recebe um 409 (hoje não tratado, ver 6.4; critério 12) |
| R-4 | **Feirante paga, informa, e a banca some antes da baixa** | Q-2: texto honesto na tela, filtro por informe mais antigo para a Diretoria, e o processo é da associação (o sistema não decide pagamento) |
| R-5 | **Estorno oculta a banca sem querer** | Aviso no diálogo (7.3), e a ficha mostra "Banca na vitrine: não" com o motivo |
| R-6 | **Fuso e virada do dia** marcam inadimplente um dia antes ou depois | Regra explícita (6.1), `Clock` injetável, critério 5 com UTC e Brasília |
| R-7 | **Visitante vê a banca por alguns minutos depois de oculta** (cache de 60 s e do service worker de até 5 min) | Aceito e documentado (5.3). A reserva é conferida no servidor a cada pedido, então **não** cria reserva nova |
| R-8 | **A chave Pix (talvez CPF ou telefone) fica no aparelho do feirante** pelo cache | Só sai autenticado, sem cache de navegador (a conferir, 5.1), apagada no logout e na troca de feirante, nunca em log nem em auditoria. Recomendar chave de associação (CNPJ ou aleatória) no manual da S9 |
| R-9 | **Cópia para a área de transferência falha em aparelhos antigos** | Cenário previsto na US-18: mostra a chave em texto selecionável e **não** diz "copiada" (critério 30) |
| R-10 | **O WhatsApp pode ser bloqueado como janela** se o `window.open` vier depois de um `await` | Abrir **antes** de registrar, dentro do gesto do toque (7.1); coberto em critério 31 e no E2E |
| R-11 | **Reativação surpreende a Diretoria** (clica "reativar" e o associado continua inadimplente) | Resposta traz o status final e a tela explica (7.3) |
| R-12 | **Reserva pendente respondível com banca oculta** pode parecer incoerente | Q-10 e teste de caracterização |
| R-13 | **Teste da S6 que afirma o contrário** (critério 27) falha | É esperado e planejado: reescrito no passo 12, listado na seção 1.5 |

---

## 12. Documentos a atualizar quando a S7 estiver construída (passo 14)
- Este plano: estado, decisões Q-1 a Q-11 fechadas e diferenças para o que foi construído.
- `docs/architecture.md`: 3.3 (cancelamento, taxa avulsa e geração como gatilhos; contagem inclusiva), 3.5 (a S7 não criou migration; próxima é a 5), 6.5 (campos novos de `/feirante/situacao`, `/feirante/lancamentos`, filtros `pagamentoInformado`, `statusAtual` no `PATCH`, `vencimentoJaPassou`), 6.9 (reserva em banca oculta é 404 `BANCA_NAO_ENCONTRADA`).
- `docs/s6-cobranca-diretoria.md`: nota de que a seção 1.4 e o critério 27 foram superados pela S7.
- `README.md`: seção da S7, contagem de testes e como rodar o E2E.
- `docs/roadmap-fases.md`: situação da S7.

## 13. O que este plano não faz
- Não escreve código de produção, testes nem migration.
- Não altera `docs/prd.md`, `docs/architecture.md`, `docs/po-execution-plan.md` nem os planos das fatias anteriores agora.
- Não antecipa a S8 (comunicados) nem a S9 (cache geral, PWA instalável, deploy e backup).
- Não faz `git commit`. Para no plano, à espera da revisão das perguntas Q-1 a Q-11.

---

## 14. Registro da aprovação e da implementação

### 14.1 Aprovação (2026-12-11)
O plano foi aprovado com **todas as recomendações da seção 10.2**, sem migration nova (V1 e V4 bastam):

| Questão | Decisão |
|---|---|
| Q-1 | Chave Pix segue como texto simples |
| Q-2 | Informar o pagamento **não pausa** a tolerância; a tela do feirante avisa isso com clareza |
| Q-3 | Como recomendado |
| Q-4 | Reativar associado `suspenso` com vencido aplica a inadimplência **na hora**, no recálculo |
| Q-5 | Como recomendado |
| Q-6 | Tela de mensalidades com cache offline (inclui a chave Pix), no padrão da S3 e da S4 |
| Q-7 a Q-10 | Como recomendado |
| Q-11 | "Mensalidades" abre pelo alerta e por um cartão na Carteirinha, **sem 5ª aba** |

### 14.2 Diferenças entre o plano e o que foi construído
1. **`PATCH /admin/associados/{id}/status`** devolve o `AssociadoDetalhe` já com o status final; **não** foi criado um campo `statusAtual` separado. A ficha compara `status` da resposta para escrever "Reativado. Como há mensalidade vencida, está INADIMPLENTE."
2. **Reserva em banca oculta responde `422 RESERVA_BLOQUEADA`** (decisão do usuário, alinhada à Arquitetura 6.9), e não 404 como o plano anotava. A consulta pública da banca oculta continua **404**. Banca inexistente continua 404 `BANCA_NAO_ENCONTRADA`. **A Arquitetura 6.9 lista "404 (banca oculta)" e "422 RESERVA_BLOQUEADA" ao mesmo tempo: o texto precisa ser ajustado** para distinguir a consulta pública (404) da criação de reserva (422).
3. **`ConfiguracaoService` deixou de implementar `ConfiguracaoDaAssociacao`**: a leitura foi para o bean `LeituraDaConfiguracao`, para evitar o ciclo `ConfiguracaoService → ReavaliadorDeInadimplencia → ConfiguracaoDaAssociacao`.
4. **Inversão AR-10 em dois sentidos**: `SituacaoDoAssociado` (implementada por `associacao`) e `ReavaliadorDeInadimplencia` (implementada por `cobranca`). Nova regra ArchUnit `associacaoNaoDependeDaCobranca`.
5. **Estorno limpa `pagamento_informado_em`** (Q-9); a baixa mantém o registro.
6. **`OptimisticLockingFailureException` → 409 `CONFLITO_DE_VERSAO`** no `TratadorDeErros` (a rotina incrementa `versao`, então o conflito agora é possível).
7. **E2E (critério 37)**: o E2E não avança o relógio; a inadimplência nasce de uma taxa avulsa já vencida, que reavalia na hora. A virada de dia e a rotina das 00:10 são provadas nos testes de integração (`RotinaDeInadimplenciaIT`, `PartidaDaRotinaIT`).
8. **Superado da S6**: o teste `cobrancaNaoMudaStatusNemVisibilidade` foi reescrito (`baixarEstornarECancelarMudamStatusEVisibilidade`) e o filtro `status=ativo&emAtraso=true` da S6 passou a devolver vazio (o vencido já torna o associado inadimplente). O E2E da S6 foi ajustado do mesmo modo.
9. **`no-store`**: nenhum código novo; o padrão do Spring Security já envia `Cache-Control: no-store` nas respostas autenticadas, e `SituacaoFeiranteIT` e o E2E passaram a afirmar isso.

### 14.3 Verificação
Ver a seção "Resultado das verificações" do relatório final (backend `mvn -B verify -Duser.timezone=UTC` em JDK 25, `npm test`, `npm run build` com `check-bundle`, axe, E2E). Bundle: JS inicial **84,0 KB** gzip (variação 0 KB sobre a S6); `mensalidades` é rota sob demanda (2,9 KB).
