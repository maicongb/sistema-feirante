# Plano de Execução do PO — Sistema da Associação de Feirantes (MVP Fase 1)

| Campo | Valor |
|---|---|
| Versão | 1.0 (rascunho para aprovação) |
| Data | 2026-12-09 |
| Autoria | Sofia (Product Owner, BMAD Method) |
| Fontes lidas | `AGENTS.md`, `docs/project-brief.md` (v1.1), `docs/prd.md` (v1.1), `docs/architecture.md` (v1.1) |
| Escopo | **Inalterado.** Este plano só valida e ordena o que já foi aprovado. Nenhum requisito novo foi criado. |
| Estado | Nenhum ticket foi criado em `_bmad-output/`. Isso só acontece depois da sua aprovação (seção 5). |
| Convenção | **Decisão (mecânica)** = ordem, fatiamento, numeração, onde cabe cada coisa; tenho recomendação. **Pergunta aberta (produto)** = decisão de negócio; **não** dou palpite. |

---

## 1. Resumo

- **Veredito:** os três documentos estão **consistentes entre si** nas decisões que você fechou (login por telefone e PIN, sem CPF, zero upload, Pix com "Informar pagamento", tolerância de 15 dias, retenção de 30 dias, PM-1 a PM-13 e AR-1 a AR-10). Encontrei **16 achados**, nenhum deles contradiz o escopo aprovado.
- **Prontidão:** dá para começar a primeira fatia assim que você decidir **duas questões de mecânica** (D-1: numeração das migrations, D-2: quando a banca é criada). As demais decisões e perguntas só travam fatias posteriores.
- **Contagem:** são **38 histórias ativas**, não 39. A US-07 (foto da carteirinha) foi para a Fase 2 e sua numeração foi mantida.
- **Plano:** **9 fatias verticais**. Cada uma entrega uma jornada que alguém consegue ver funcionando. Setup, segurança e PWA entram **dentro** da primeira fatia que precisa deles. Não há fatia "só de banco" nem "só de tela".
- **Ordem pelo risco:** S1 prova a pilha inteira e a segurança. S3 prova a escrita com 4G caindo. S4 prova a reserva idempotente, o fluxo público mais arriscado.

---

## 2. Validação de Consistência e Prontidão

### 2.1 Como validei
Usei as seções **Set**, **Dependencies** e **Tree** do checklist oficial de validação do PO, adaptadas a documentos (ainda não há tickets, então `tickets.py trace` não se aplica). Fiz tudo na minha própria leitura, sem agentes auxiliares. Também busquei no texto os termos que mudaram durante as etapas (CPF, foto, comprovante, upload).

### 2.2 Cobertura: épicos, histórias ativas e fatias

| Épico | Histórias | Ativas | Fatias |
|---|---|---|---|
| E01 Associados e Acesso | US-01 a US-07 | 6 (US-07 → Fase 2) | S1, S2 |
| E02 Boxes, Setores e Dias | US-08 a US-10 | 3 | S2 |
| E03 Mensalidades e Pagamento | US-11 a US-19 | 9 | S6, S7 |
| E04 Comunicados | US-20 a US-22 | 3 | S8 |
| E05 Vitrine Pública | US-23 a US-25 | 3 | S3 |
| E06 Banca e Produtos | US-26 a US-29 | 4 | S3 |
| E07 Reservas e Contato | US-30 a US-36 | 7 | S4, S5 |
| E08 PWA e Resiliência | US-37 a US-39 | 3 | S3 a S9 |
| **Total** | | **38** | |

Toda história ativa tem fatia (matriz na seção 3.5). Todo épico do PRD aparece, e os 8 épicos têm contratos nas seções 6.2 a 6.9 da Arquitetura (tabela 6.10). Não conferi endpoint por endpoint contra cada critério de aceite. Isso fica para o refinamento de cada fatia.

### 2.3 O que conferi e está consistente

| Tema | Brief | PRD | Arquitetura | Situação |
|---|---|---|---|---|
| Login do feirante: telefone + PIN, sem CPF | 3.1 E, 4.4 | D1, RN-ASS-02, RNF-SEG-05 | 4.2, 6.2 | OK |
| Zero upload, foto da carteirinha na Fase 2 | 3.1 A, 3.2 | D7, RN-VIT-08, US-07 | ADR-12, 4.6 | OK |
| Pix: copiar chave e "Informar pagamento", sem upload | 3.1 D | D2, RN-MEN-07, US-18/19 | 6.5 | OK |
| Status e visibilidade (`ativo`, `inadimplente` com tolerância, `suspenso`) | n/a | D3, RN-STA | 3.3 (`visivel_vitrine`) | OK |
| Mensalidade por box com ajuste individual, vencimento fixo | P4 | D4, RN-MEN-01/02 | `box.valor_individual`, `configuracao_associacao` | OK |
| Anonimização de reserva em 30 dias | 5.2 | D5, RN-RES-10, US-36 | 3.3 (job), índice parcial | OK |
| Reserva: sem cadastro, sem pagamento, binária, expiração no fechamento | 3.1 C | RN-RES | 3.4, 5.4, 6.9 | OK |
| PWA com cache de leitura e fila de escrita | 3.1 E | RNF-PWA, RNF-RES | 5.1 a 5.6 | OK |
| Diretoria com e-mail e senha | n/a | RN-ASS-08 ("login próprio") | 4.2 (AR-1, aprovada) | OK |
| Códigos de erro e status HTTP vs critérios do PRD | n/a | US-03, US-30, US-32 | 6.1 | OK |

### 2.4 Achados

Severidade: **Alta** (precisa de decisão antes da fatia indicada) · **Média** (precisa de resposta antes da fatia indicada) · **Baixa** (editorial ou de atenção).

| ID | Sev. | Tipo | Achado | Encaminhamento |
|---|---|---|---|---|
| F-01 | Baixa | Contagem | O pedido cita 39 histórias. Há **38 ativas**, porque a US-07 saiu do MVP. | O plano usa 38 e mantém a numeração. |
| F-02 | Baixa | Contradição residual | O Brief ainda menciona comprovantes em 3 trechos: linha 184 (retenção de "comprovantes anexados"), linha 197 (R7: "conferência de comprovantes") e linha 224 (Arquitetura: "armazenamento de comprovantes"). Contradizem a decisão D2. | **Não alterei o Brief**, como você pediu. Ajuste editorial de 3 linhas, a fazer quando você autorizar. |
| F-03 | **Alta** | Dependência (S1) | As migrations V1 a V6 estão agrupadas por domínio (Arquitetura 3.5), mas a entrega incremental pede outra ordem: a `auditoria` (V5) é usada antes da cobrança (V3), os dados iniciais (V6) são usados pela vitrine e pela reserva, e reservas (V4) chegam antes de cobrança (V3). O Flyway não aceita versão fora de ordem. | **D-1** (seção 4.1). |
| F-04 | **Alta** | Contradição (S1) | A Arquitetura 6.3 diz que `POST /admin/associados` "cria associado, usuário e **banca vazia**", mas a tabela `banca` só nasce na V2 (catálogo). | **D-2** (seção 4.1). |
| F-05 | Média | Lacuna (S4) | A tabela `configuracao_associacao` é uma linha única, mas a Arquitetura não diz que valores ela tem antes da Diretoria configurar (valor padrão, vencimento, chave Pix, WhatsApp). O `limite_reservas_pendentes` (padrão 3) já é necessário na S4. O PRD também não diz o que acontece ao gerar mensalidades sem valor padrão. | **Pergunta aberta Q-4**. |
| F-06 | **Alta** | Lacuna (S1) | **Não existe nenhum artefato de UX** (tokens, telas, `DESIGN.md`, `EXPERIENCE.md`), mas o PRD tem requisitos de UX duros: toque ≥ 48 px, contraste ≥ 7:1, uso com uma mão, linguagem simples. Telas públicas e de campo sem desenho viram retrabalho. | **D-3** (seção 4.1): oferta de Sally. |
| F-07 | Média | Dependência cruzada | A **carteirinha (US-06, E01) mostra box e setor**, que são do E02. | Fatiado: S1 entrega a carteirinha sem box, S2 completa. |
| F-08 | Média | Dependência cruzada | Vários critérios só podem ser provados **depois** de outra fatia existir (tabela 2.5). | Cada critério ficou atribuído à fatia que o fecha. |
| F-09 | Média | Requisitos sem história | Exigências da Arquitetura e dos RNF não pertencem a nenhuma história: conta inicial da Diretoria (AR-2), limites de requisição (RNF-SEG-04), aviso de privacidade no formulário de reserva (RNF-SEG-08), auditoria (RNF-SEG-07), backup e teste de restauração (RNF-SEG-09), execução dos jobs ao iniciar, teste de usabilidade ≥ 80% (RNF-USA-06). | Cada uma tem **dono explícito** em uma fatia (seção 3.3). |
| F-10 | **Alta** | Dependência externa | Dados e decisões fora do código travam fatias: **hospedagem e domínio** (S9), **número de WhatsApp da associação** e **chave Pix** (S7), **valor da mensalidade e dia de vencimento** (S6/S7), **lista de associados** para a carga inicial (piloto). | Lista de insumos na seção 3.6, com a fatia que cada um destrava. |
| F-11 | **Alta** | Lacuna de produto (piloto) | O Brief (R7) cita "importação inicial simples" como mitigação, mas **nem o PRD nem a Arquitetura têm importação**. Hoje o único caminho é cadastrar 100 a 200 associados **um a um** (US-01), e a métrica de "≥ 90% cadastrados" depende disso. | **Pergunta aberta Q-1**. |
| F-12 | Média | Lacuna de produto | O WhatsApp comercial da banca é opcional e **nulo por padrão**. Sem ele, o botão de contato rápido (US-35) não aparece e o cliente só alcança o feirante pela reserva. Não está dito se o padrão é o telefone do associado. | **Pergunta aberta Q-2**. |
| F-13 | Baixa | Caso de borda | Se a Diretoria reativa um associado `suspenso` que ainda tem lançamento vencido, a rotina diária o devolve a `inadimplente`. É coerente com RN-STA-02, mas não está dito explicitamente. | **Pergunta aberta Q-3**. |
| F-14 | Baixa | Lacuna operacional | O PIN inicial é definido pela Diretoria, mas **como ele chega ao feirante** não está especificado (a tela de cadastro o mostra? a Diretoria o repassa por fora?). | **Pergunta aberta Q-5**. |
| F-15 | Baixa | Dependência de pessoas | RNF-USA-06 (≥ 80% dos feirantes testados concluem a tarefa sem ajuda) exige **feirantes reais e agendamento com a Diretoria**. | Entra no gate de piloto (S9). |
| F-16 | Baixa | Observação | A `docs/architecture.md` já fixa a pilha, então não há oferta de arquiteto. A oferta que falta é só a de UX (F-06). Versões exatas de Java, Spring Boot e Angular ainda não foram fixadas (Arquitetura 1.5). | Fixadas na S1. |

### 2.5 Critérios que só fecham em outra fatia

| Critério | Onde nasce | Onde é provado |
|---|---|---|
| US-02: suspender faz a banca sumir e bloqueia novas reservas | S2 (muda o status) | Some da vitrine na **S3**, reserva bloqueada na **S4** |
| US-23 e US-31: banca com **tolerância esgotada** some e não aceita reserva | S3, S4 | **S7** (a tolerância só passa a existir com os lançamentos vencidos e a rotina diária) |
| US-15: baixa devolve o associado a `ativo` automaticamente | S6 | **S7**, junto da rotina que marca `inadimplente` |
| US-16: filtro por "pagamento informado" | S6 | **S7**, quando o feirante passa a informar pagamento |
| US-37 e US-38 (cache de leitura e fila) | S3 | Cada tela e ação os herda. Verificação completa em **S9** |

### 2.6 Dependências entre épicos

| Épico | Precisa de | Para quê |
|---|---|---|
| E01 | E02 | Carteirinha mostra box e setor |
| E05, E06 | E01 | Banca pertence a um associado com status |
| E05 | E06 | Vitrine mostra o que o feirante cadastrou |
| E07 | E02, E05, E06 | Dia de feira e horário de fechamento, produtos disponíveis |
| E03 | E02 | Mensalidade soma o valor dos boxes vinculados |
| E03 → E05, E07 | | A tolerância de inadimplência altera visibilidade e reserva |
| E04 | E01 | Comunicado interno exige feirante autenticado |
| E08 | todos | Atravessa cada tela e ação do feirante |

Não há ciclo. O único acoplamento "de volta" (E03 afeta E05 e E07) é resolvido na S7, e a Arquitetura já previne o ciclo de módulos (`cobranca` chama `associacao`).

### 2.7 Veredito de prontidão
**Pronto para fatiar e começar a S1**, com condição: aprovar **D-1** e **D-2**. D-3 (UX) é recomendada antes da S1, mas não impede começar. As perguntas Q-1 a Q-5 e os insumos externos da F-10 travam fatias posteriores (indicadas em cada uma).

---

## 3. Plano de Execução em Fatias Verticais

### 3.1 Princípios do fatiamento
1. **Cada fatia é uma jornada** que uma pessoa vê funcionando de ponta a ponta (tela, API e banco).
2. **A primeira fatia é a trilha mais arriscada** (pilha inteira, segurança, autenticação) e o resto constrói em cima.
3. **Setup e base técnica não são fatias.** Ficam dentro da primeira jornada que os exige.
4. **Banco entra com a fatia que o usa.** Cada migration chega com seu primeiro consumidor (seção 3.4).
5. **Resiliência (E08) é lente de cada fatia**, não um bloco no fim: a fila nasce com a primeira escrita do feirante (S3). A S9 é a jornada que prova tudo junto.
6. **Entrega em produção** (deploy, backup, restauração) fica na **última** jornada.
7. **Nada fora do escopo aprovado** entra. O que está na seção 5 do PRD continua fora.

### 3.2 Visão geral

| Fatia | Jornada (o que alguém vê funcionando) | Histórias | Migration | Depende de |
|---|---|---|---|---|
| **S1** | A Diretoria entra, cadastra um associado e o feirante entra no celular, troca o PIN e vê sua carteirinha | US-01, 03, 04, 05, 06 (parcial) | 1 | n/a |
| **S2** | A Diretoria organiza associados, setores, boxes e os dias de feira; a carteirinha passa a mostrar os boxes | US-02, 08, 09, 10, 06 (fecha) | n/a | S1 |
| **S3** | O feirante publica seus produtos, o cliente os encontra na vitrine, e o feirante marca "indisponível" mesmo com a conexão caindo | US-23, 24, 25, 26, 27, 28, 29 + 37 e 38 (núcleo) | 2 | S1 (S2 para provar a suspensão) |
| **S4** | O cliente reserva sem cadastro e o feirante confirma ou recusa, sem duplicar reserva se a rede cair | US-30, 31, 32, 34, 35 | 3 | S2, S3 |
| **S5** | Reservas que ninguém atendeu expiram sozinhas e os dados do cliente somem após 30 dias | US-33, 36 | n/a | S4 |
| **S6** | A Diretoria configura a cobrança, gera as mensalidades do mês e dá baixa | US-11, 12, 13, 14, 15, 16 | 4 | S2 |
| **S7** | O feirante vê sua situação, copia o Pix e informa o pagamento; a inadimplência passa a esconder a banca depois da tolerância | US-17, 18, 19 | n/a | S3, S4, S6 |
| **S8** | A Diretoria publica comunicados e feirantes e público os leem | US-20, 21, 22 | 5 | S1 (S3 para a fila) |
| **S9** | O feirante trabalha uma feira inteira com 4G caindo, o app instala no celular e o sistema está no ar, com backup | US-37, 38, 39 (fecham) | n/a | S3, S4, S7, S8 |

### 3.3 Detalhe de cada fatia

#### S1 — Acesso ponta a ponta (trilha de maior risco)
- **Jornada:** a Diretoria entra pela conta inicial, cadastra um associado com telefone e PIN inicial. O feirante entra no celular com telefone e PIN, troca o PIN no primeiro acesso e abre a carteirinha (nome, telefone, badge de status; ainda sem box).
- **Histórias:** US-01, US-03, US-04, US-05, US-06 (sem box e setor).
- **Embutido (sem fatia própria):** esqueleto do backend (módulos `shared`, `auth`, `associacao`) e do frontend (rotas `public`, `feirante`, `admin`, tokens base de contraste e toque); PostgreSQL e Flyway; execução local com Docker Compose; **conta inicial da Diretoria** por variáveis de ambiente (AR-2); BCrypt com pepper (AR-3); JWT com `versao_token`; bloqueio de 5 falhas; limite de requisições no login; cabeçalhos de segurança; logs com telefone mascarado; teste de arquitetura contra ciclos (AR-10); orçamento de bundle com falha de build; CI com testes de integração em Testcontainers; **fixar as versões** de Java, Spring Boot e Angular; esqueleto PWA instalável (manifest e service worker só dos arquivos do app).
- **Pronto quando** (alguém que não construiu consegue conferir):
  1. Em máquina limpa, subir o ambiente aplica a migration 1 e a Diretoria entra com a conta inicial.
  2. Cadastrar associado cria o acesso; telefone repetido é recusado com "Telefone já cadastrado".
  3. O feirante entra, é obrigado a trocar o PIN, e PIN fraco (ex.: 123456) é recusado.
  4. Cinco PINs errados bloqueiam por 15 minutos com mensagem clara; a mensagem de login nunca diz qual campo errou.
  5. Um feirante logado não consegue abrir tela nem endpoint da Diretoria (acesso negado).
  6. A carteirinha mostra nome, telefone e badge de status em texto e cor.
  7. A CI está verde e o JS inicial está dentro do orçamento.
- **Risco:** é a fatia maior, porque fixa a pilha toda. Vale a pena porque desarma o risco técnico cedo.
- **Bloqueios:** resolvidos. **D-1, D-2 e D-3 foram aprovadas** e **Q-5 foi respondida**. O detalhe da fatia está em `docs/s1-acesso-ponta-a-ponta.md`.

#### S2 — Diretoria organiza associados e a feira
- **Jornada:** a Diretoria edita associados e muda status (com histórico), cadastra setores e boxes numerados, vincula boxes a associados e configura os dias e horários de funcionamento. A carteirinha do feirante passa a mostrar box e setor.
- **Histórias:** US-02, US-08, US-09, US-10, US-06 (completa).
- **Migration:** nenhuma nova (as tabelas vieram na migration 1).
- **Pronto quando:**
  1. Alterar status grava quem, quando e de qual para qual; reativar devolve o associado a `ativo`.
  2. Box com número repetido é recusado; vincular box já vinculado dá conflito e orienta desvincular.
  3. Um associado com dois boxes mostra os dois, e a carteirinha exibe número e setor.
  4. Dia da feira com fechamento igual ou anterior à abertura é recusado; dia desativado não aparece.
- **Pode andar em paralelo com a S3**, se houver mais de uma pessoa construindo (código e tabelas diferentes).

#### S3 — Feirante publica, cliente descobre, feirante marca "indisponível" com 4G caindo
- **Jornada:** o feirante edita a banca e cadastra produtos com categoria e preço informativo. O cliente, sem login, vê a vitrine, busca por produto, categoria ou banca e abre a página da banca. O feirante marca um produto "indisponível" com um toque, e isso funciona sem conexão (fica "pendente de envio" e depois "enviado").
- **Histórias:** US-23, 24, 25, 26, 27, 28, 29; E08 parcial: US-37 (cache de leituras públicas) e US-38 (núcleo da fila).
- **Migration:** 2 (catálogo, extensão `pg_trgm` e as categorias iniciais).
- **Embutido:** criação da banca sob demanda (**D-2**); busca por texto sem acento; ETag e `Cache-Control` nas leituras públicas; service worker para leituras públicas; **IndexedDB** para dados autenticados com **limpeza no logout** (AR aprovada); a **fila de escrita** com estados "pendente de envio / enviado / falhou", ordem FIFO e espera crescente (5 s, 30 s, 2 min, 5 min, 10 min); faixa de conexão e `GET /public/saude`.
- **Pronto quando:**
  1. O feirante cria a banca e dois produtos; um cliente sem login busca "tomate" e encontra, ignorando acento e maiúsculas.
  2. Marcar "indisponível" muda em um toque. Com a rede desligada, o produto mostra o selo "Pendente de envio"; ao religar, vira "Enviado" e a vitrine reflete.
  3. Sem conexão, o cliente ainda vê a vitrine já visitada com "Atualizado em dd/mm hh:mm".
  4. Suspender o associado (US-02) faz a banca sumir da lista e responde "Banca não encontrada" no link direto.
  5. Sair do app apaga os dados do feirante guardados no aparelho.
  6. Carga da vitrine e tamanho do JS medidos contra as metas (LCP ≤ 3 s em Slow 4G, JS inicial ≤ 300 KB comprimido).
- **Dependências:** S1; S2 só para o critério 4.

#### S4 — Reserva ponta a ponta (fluxo público mais arriscado)
- **Jornada:** o cliente escolhe itens de uma banca, informa nome, telefone e horário de retirada e envia, sem cadastro. O feirante vê a reserva, confirma ou recusa e avisa o cliente pelo WhatsApp. Se a rede cair no meio do envio, o cliente reenvia sem criar reserva duplicada.
- **Histórias:** US-30, US-31, US-32, US-34, US-35.
- **Migration:** 3 (reservas e a linha única de configuração com o limite padrão de 3 pendentes).
- **Embutido:** `Idempotency-Key` gerada ao abrir o formulário e reutilizada nas tentativas; reenvio automático até 3 vezes com o formulário preservado; limite de 5 por minuto e 20 por hora por IP; limite de 3 reservas pendentes por telefone e banca; campo isca; **aviso de privacidade com finalidade e prazo** no formulário (RNF-SEG-08); o feirante responde reservas pela fila já criada na S3; mensagem sugerida de WhatsApp.
- **Pronto quando:**
  1. O cliente reserva sem cadastro e recebe um código; reenviar com a mesma chave devolve **a mesma reserva** e não cria outra; mesma chave com corpo diferente é rejeitada.
  2. A quarta reserva pendente do mesmo telefone na mesma banca é recusada com mensagem clara; passar do limite de requisições devolve "tente mais tarde".
  3. Banca de associado `suspenso` não aceita reserva; horário fora do funcionamento e dia de feira inexistente são recusados com mensagem clara.
  4. O feirante confirma com a rede desligada: a ação fica "pendente de envio" e conclui ao religar; confirmar de novo não muda nada.
  5. O botão de WhatsApp da banca abre a conversa; sem número cadastrado o botão não aparece.
- **Dependências:** S2 (dias e horário de fechamento), S3 (produtos disponíveis e fila). **Q-2** deve estar respondida (WhatsApp comercial).

#### S5 — Ciclo de vida da reserva: expiração e LGPD
- **Jornada:** ao fim do dia de feira, reservas sem resposta expiram e as confirmadas não retiradas se encerram. Passados 30 dias, nome, telefone e observação do cliente desaparecem, mas o histórico da banca permanece.
- **Histórias:** US-33, US-36.
- **Embutido:** as duas rotinas agendadas (expiração a cada 5 minutos e anonimização diária em lotes); execução ao iniciar o sistema; relógio injetável nos testes; defesa na consulta (uma reserva vencida é tratada como expirada mesmo antes da rotina rodar).
- **Pronto quando** (com relógio de teste):
  1. Reserva pendente vira `expirada` depois do fechamento; confirmar uma expirada devolve "a reserva expirou".
  2. Reserva confirmada e não concluída vira `encerrada`.
  3. Reserva com mais de 30 dias perde nome, telefone e observação e mantém itens, estado e datas; com 30 dias ou menos, nada muda; rodar de novo não altera nada.
  4. Reiniciar o sistema depois do horário agendado recupera o que ficou pendente.

#### S6 — Diretoria cobra
- **Jornada:** a Diretoria configura valor padrão por box, dia de vencimento, tolerância, chave Pix e WhatsApp da associação; ajusta o valor de um box; gera as mensalidades do mês; lança taxa avulsa; dá baixa e estorna; vê quem está em dia, em atraso ou suspenso.
- **Histórias:** US-11, US-12, US-13, US-14 (S), US-15, US-16.
- **Migration:** 4 (lançamentos).
- **Embutido:** registro de **auditoria** de configuração, baixas, estornos e cancelamentos (RNF-SEG-07); geração idempotente por associado e competência.
- **Pronto quando:**
  1. Dia de vencimento fora de 1 a 28 é recusado; tolerância sem valor assume 15 dias.
  2. A mensalidade do associado é a soma dos valores dos seus boxes (padrão ou ajustado).
  3. Gerar o mesmo mês duas vezes **não duplica**; associado `suspenso` não recebe lançamento automático.
  4. Baixa registra data, forma e autor; estorno volta ao estado anterior e fica auditado; baixar duas vezes é recusado.
  5. A lista filtra por status e mostra o valor em aberto de cada associado.
- **Bloqueios:** **Q-4** (valores iniciais e comportamento sem configuração); **F-10** (valor da mensalidade e dia de vencimento reais).

#### S7 — Feirante paga e a inadimplência passa a valer
- **Jornada:** o feirante vê seus lançamentos e seu status, copia a chave Pix com um toque e toca em "Informar pagamento / Enviar no WhatsApp". Depois do vencimento, o sistema marca o associado como `inadimplente`; passada a tolerância, a banca some da vitrine e deixa de aceitar reservas, e a baixa a traz de volta.
- **Histórias:** US-17, US-18, US-19.
- **Embutido:** rotina diária de inadimplência e visibilidade (00:10, com recuperação ao iniciar); recálculo imediato na baixa, estorno, mudança de status e mudança da tolerância; "informar pagamento" pela fila.
- **Fecha os critérios adiados:** US-15 (volta a `ativo`), US-16 (filtro "pagamento informado"), US-23 e US-31 (tolerância esgotada).
- **Pronto quando:**
  1. Dentro da tolerância, o feirante vê o alerta com os dias restantes e a banca continua visível e reservável.
  2. Com a tolerância esgotada, a banca some da vitrine, o link direto responde "não encontrada" e a nova reserva é recusada; reservas já confirmadas continuam valendo.
  3. A baixa do último lançamento vencido devolve `ativo` e a banca volta.
  4. "Copiar chave Pix" confirma com "Chave copiada"; sem permissão do aparelho, mostra a chave para selecionar.
  5. "Informar pagamento" abre o WhatsApp da associação com a mensagem pronta e marca o lançamento; com a rede desligada, o aviso é enfileirado; o lançamento só vira `pago` pela baixa da Diretoria.
- **Bloqueios:** número de WhatsApp e chave Pix reais (F-10); **Q-3**.

#### S8 — Comunicados
- **Jornada:** a Diretoria publica um comunicado interno ou público, com validade opcional. O feirante lê os internos e públicos (os não lidos aparecem em destaque) e o público vê os públicos na vitrine.
- **Histórias:** US-20, US-21, US-22.
- **Migration:** 5 (comunicados e leituras).
- **Embutido:** "marcar como lido" pela fila.
- **Pronto quando:** comunicado interno **não** aparece para visitante; comunicado com validade vencida some; abrir um comunicado o marca como lido; retirar um comunicado vale na hora.
- **Pode andar em paralelo** com S5 a S7 (depende de S1, e da fila da S3 para o "lido").

#### S9 — Uma feira inteira com 4G caindo, e no ar
- **Jornada:** o feirante instala o app, usa a carteirinha, as reservas, as mensalidades e os comunicados com a conexão caindo e voltando, e nada se perde nem parece salvo sem estar. O sistema está acessível por HTTPS, com backup.
- **Histórias:** US-37, US-38 e US-39 (fecham os critérios que vinham sendo atendidos tela a tela).
- **Embutido:** cache offline de carteirinha, reservas, lançamentos e comunicados com "Atualizado em..."; tela de pendências (tentar de novo, descartar); regra de 4xx falhar na hora e de 401 pausar a fila sem perdê-la; convite de instalação; verificação sob rede lenta e intermitente; **implantação** (Docker Compose em um host, proxy HTTPS, variáveis de ambiente, usuário inicial da Diretoria); **backup diário e teste de restauração** (RNF-SEG-09); manual curto de operação da Diretoria.
- **Pronto quando:**
  1. Com rede intermitente simulada, ≥ 99% das ações em fila concluem após reconectar, sem duplicar efeito.
  2. Cada ação mostra "pendente de envio", "enviado" ou "falhou" em texto e ícone, e o 4xx falha na hora com o motivo em português simples.
  3. O app instala no celular e abre em tela cheia; conteúdo nunca visitado e sem rede mostra "Sem conexão. Tente novamente".
  4. Metas de desempenho e contraste medidas e dentro do combinado (RNF-USA, RNF-CON, RNF-PWA).
  5. Um backup é restaurado em ambiente limpo e o sistema sobe com os dados.
- **Gate de piloto (não é fatia):** teste de usabilidade com feirantes reais (RNF-USA-06), carga inicial dos associados (**Q-1**), insumos externos da F-10 prontos.
- **Bloqueios:** hospedagem e domínio definidos (F-10).

### 3.4 Migrations Flyway: como chegam, fatia a fatia

Conteúdo **integral** da seção 3.5 da Arquitetura, redistribuído pela ordem em que cada tabela é usada pela primeira vez.

| Chega com | Migration (numeração por chegada) | Conteúdo (rótulos da Arquitetura) | Primeiro consumidor |
|---|---|---|---|
| S1 | **1** | `identidade_e_associacao` (sem `configuracao_associacao`) + `auditoria` (era a V5) | Login, cadastro, histórico de status |
| S3 | **2** | `catalogo` + categorias iniciais (parte da V6) | Banca, produtos, vitrine |
| S4 | **3** | `reservas` (era a V4) + **tabela e** linha única de `configuracao_associacao` (parte da V6) | Reserva e seu limite de pendentes. A tabela só chega aqui para não prejudicar a pergunta Q-4 |
| S6 | **4** | `lancamento` (parte da V3) | Cobrança |
| S8 | **5** | `comunicado` e `comunicado_leitura` (parte da V3) | Comunicados |

**Por que não manter V1 a V6 como estão:** na ordem original, a `auditoria` (V5) chegaria depois da cobrança (V3) que já a usa, os dados iniciais (V6) chegariam depois da vitrine e da reserva que já dependem deles, e as reservas (V4) entrariam depois da cobrança (V3) mesmo sendo entregues antes. Como o Flyway rejeita versão fora de ordem, a numeração precisa seguir a **ordem de chegada**. O resultado é **5 arquivos**, e V5 e V6 deixam de existir como arquivos próprios. Nenhuma tabela, coluna ou índice muda. Essa é a **D-1**.

### 3.5 Rastreabilidade: história → fatia

| História | Fatia | História | Fatia | História | Fatia |
|---|---|---|---|---|---|
| US-01 | S1 | US-14 | S6 | US-27 | S3 |
| US-02 | S2 | US-15 | S6 (fecha em S7) | US-28 | S3 |
| US-03 | S1 | US-16 | S6 (fecha em S7) | US-29 | S3 |
| US-04 | S1 | US-17 | S7 | US-30 | S4 |
| US-05 | S1 | US-18 | S7 | US-31 | S4 (fecha em S7) |
| US-06 | S1 + S2 | US-19 | S7 | US-32 | S4 |
| **US-07** | **Fase 2** | US-20 | S8 | US-33 | S5 |
| US-08 | S2 | US-21 | S8 | US-34 | S4 |
| US-09 | S2 | US-22 | S8 | US-35 | S4 |
| US-10 | S2 | US-23 | S3 (fecha em S7) | US-36 | S5 |
| US-11 | S6 | US-24 | S3 | US-37 | S3 a S9 |
| US-12 | S6 | US-25 | S3 | US-38 | S3 a S9 |
| US-13 | S6 | US-26 | S3 | US-39 | S9 |

### 3.6 Ordem, paralelismo e insumos

```mermaid
flowchart LR
  S1 --> S2
  S1 --> S3
  S2 --> S4
  S3 --> S4
  S4 --> S5
  S2 --> S6
  S6 --> S7
  S4 --> S7
  S3 --> S7
  S1 --> S8
  S3 --> S8
  S5 --> S9
  S7 --> S9
  S8 --> S9
```

- **Uma pessoa construindo:** S1, S2, S3, S4, S5, S6, S7, S8, S9, nessa ordem.
- **Com paralelismo possível:** S2 ao lado da S3; S6 ao lado da S4 e S5; S8 ao lado de S5 a S7. Em todos os casos as migrations seguem a ordem de chegada da seção 3.4.

**Insumos de fora do código e quem os destrava**

| Insumo | Responsável | Destrava |
|---|---|---|
| Decisões D-1, D-2 | Você | S1 |
| UX (D-3) | Você, Sally | Qualidade de S1 a S9 |
| Respostas Q-2, Q-4 | Você | S4, S6 |
| Valor da mensalidade e dia de vencimento | Diretoria | S6 |
| Número de WhatsApp da associação e chave Pix | Diretoria | S7 |
| Hospedagem e domínio | Você | S9 |
| Lista de associados e resposta Q-1 | Diretoria | Piloto |
| Feirantes para o teste de usabilidade | Diretoria | Piloto |

### 3.7 Marcos

| Marco | Depois de | O que se pode mostrar |
|---|---|---|
| M1 | S2 | A Diretoria já organiza a feira e o feirante já tem carteirinha |
| M2 | S4 | Primeira reserva ponta a ponta, com a rede caindo |
| M3 | S7 | O ciclo financeiro completo, da mensalidade à inadimplência |
| M4 | S9 | Pronto para o piloto |

### 3.8 O que continua fora (Fase 2+)
Sem mudança: upload de qualquer arquivo (comprovante e fotos), pagamento online e cobrança automática, estoque, carrinho multi-banca, conta de cliente, notificações automáticas, página de acompanhamento da reserva, recuperação de PIN por SMS, modo offline completo, aplicativo nativo, relatórios financeiros e multiassociação (lista completa na seção 5 do PRD).

---

## 4. Decisões e Perguntas

> **Atualização (rodada de 2026-12-09):** **D-1, D-2 e D-3 foram aprovadas** e **Q-5 foi respondida**. **D-4** (ordem das fatias) e **D-5** (criar a árvore de tickets) **ainda não foram respondidas**: a ordem da seção 3.2 segue como proposta e nenhum ticket foi criado. O detalhe da S1 está em `docs/s1-acesso-ponta-a-ponta.md` e os tokens de UX em `docs/ux-tokens.md`. As perguntas Q-6 e Q-7 do plano da S1 também foram **respondidas** e a **S1 está fechada e pronta para implementação** (ver `docs/s1-acesso-ponta-a-ponta.md`, seção 11).

### 4.1 Decisões de mecânica (preciso do seu sim ou da sua mudança)

| # | Decisão | Minha recomendação | Por quê |
|---|---|---|---|
| **D-1** | Numeração das migrations (F-03) | **Por ordem de chegada** (5 arquivos), conteúdo da Arquitetura 3.5 intacto. Vale registrar uma nota na seção 3.5 da Arquitetura. | Manter V1 a V6 como estão obriga a mover a auditoria e os dados iniciais para antes de quem os usa, ou a entregar fora da ordem de valor. |
| **D-2** | Quando a banca é criada (F-04) | **Sob demanda**, na primeira vez que o feirante abre "Minha banca" (nome inicial = nome do associado), em vez de na criação do associado. Pede um aceno do Winston, porque muda uma frase da seção 6.3 da Arquitetura. | Antecipar a tabela `banca` para a S1 traria o catálogo inteiro cedo demais. Uma banca sem produtos nem aparece na vitrine, então o resultado para o usuário é o mesmo. |
| **D-3** | UX antes de construir (F-06) | **Uma sessão curta com a Sally (`ux-system`) antes da S1**, para fixar os tokens (toque, contraste, tipografia, estados "pendente / enviado / falhou") e os componentes base. Telas específicas ficam com cada fatia. Ela roda em conversa nova. | O PRD tem metas duras de UX, e sem tokens a S1 inventaria um padrão que as outras fatias herdam. Se você recusar, registro a recusa e a S1 define os tokens mínimos. |
| **D-4** | Ordem das fatias | A da seção 3.2: **acesso, estrutura, vitrine e fila, reserva, ciclo da reserva, cobrança, pagamento e inadimplência, comunicados, 4G e entrega**. | Prova o risco técnico primeiro (pilha, fila, reserva idempotente) e deixa a cobrança, que é interna da Diretoria, para depois do fluxo público. |
| **D-5** | Criar a árvore de tickets | Depois da sua aprovação, criar a iniciativa no `_bmad-output` com os 8 épicos em ordem de construção e as 9 fatias como histórias, cada uma com critérios verificáveis. | É o formato que o BMad usa para o Amelia construir. Não faço sem o seu sim. |

### 4.2 Perguntas abertas de produto (sem palpite meu)

| # | Pergunta | Trava |
|---|---|---|
| **Q-1** | A carga inicial de 100 a 200 associados será feita **cadastrando um a um** pela Diretoria, ou a Fase 1 precisa de importação (por exemplo, de uma planilha)? Hoje não há importação em nenhum documento, apesar de o Brief a citar como mitigação (R7). | Piloto |
| **Q-2** | O WhatsApp comercial da banca começa **vazio** ou já vem preenchido com o telefone do associado (editável)? | S4 |
| **Q-3** | Se a Diretoria reativa um associado `suspenso` que ainda tem lançamento vencido, ele volta a `inadimplente` na rotina do dia seguinte. É isso mesmo que a associação quer? | S7 |
| **Q-4** | Que valores a configuração da associação tem antes de a Diretoria preenchê-la (valor por box, dia de vencimento, chave Pix, WhatsApp)? E o que o sistema faz se a Diretoria gerar mensalidades antes de configurar o valor? | S4, S6 |
| ~~**Q-5**~~ | ~~Como o PIN inicial chega ao feirante?~~ **Respondida:** a Diretoria cadastra ou gera o PIN e o informa diretamente ao associado (presencial ou envio manual). O feirante pode trocá-lo depois pelo painel. | S1 (liberada) |
| ~~**Q-6**~~ | ~~A troca do PIN no primeiro acesso continua obrigatória?~~ **Respondida:** sim, obrigatória (PRD US-04 e Arquitetura 4.2). `PUT /auth/pin` devolve 204 e o app faz login silencioso. | S1 (liberada) |
| ~~**Q-7**~~ | ~~Pacote raiz e limite de boxes.~~ **Respondida:** pacote `br.org.associacaofeirantes`. **Não há limite numérico de boxes** no MVP (PRD RN-BOX-06). | S1 (liberada), S2, S3 |

---

## 5. Próximos passos

1. **Você responde** D-1 e D-2 (bloqueiam a S1), D-3 (recomendada), D-4 e D-5. As perguntas Q-1 a Q-5 podem esperar a fatia que cada uma trava.
2. **Opcional, recomendada:** conversa nova com a **Sally** (`ux-system`) antes de construir.
3. **Com D-5 aprovada:** eu crio a iniciativa e as fatias como tickets em `_bmad-output/`, detalho a S1 com critérios verificáveis e a entrego pronta para a **Amelia** (`bmad-build`), em conversa nova.
4. **Ajuste editorial do Brief** (F-02, 3 linhas) e **nota na Arquitetura 3.5** (D-1), quando você autorizar.

Nenhum código de aplicação foi escrito e nenhum arquivo aprovado foi alterado.
