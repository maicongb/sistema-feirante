# PRD — Sistema da Associação de Feirantes (MVP Fase 1)

| Campo | Valor |
|---|---|
| Versão | 1.2 (premissas PM aprovadas; foto da carteirinha movida para a Fase 2; PIN inicial e limite de boxes esclarecidos) |
| Autoria | John (Product Manager, BMAD Method) com decisões do patrocinador |
| Fontes | `AGENTS.md`, `docs/project-brief.md` (v1.1) e decisões da etapa de PRD |
| Próxima etapa | Arquitetura (Architect). Este documento **não** define classes, tabelas nem código. |
| Convenção | **[Confirmado]** = decidido pelo patrocinador · **[Premissa PM]** = proposta minha, a confirmar (lista consolidada na seção 6) |

---

## 1. Objetivo do Produto e Escopo Consolidado do MVP Fase 1

### 1.1 Objetivo
Dar à associação um sistema simples, usável no celular e tolerante a 4G instável que:
1. permita à **Diretoria** controlar associados, boxes, dias de feira, mensalidades e comunicados sem planilhas paralelas;
2. dê ao **Feirante** visibilidade (vitrine), rotina prática (disponibilidade, reservas) e transparência sobre sua situação na associação;
3. permita ao **Cliente** descobrir bancas e produtos e reservar ou falar com o feirante **sem cadastro**.

### 1.2 Decisões confirmadas nesta etapa [Confirmado]
| # | Decisão |
|---|---|
| D1 | Login do feirante por **telefone (WhatsApp) + senha/PIN simples**. **CPF não é coletado** no MVP (minimização LGPD). |
| D2 | Pagamento: botão **"Copiar chave Pix"** e botão **"Informar pagamento / Enviar no WhatsApp"**. **Sem upload** de imagem ou PDF no MVP; upload fica para a Fase 2. |
| D3 | Efeito do status: `ativo` (visível e apto a reservas), `inadimplente` (visível durante a tolerância, padrão **15 dias** após o vencimento, com alerta no painel), `suspenso` (banca oculta e novas reservas bloqueadas, painel do feirante continua acessível). |
| D4 | Mensalidade: valor configurável pela Diretoria (**padrão por box**, com ajuste individual) e **vencimento em dia fixo do mês**, configurável. |
| D5 | Dados do cliente na reserva (nome e telefone) mantidos por **até 30 dias**, depois **anonimizados/expurgados**. |
| D6 | (do Brief) Cadastro de associados só pela Diretoria; carteirinha digital; dias e horários de feira configuráveis; chave Pix da associação exibida no painel; reserva sem cadastro, sem pagamento online, disponibilidade binária e expiração ao fim do dia de feira; PWA com cache de leitura e fila/retentativa simples. |
| D7 | **Decisões finais do PRD:** premissas **PM-1 a PM-13 aprovadas** como padrão do MVP (inclui PM-1, PM-2, PM-4 e o preço informativo em texto livre, ex.: "R$ 15,00/kg", sem cálculo nem carrinho). A **foto da carteirinha foi movida para a Fase 2**: o MVP tem **zero upload de arquivos ou imagens** e dispensa object storage e volumes de mídia. A carteirinha mostra nome, telefone, box(es), setor e badge de status. |

### 1.3 Escopo consolidado (épicos)
| Épico | Nome | Perfil principal |
|---|---|---|
| E01 | Associados e Acesso | Diretoria, Feirante |
| E02 | Boxes, Setores e Dias de Feira | Diretoria |
| E03 | Mensalidades e Pagamento | Diretoria, Feirante |
| E04 | Comunicados | Diretoria, Feirante, Cliente |
| E05 | Vitrine Pública | Cliente |
| E06 | Banca e Produtos | Feirante |
| E07 | Reservas e Contato | Cliente, Feirante |
| E08 | PWA e Resiliência (transversal) | Todos |

---

## 2. Regras de Negócio Detalhadas

### 2.1 Associação e acesso (RN-ASS)
| ID | Regra |
|---|---|
| RN-ASS-01 | Somente a **Diretoria** cria, edita e altera o status de associados. Não há autocadastro. |
| RN-ASS-02 | Dados do associado: nome, **telefone WhatsApp (único no sistema)**, status e PIN. Não se coleta CPF. |
| RN-ASS-03 | Status possíveis: `ativo`, `inadimplente`, `suspenso`. Todo associado novo nasce `ativo`. |
| RN-ASS-04 | Um associado (titular) pode ter **um ou mais boxes**. |
| RN-ASS-05 | A mudança de status é **registrada** (quem, quando, de qual para qual). |
| RN-ASS-06 | O feirante entra com telefone + PIN. A Diretoria define o PIN inicial e redefine o PIN em caso de esquecimento (não há SMS no MVP). A Diretoria **digita ou gera** o PIN e o **informa diretamente ao associado** (presencial ou envio manual); **o sistema não envia o PIN** e o PIN gerado só é exibido uma vez. A **troca no primeiro acesso é obrigatória** e o feirante pode trocar o PIN depois, pelo painel **[Confirmado]**. **[Premissa PM]** PIN numérico de 6 dígitos. |
| RN-ASS-07 | **[Premissa PM]** Após 5 tentativas de login inválidas seguidas, bloqueio temporário de 15 minutos. |
| RN-ASS-08 | A Diretoria tem login administrativo próprio, separado do login do feirante. |
| RN-ASS-09 | A carteirinha digital mostra nome, telefone, box(es) com setor e **badge de status** atual. Para `suspenso`, mostra o status em destaque. |

### 2.2 Efeito do status do associado (RN-STA)
| Status | Vitrine pública | Novas reservas | Painel do feirante |
|---|---|---|---|
| `ativo` | Banca e produtos visíveis | Permitidas | Acesso total |
| `inadimplente` (dentro da tolerância) | Visível | Permitidas | Acesso total, com **alerta** de pendência |
| `inadimplente` (tolerância esgotada) **[Premissa PM]** | Oculta, como `suspenso` | Bloqueadas | Acesso total, com alerta |
| `suspenso` | **Oculta automaticamente** | **Bloqueadas** | Acesso para consultar pendências, comunicados e carteirinha |

| ID | Regra |
|---|---|
| RN-STA-01 | A tolerância é **configurável** pela Diretoria (padrão 15 dias corridos) e conta a partir do **vencimento da mensalidade vencida mais antiga**. |
| RN-STA-02 | **[Premissa PM]** O sistema marca o associado como `inadimplente` quando existe mensalidade ou taxa em aberto com vencimento passado, e o devolve a `ativo` quando a última pendência vencida recebe baixa. |
| RN-STA-03 | **[Premissa PM]** Só a Diretoria coloca ou retira um associado de `suspenso`. O sistema nunca suspende sozinho. |
| RN-STA-04 | **[Premissa PM]** Reservas **já confirmadas** antes da suspensão ou do fim da tolerância continuam valendo. A restrição vale para **novas** reservas. |
| RN-STA-05 | Banca oculta não é acessível nem por link direto (resposta de "não encontrada" ao público). |

### 2.3 Boxes e setores (RN-BOX)
| ID | Regra |
|---|---|
| RN-BOX-01 | Boxes têm **número único** e pertencem a um **setor**. A Diretoria gerencia setores e boxes. |
| RN-BOX-02 | O vínculo box–associado é **fixo** (sem rodízio diário). Um box tem **no máximo um associado** vinculado por vez. |
| RN-BOX-03 | Para trocar o associado de um box, a Diretoria **desvincula** e vincula de novo. O histórico de vínculo é preservado. |
| RN-BOX-04 | Um box sem associado não aparece na vitrine. |
| RN-BOX-05 | **[Premissa PM]** O associado tem **uma banca** (perfil e produtos), que reúne todos os seus boxes. A banca é criada na primeira abertura de "Minha banca" pelo feirante **[Confirmado, D-2]**. |
| RN-BOX-06 | **[Confirmado, Q-7b]** Não há **limite numérico fixo** de boxes por associado no MVP: o associado possui **um ou mais** boxes vinculados. Nenhuma trava numérica foi criada. |

### 2.4 Dias de feira (RN-DIA)
| ID | Regra |
|---|---|
| RN-DIA-01 | A Diretoria define dias da semana e horários (abertura e fechamento). Podem existir vários dias, e cada um pode ser ativado ou desativado. |
| RN-DIA-02 | O fechamento deve ser posterior à abertura (mesmo dia). |
| RN-DIA-03 | A vitrine e o fluxo de reserva sempre usam a configuração vigente. |
| RN-DIA-04 | O "fim do dia de feira" para expirar reservas é o horário de fechamento do dia. |

### 2.5 Mensalidades e pagamento (RN-MEN)
| ID | Regra |
|---|---|
| RN-MEN-01 | A Diretoria configura: **valor padrão por box**, **dia de vencimento** (1 a 28), **tolerância de inadimplência**, **chave Pix** e **número de WhatsApp da associação**. |
| RN-MEN-02 | Cada box usa o valor padrão ou um **valor individual (ajuste)**. A mensalidade do associado no mês é a **soma dos valores dos seus boxes**. **[Premissa PM]** |
| RN-MEN-03 | A Diretoria **gera as mensalidades do mês** para os associados `ativo` e `inadimplente`. A geração é **idempotente** (não duplica a competência). **[Premissa PM]** Para `suspenso`, não gera automaticamente, e a Diretoria pode fazer lançamento avulso. |
| RN-MEN-04 | A Diretoria pode lançar **taxa avulsa** (descrição, valor, vencimento) para um associado. |
| RN-MEN-05 | Estados de um lançamento: `em aberto`, `vencido` (calculado pela data), `pago` (baixa) e `cancelado`. |
| RN-MEN-06 | **Baixa manual** pela Diretoria: data de pagamento, forma (Pix, dinheiro, boleto, outro) e observação. A baixa pode ser **estornada**, e o estorno é registrado. |
| RN-MEN-07 | O feirante pode usar **"Informar pagamento"**, que abre o WhatsApp da associação com mensagem pré-preenchida (nome, box, competência, valor) e **marca o lançamento como "pagamento informado"** para a Diretoria conferir. Isso **não** dá baixa. Só a Diretoria dá baixa. |
| RN-MEN-08 | Não há upload de arquivos, gateway nem conciliação automática. |
| RN-MEN-09 | Alterações de valor, configuração e baixas são registradas (autor e data). |

### 2.6 Vitrine e catálogo (RN-VIT)
| ID | Regra |
|---|---|
| RN-VIT-01 | A vitrine é pública e **não exige login**. Só mostra bancas de associados com visibilidade permitida (RN-STA). |
| RN-VIT-02 | A banca exibe: nome, descrição, setor, número(s) do(s) box(es), contato WhatsApp comercial e produtos. A vitrine **não expõe** dados pessoais além dos necessários. |
| RN-VIT-03 | Produto: nome, categoria, descrição curta e disponibilidade `disponível` / `indisponível`. **[Premissa PM]** Preço informativo opcional (texto livre), sem cálculo nem estoque. |
| RN-VIT-04 | Produtos `indisponível` aparecem **marcados** e **não podem ser reservados**. **[Premissa PM]** |
| RN-VIT-05 | Categorias vêm de uma lista gerida pela Diretoria. **[Premissa PM]** Lista inicial: alimentos, hortifrúti, cosméticos, roupas, utilidades, outros. |
| RN-VIT-06 | Busca por texto (produto, banca) e filtro por categoria, ignorando maiúsculas e acentos. |
| RN-VIT-07 | A vitrine mostra os dias e horários vigentes da feira e os comunicados públicos. |
| RN-VIT-08 | **Zero upload no MVP:** não há foto de produto, de banca nem do associado. Nenhum arquivo ou imagem é enviado ao sistema. |

### 2.7 Reservas e contato (RN-RES)
| ID | Regra |
|---|---|
| RN-RES-01 | O cliente reserva **sem cadastro**, informando nome, telefone/WhatsApp e horário estimado de retirada. |
| RN-RES-02 | A reserva é feita **para uma banca**, com itens escolhidos entre os produtos `disponível`, mais uma observação opcional. **[Premissa PM]** Quantidade livre por item, sem controle de estoque. |
| RN-RES-03 | A reserva se refere ao **próximo dia de feira** aberto. O horário de retirada deve estar dentro do horário de funcionamento desse dia. |
| RN-RES-04 | Estados: `pendente`, `confirmada`, `recusada`, `expirada`, `concluída`, `encerrada`. |
| RN-RES-05 | O feirante **confirma ou recusa**. Depois, pode **avisar o cliente pelo WhatsApp** (mensagem pré-preenchida). Não há página de acompanhamento nem notificação automática no MVP. **[Premissa PM]** |
| RN-RES-06 | **Expiração automática:** ao fim do dia de feira, reservas `pendente` viram `expirada`, e as `confirmada` não marcadas como `concluída` viram `encerrada`. |
| RN-RES-07 | Não há pagamento online. A retirada e o pagamento acontecem na banca. |
| RN-RES-08 | **[Premissa PM]** Limite anti-abuso: no máximo **3 reservas `pendente`** por telefone e por banca, configurável. |
| RN-RES-09 | Nova reserva é bloqueada se a banca estiver oculta ou suspensa (RN-STA), se não houver dia de feira aberto, ou se não houver produto `disponível`. |
| RN-RES-10 | **Retenção (D5):** nome e telefone do cliente são mantidos por **até 30 dias** a partir da data da reserva. Depois são **anonimizados**, e itens, estado e datas permanecem para histórico da banca. |
| RN-RES-11 | **Contato rápido:** cada banca exibe um botão que abre o WhatsApp do feirante, sem criar reserva. |

---

## 3. Requisitos Funcionais: Épicos e Histórias de Usuário

Prioridade: **M** = Must (necessário para o piloto), **S** = Should (importante, adiável sem quebrar o fluxo). Critérios em formato **Dado / Quando / Então**.

### E01 — Associados e Acesso

**US-01 (M) — Cadastrar associado.** Como Diretoria, quero cadastrar um associado para que ele use o sistema.
- **Dado** que a Diretoria está logada, **quando** informa nome e telefone válidos e salva, **então** o associado é criado com status `ativo` e PIN inicial definido.
- **Dado** um telefone já cadastrado, **quando** a Diretoria salva, **então** o sistema recusa com a mensagem "Telefone já cadastrado" e nada é criado.
- **Dado** um usuário sem perfil de Diretoria, **quando** tenta criar associado, **então** o acesso é negado.

**US-02 (M) — Editar associado e alterar status.** Como Diretoria, quero editar dados e mudar o status para refletir a situação real.
- **Dado** um associado `ativo`, **quando** a Diretoria o altera para `suspenso`, **então** a banca deixa de aparecer na vitrine e novas reservas são bloqueadas na consulta seguinte.
- **Dado** qualquer mudança de status, **quando** é salva, **então** fica registrado quem alterou, quando e de qual status para qual.
- **Dado** um associado `suspenso`, **quando** a Diretoria o altera para `ativo`, **então** a banca volta a aparecer na vitrine.

**US-03 (M) — Login do feirante.** Como feirante, quero entrar com telefone e PIN.
- **Dado** telefone e PIN corretos, **quando** o feirante entra, **então** vê seu painel e a sessão permanece ativa no aparelho. **[Premissa PM]** Sessão de até 30 dias.
- **Dado** telefone ou PIN incorretos, **quando** tenta entrar, **então** vê uma mensagem genérica "Telefone ou PIN inválidos", sem indicar qual está errado.
- **Dado** 5 tentativas inválidas seguidas, **quando** tenta a sexta, **então** o login fica bloqueado por 15 minutos com mensagem clara.
- **Dado** um associado `suspenso`, **quando** entra com credenciais corretas, **então** acessa o painel (RN-STA).

**US-04 (M) — Redefinir PIN.** Como Diretoria, quero redefinir o PIN de um feirante que o esqueceu.
- **Dado** um associado cadastrado, **quando** a Diretoria define um novo PIN, **então** o PIN anterior deixa de valer e o novo é aceito no próximo login.
- **Dado** um PIN redefinido, **quando** o feirante entra pela primeira vez com ele, **então** o sistema pede que escolha um novo PIN.

**US-05 (M) — Login da Diretoria.** Como Diretoria, quero um acesso administrativo próprio.
- **Dado** credenciais administrativas válidas, **quando** a Diretoria entra, **então** acessa as telas de gestão.
- **Dado** um feirante logado, **quando** tenta abrir uma tela administrativa, **então** o acesso é negado.

**US-06 (M) — Carteirinha digital.** Como feirante, quero uma carteirinha para comprovar meu vínculo na feira.
- **Dado** um feirante logado, **quando** abre "Minha carteirinha", **então** vê nome, telefone, box(es) com setor e o **badge de status**, em **texto e cor**.
- **Dado** que a carteirinha já foi carregada antes, **quando** o feirante abre sem conexão, **então** ela é exibida do cache com a indicação "Atualizado em dd/mm hh:mm".
- **Dado** um associado `suspenso`, **quando** abre a carteirinha, **então** o status "SUSPENSO" aparece em destaque.

**US-07 — ~~Foto opcional da carteirinha~~ — movida para a Fase 2.** Numeração mantida por rastreabilidade. O MVP tem zero upload de arquivos.

### E02 — Boxes, Setores e Dias de Feira

**US-08 (M) — Gerir setores e boxes.** Como Diretoria, quero cadastrar setores e boxes numerados.
- **Dado** um novo box com número e setor, **quando** a Diretoria salva, **então** o box é criado, sem associado.
- **Dado** um número de box já existente, **quando** salva, **então** o sistema recusa por duplicidade.

**US-09 (M) — Vincular box a associado.** Como Diretoria, quero vincular boxes a associados.
- **Dado** um box livre, **quando** a Diretoria o vincula a um associado, **então** o box passa a constar na carteirinha e na banca dele.
- **Dado** um box já vinculado, **quando** a Diretoria tenta vincular a outro associado, **então** o sistema bloqueia e orienta a desvincular antes.
- **Dado** um associado com dois boxes, **quando** a Diretoria consulta, **então** vê ambos vinculados ao titular.

**US-10 (M) — Configurar dias e horários da feira.** Como Diretoria, quero configurar quando a feira funciona.
- **Dado** a tela de configuração, **quando** a Diretoria define um dia da semana com abertura e fechamento válidos, **então** a configuração é salva e passa a valer na vitrine e nas reservas.
- **Dado** fechamento igual ou anterior à abertura, **quando** salva, **então** o sistema recusa com mensagem clara.
- **Dado** um dia desativado, **quando** o cliente consulta a vitrine, **então** esse dia não é exibido.

### E03 — Mensalidades e Pagamento

**US-11 (M) — Configurar parâmetros de cobrança.** Como Diretoria, quero configurar valor, vencimento, tolerância, chave Pix e WhatsApp da associação.
- **Dado** a tela de configuração, **quando** a Diretoria informa valor padrão por box, dia de vencimento (1 a 28), tolerância em dias, chave Pix e WhatsApp e salva, **então** os valores ficam registrados e passam a valer para novos lançamentos.
- **Dado** um dia de vencimento fora de 1 a 28, **quando** salva, **então** o sistema recusa.
- **Dado** que a tolerância não foi configurada, **quando** o sistema a utiliza, **então** aplica 15 dias.

**US-12 (M) — Ajustar valor individual por box.** Como Diretoria, quero definir um valor diferente para um box específico.
- **Dado** um box vinculado, **quando** a Diretoria define um valor individual, **então** esse valor substitui o padrão nos lançamentos seguintes.
- **Dado** um valor individual removido, **quando** a Diretoria salva, **então** o box volta ao valor padrão.

**US-13 (M) — Gerar mensalidades do mês.** Como Diretoria, quero gerar as mensalidades de uma competência.
- **Dado** a competência e associados `ativo` e `inadimplente` com boxes, **quando** a Diretoria gera, **então** cria uma mensalidade por associado com a soma dos valores dos seus boxes e o vencimento configurado.
- **Dado** que a competência já foi gerada para um associado, **quando** a Diretoria gera de novo, **então** nenhuma mensalidade é duplicada.
- **Dado** um associado `suspenso`, **quando** a Diretoria gera a competência, **então** nenhuma mensalidade é criada para ele automaticamente.

**US-14 (S) — Lançar taxa avulsa.** Como Diretoria, quero lançar uma taxa fora da mensalidade.
- **Dado** um associado, **quando** a Diretoria informa descrição, valor e vencimento, **então** o lançamento é criado `em aberto`.
- **Dado** valor menor ou igual a zero, **quando** salva, **então** o sistema recusa.

**US-15 (M) — Dar baixa manual.** Como Diretoria, quero registrar o pagamento de um lançamento.
- **Dado** um lançamento `em aberto` ou `vencido`, **quando** a Diretoria informa data e forma e confirma, **então** o lançamento passa a `pago` e registra autor e data.
- **Dado** que o associado estava `inadimplente` e esse foi o último lançamento vencido, **quando** a baixa é feita, **então** o status volta a `ativo` automaticamente.
- **Dado** um lançamento `pago`, **quando** a Diretoria o estorna, **então** ele volta ao estado anterior e o estorno é registrado.

**US-16 (M) — Visão da situação para a Diretoria.** Como Diretoria, quero ver quem está em dia, em atraso ou suspenso.
- **Dado** a lista de associados, **quando** a Diretoria filtra por status ou por "pagamento informado", **então** vê apenas os que atendem ao filtro, com o valor em aberto de cada um.
- **Dado** um lançamento com "pagamento informado", **quando** a Diretoria o abre, **então** vê a indicação e pode dar a baixa.

**US-17 (M) — Feirante consulta sua situação.** Como feirante, quero ver meus lançamentos e meu status.
- **Dado** um feirante logado, **quando** abre "Mensalidades", **então** vê lançamentos `em aberto`, `vencido` e `pago` com valor e vencimento.
- **Dado** que o feirante está `inadimplente` dentro da tolerância, **quando** abre o painel, **então** vê um alerta com os dias restantes de tolerância.
- **Dado** que a tolerância esgotou, **quando** abre o painel, **então** vê um alerta informando que a banca está oculta até a regularização.

**US-18 (M) — Copiar chave Pix.** Como feirante, quero copiar a chave Pix com um toque.
- **Dado** que a chave Pix foi configurada, **quando** o feirante toca em "Copiar chave Pix", **então** a chave é copiada e aparece a confirmação "Chave copiada".
- **Dado** que o aparelho não permite copiar automaticamente, **quando** o feirante toca no botão, **então** a chave é exibida em texto selecionável.
- **Dado** que a chave Pix não foi configurada, **quando** o feirante abre a tela, **então** vê a orientação de procurar a Diretoria.

**US-19 (M) — Informar pagamento / enviar no WhatsApp.** Como feirante, quero avisar a Diretoria do meu pagamento sem enviar arquivos.
- **Dado** um lançamento `em aberto` ou `vencido`, **quando** o feirante toca em "Informar pagamento / Enviar no WhatsApp", **então** o WhatsApp da associação abre com a mensagem pré-preenchida (nome, box, competência e valor).
- **Dado** o toque acima, **quando** o sistema tem conexão, **então** o lançamento é marcado como "pagamento informado"; sem conexão, o registro entra na fila (E08) e o status "pendente de envio" fica visível.
- **Dado** um lançamento "pagamento informado", **quando** o feirante o consulta, **então** ele continua `em aberto` até a baixa da Diretoria.

### E04 — Comunicados

**US-20 (M) — Publicar comunicado.** Como Diretoria, quero publicar avisos.
- **Dado** título e texto, **quando** a Diretoria escolhe o público (interno ou público) e publica, **então** o comunicado fica disponível para esse público.
- **Dado** uma validade informada, **quando** ela passa, **então** o comunicado deixa de aparecer.
- **Dado** um comunicado publicado, **quando** a Diretoria o edita ou retira, **então** a mudança vale imediatamente.

**US-21 (M) — Ler comunicados (feirante).** Como feirante, quero ver os comunicados da associação.
- **Dado** comunicados internos e públicos vigentes, **quando** o feirante abre "Comunicados", **então** vê ambos, do mais recente ao mais antigo, com os não lidos destacados.
- **Dado** um comunicado não lido, **quando** o feirante o abre, **então** ele passa a constar como lido.
- **Dado** um comunicado **interno**, **quando** um visitante público consulta a vitrine, **então** não o vê.

**US-22 (S) — Comunicados públicos na vitrine.** Como cliente, quero ver os avisos públicos da feira.
- **Dado** um comunicado público vigente, **quando** o cliente abre a vitrine, **então** vê o aviso em destaque.

### E05 — Vitrine Pública

**US-23 (M) — Ver a vitrine.** Como cliente, quero ver as bancas da feira.
- **Dado** bancas de associados visíveis (RN-STA), **quando** o cliente abre a vitrine, **então** vê a lista de bancas com nome, setor e box.
- **Dado** a configuração da feira, **quando** o cliente abre a vitrine, **então** vê os dias e horários de funcionamento.
- **Dado** um associado `suspenso` ou com tolerância esgotada, **quando** o cliente abre a vitrine, **então** a banca não aparece.

**US-24 (M) — Buscar e filtrar.** Como cliente, quero encontrar produto, categoria ou banca.
- **Dado** o termo "tomate", **quando** o cliente busca, **então** vê as bancas e produtos que correspondem, ignorando maiúsculas e acentos.
- **Dado** a categoria "hortifrúti", **quando** o cliente filtra, **então** vê somente produtos e bancas dessa categoria.
- **Dado** uma busca sem resultado, **quando** o cliente busca, **então** vê "Nada encontrado" com sugestão de limpar o filtro.

**US-25 (M) — Ver a página da banca.** Como cliente, quero ver os produtos e o contato de uma banca.
- **Dado** uma banca visível, **quando** o cliente a abre, **então** vê descrição, setor, box(es), produtos com a disponibilidade e o botão de WhatsApp.
- **Dado** uma banca oculta, **quando** o cliente acessa o link direto, **então** vê "Banca não encontrada".
- **Dado** um produto `indisponível`, **quando** o cliente vê a banca, **então** o produto aparece marcado e sem opção de reservar.

### E06 — Banca e Produtos (Feirante)

**US-26 (M) — Editar o perfil da banca.** Como feirante, quero manter nome, descrição e contato da minha banca.
- **Dado** um feirante logado, **quando** edita nome, descrição e WhatsApp comercial e salva, **então** a vitrine passa a exibir os dados atualizados.
- **Dado** um nome em branco, **quando** salva, **então** o sistema recusa com mensagem clara.

**US-27 (M) — Gerir produtos.** Como feirante, quero cadastrar e editar meus produtos.
- **Dado** nome e categoria, **quando** o feirante salva um produto, **então** ele aparece na banca como `disponível`.
- **Dado** um produto existente, **quando** o feirante o edita ou o remove, **então** a vitrine reflete a mudança.
- **Dado** um feirante, **quando** tenta editar produto de outra banca, **então** o acesso é negado.

**US-28 (M) — Alternar disponibilidade em 1 toque.** Como feirante, quero marcar um produto como disponível ou indisponível rapidamente.
- **Dado** a lista de produtos, **quando** o feirante toca no controle de um produto, **então** o estado muda em uma única ação, com indicação visual imediata.
- **Dado** que não há conexão, **quando** o feirante alterna, **então** a mudança entra na fila com o status "pendente de envio" e é enviada ao voltar a conexão (E08).
- **Dado** a alteração concluída, **quando** o cliente consulta a vitrine, **então** vê o novo estado.

**US-29 (S) — Gerir categorias.** Como Diretoria, quero manter a lista de categorias.
- **Dado** a lista inicial, **quando** a Diretoria adiciona ou renomeia uma categoria, **então** ela fica disponível para os produtos.
- **Dado** uma categoria em uso por produtos, **quando** a Diretoria tenta excluí-la, **então** o sistema bloqueia e orienta a mover os produtos.

### E07 — Reservas e Contato

**US-30 (M) — Criar reserva.** Como cliente, quero reservar produtos de uma banca sem me cadastrar.
- **Dado** uma banca visível com produtos `disponível` e dia de feira aberto, **quando** o cliente escolhe itens, informa nome, telefone/WhatsApp e horário dentro do funcionamento e envia, **então** a reserva é criada `pendente` e o cliente vê a confirmação do envio.
- **Dado** telefone inválido ou horário fora do funcionamento, **quando** o cliente envia, **então** o sistema recusa e indica o campo.
- **Dado** que o telefone já tem 3 reservas `pendente` na banca, **quando** tenta uma nova, **então** o sistema bloqueia com mensagem clara.

**US-31 (M) — Bloquear reservas indevidas.** Como associação, quero impedir reservas em bancas não aptas.
- **Dado** uma banca de associado `suspenso` ou com tolerância esgotada, **quando** o cliente tenta reservar, **então** a reserva é recusada.
- **Dado** que não há dia de feira aberto, **quando** o cliente tenta reservar, **então** o sistema informa o próximo dia de funcionamento.
- **Dado** uma banca sem produto `disponível`, **quando** o cliente tenta reservar, **então** o botão de reserva não é oferecido.

**US-32 (M) — Responder reservas.** Como feirante, quero confirmar ou recusar reservas.
- **Dado** reservas `pendente`, **quando** o feirante abre "Reservas", **então** vê a lista com cliente, itens e horário, ordenada por horário de retirada.
- **Dado** uma reserva `pendente`, **quando** o feirante a confirma ou recusa, **então** o estado muda e fica oferecido o botão "Avisar cliente no WhatsApp" com mensagem pré-preenchida.
- **Dado** que não há conexão, **quando** o feirante confirma, **então** a ação entra na fila com status visível (E08).

**US-33 (M) — Expirar reservas automaticamente.** Como associação, quero que reservas sem resposta não fiquem abertas.
- **Dado** reservas `pendente` de um dia de feira, **quando** o horário de fechamento passa, **então** elas viram `expirada`.
- **Dado** reservas `confirmada` sem conclusão, **quando** o horário de fechamento passa, **então** elas viram `encerrada`.
- **Dado** uma reserva `expirada`, **quando** o feirante tenta confirmá-la, **então** o sistema informa que ela expirou.

**US-34 (S) — Concluir reserva.** Como feirante, quero marcar a retirada como concluída.
- **Dado** uma reserva `confirmada`, **quando** o feirante marca como retirada, **então** o estado passa a `concluída`.

**US-35 (M) — Contato rápido por WhatsApp.** Como cliente, quero falar direto com o feirante.
- **Dado** uma banca visível, **quando** o cliente toca em "Falar no WhatsApp", **então** o WhatsApp abre com o contato comercial do feirante e uma mensagem inicial com o nome da banca.
- **Dado** uma banca sem WhatsApp comercial cadastrado, **quando** o cliente abre a banca, **então** o botão não aparece.

**US-36 (M) — Anonimizar dados após 30 dias.** Como associação, quero cumprir a retenção de dados (LGPD).
- **Dado** uma reserva com mais de 30 dias, **quando** a rotina de retenção roda, **então** nome e telefone do cliente são anonimizados, e itens, estado e datas permanecem.
- **Dado** uma reserva com 30 dias ou menos, **quando** a rotina roda, **então** os dados não são alterados.
- **Dado** a anonimização concluída, **quando** o feirante abre a reserva antiga, **então** não vê nome nem telefone reais.

### E08 — PWA e Resiliência (transversal)

**US-37 (M) — Cache de leitura.** Como usuário, quero ver informações essenciais mesmo sem conexão.
- **Dado** que o usuário já visitou a vitrine, a carteirinha, as reservas e os comunicados, **quando** perde a conexão, **então** vê esses conteúdos do cache com a indicação "Atualizado em dd/mm hh:mm".
- **Dado** conteúdo nunca carregado, **quando** não há conexão, **então** vê a mensagem "Sem conexão. Tente novamente" sem erro técnico.

**US-38 (M) — Fila e retentativa de gravações.** Como feirante, quero que minhas ações não se percam com 4G instável.
- **Dado** uma ação de gravação (alternar disponibilidade, responder reserva, informar pagamento) sem conexão, **quando** o feirante a executa, **então** ela entra na fila com status **"pendente de envio"** visível.
- **Dado** ações na fila, **quando** a conexão volta, **então** o sistema as envia automaticamente com novas tentativas, e o status passa a **"enviado"**.
- **Dado** uma ação que não pôde ser enviada após as tentativas, **quando** o limite é atingido, **então** o status passa a **"falhou"**, e o feirante pode tentar de novo manualmente.
- **Dado** uma ação na fila que ficou inválida (ex.: reserva já expirada), **quando** o envio é rejeitado, **então** o feirante vê o motivo em linguagem simples.

**US-39 (S) — Instalar como app (PWA).** Como feirante, quero abrir o sistema como um app na tela inicial.
- **Dado** um navegador compatível, **quando** o feirante aceita instalar, **então** o ícone aparece na tela inicial e abre em tela cheia.

---

## 4. Requisitos Não Funcionais (RNF)

Alvos medidos em **celular de entrada** (Android com 2 a 3 GB de RAM) e em **perfil de rede "Slow 4G"** de ferramenta de teste.

### 4.1 Usabilidade mobile na feira
| ID | Requisito | Medida |
|---|---|---|
| RNF-USA-01 | Alvos de toque grandes | Botões e controles interativos com **≥ 48 × 48 px**, com espaçamento mínimo de 8 px |
| RNF-USA-02 | Uso com uma mão | Ações principais (alternar disponibilidade, responder reserva, copiar Pix, informar pagamento) na **metade inferior** da tela |
| RNF-USA-03 | Texto legível | Corpo de texto **≥ 16 px**; textos de ação **≥ 18 px** |
| RNF-USA-04 | Poucas ações por tarefa | Alternar disponibilidade: **1 toque**. Confirmar reserva: **≤ 2 toques** a partir da lista. Copiar chave Pix: **≤ 2 toques** a partir do painel |
| RNF-USA-05 | Linguagem simples | Mensagens de erro e estado em português claro, sem códigos ou jargão técnico |
| RNF-USA-06 | Teste de usabilidade | **≥ 80%** dos feirantes testados concluem "marcar produto como indisponível" sem ajuda |

### 4.2 Alto contraste e legibilidade ao ar livre
| ID | Requisito | Medida |
|---|---|---|
| RNF-CON-01 | Contraste de texto | **≥ 7:1** para texto principal e **≥ 4,5:1** para os demais, nos dois temas |
| RNF-CON-02 | Contraste de controles | **≥ 3:1** para bordas e ícones |
| RNF-CON-03 | Estado nunca só por cor | Status e disponibilidade têm também **texto e ícone** |
| RNF-CON-04 | Sem dependência de brilho | Funciona com o tema padrão sem exigir modo escuro; um tema de alto contraste é opcional |

### 4.3 PWA e cache
| ID | Requisito | Medida |
|---|---|---|
| RNF-PWA-01 | Instalável | Cumpre os critérios de instalação de PWA (manifest e service worker) |
| RNF-PWA-02 | Cache de leitura | Vitrine, carteirinha, reservas e comunicados já visitados abrem **sem conexão**, com data da última atualização |
| RNF-PWA-03 | Atualização | Com conexão, o conteúdo em cache é atualizado em segundo plano. Dados da vitrine ficam desatualizados por **no máximo 5 minutos** com conexão ativa |
| RNF-PWA-04 | Leveza | Carga inicial da vitrine **≤ 3 s (LCP)** em Slow 4G. **JS inicial ≤ 300 KB** comprimido |

### 4.4 Resiliência a 4G instável
| ID | Requisito | Medida |
|---|---|---|
| RNF-RES-01 | Fila de gravações | Ações de escrita do feirante sem conexão ficam em fila persistente no aparelho e sobrevivem ao fechamento do app |
| RNF-RES-02 | Retentativa | Reenvio automático com **espera crescente**, **≥ 5 tentativas** ao longo de **≥ 10 minutos** antes de marcar "falhou" |
| RNF-RES-03 | Feedback | Estados **pendente de envio / enviado / falhou** sempre visíveis. Nenhuma tela confirma "salvo" antes do servidor confirmar |
| RNF-RES-04 | Idempotência | Reenvio da mesma ação **não duplica** o efeito (ex.: reserva, baixa, informe de pagamento) |
| RNF-RES-05 | Confiabilidade | **≥ 99%** das ações em fila concluídas após reconexão em teste com rede intermitente |
| RNF-RES-06 | Timeout amigável | Requisições com tempo limite e mensagem clara, sem tela travada |

### 4.5 Segurança e LGPD
| ID | Requisito | Medida |
|---|---|---|
| RNF-SEG-01 | Transporte | Todo o tráfego em **HTTPS** |
| RNF-SEG-02 | Credenciais | PINs e senhas armazenados apenas como **hash com sal** (algoritmo adaptativo), nunca em texto claro |
| RNF-SEG-03 | Autorização | Acesso por perfil (Diretoria, Feirante, público). O feirante só altera dados da **própria** banca |
| RNF-SEG-04 | Anti-força-bruta | Bloqueio temporário após 5 tentativas inválidas e limite de requisições nas rotas públicas (reserva e busca) |
| RNF-SEG-05 | Minimização | **CPF não é coletado.** Cliente informa só nome, telefone e horário. A vitrine não expõe dados pessoais além do contato comercial |
| RNF-SEG-06 | Retenção | Anonimização de nome e telefone de clientes em **30 dias** (RN-RES-10), por rotina automática e verificável |
| RNF-SEG-07 | Auditoria | Registro de autor e data em mudanças de status, valores, baixas e estornos |
| RNF-SEG-08 | Aviso de privacidade | O formulário de reserva informa a finalidade e o prazo de retenção dos dados |
| RNF-SEG-09 | Cópias de segurança | Backup do banco **diário**, com teste de restauração antes do piloto |

### 4.6 Capacidade e manutenção
| ID | Requisito | Medida |
|---|---|---|
| RNF-CAP-01 | Carga do MVP | Atender **200 associados** e **picos de 100 usuários simultâneos** na vitrine, com resposta da API **≤ 1 s (p95)** nas leituras |
| RNF-CAP-02 | Simplicidade | Monolito modular, sem componentes extras sem justificativa (regra **anti-bloat** do `AGENTS.md`) |
| RNF-CAP-03 | Rastreabilidade | Nomes de entidades, endpoints e regras consistentes entre Brief, PRD, Arquitetura e código |

---

## 5. Fora de Escopo (Fase 2+)

| Item | Observação |
|---|---|
| **Upload de comprovante** (imagem/PDF) | Documentado para a Fase 2 (decisão D2). No MVP: copiar chave Pix e "Informar pagamento" por WhatsApp |
| Fotos (produtos, banca, **foto do associado na carteirinha**) e qualquer upload de arquivo | Fase 2. O MVP tem zero upload, sem object storage |
| Pagamento online, gateway, Pix dinâmico, conciliação automática | Só baixa manual |
| Cobrança automática (boleto, débito, régua por WhatsApp/SMS) | |
| Controle de estoque, quantidades, preços dinâmicos | A disponibilidade é binária |
| Carrinho multi-banca e checkout | A reserva é por banca |
| Conta de cliente, favoritos, avaliações e histórico do cliente | O cliente é anônimo |
| Página de acompanhamento da reserva e notificações automáticas (push, SMS, API oficial do WhatsApp) | O aviso ao cliente é por link de WhatsApp acionado pelo feirante |
| Recuperação de PIN por SMS ou WhatsApp automático | A Diretoria redefine o PIN |
| Autenticação com CPF, login social ou biometria | |
| Cadastro por autocadastro do associado ou aprovação em fluxo | O cadastro é só da Diretoria |
| Rodízio ou sorteio diário de boxes | |
| Modo offline completo (escrita local com sincronização complexa) | Só cache de leitura e fila simples |
| Aplicativo nativo em loja | A evolução é por PWA |
| Entrega e logística | |
| Relatórios financeiros avançados, contabilidade, emissão fiscal | |
| Multiassociação (várias associações ou feiras) | |
| Microserviços | Monolito modular |

---

## 6. Premissas do PM e Pontos para Confirmação

As decisões D1 a D7 estão fechadas. As premissas abaixo foram **aprovadas como padrão do MVP** (D7), exceto a PM-8, que foi **cortada para a Fase 2**. A tabela fica como registro de rastreabilidade.

| # | Premissa | Onde aparece | Impacto se mudar |
|---|---|---|---|
| PM-1 | Tolerância esgotada oculta a banca e bloqueia novas reservas, como `suspenso`, e o status continua `inadimplente`. | RN-STA | A decisão D3 só descreve o período de tolerância. É a premissa que mais afeta a vitrine. |
| PM-2 | O sistema marca `inadimplente` e devolve a `ativo` automaticamente. Só a Diretoria suspende e reativa. | RN-STA-02/03 | Se tudo for manual, aumenta o trabalho da Diretoria. |
| PM-3 | Reservas confirmadas antes da suspensão continuam valendo. | RN-STA-04 | |
| PM-4 | O valor mensal do associado é a soma dos valores dos seus boxes, e o ajuste individual é **por box**. Suspensos não recebem mensalidade automática. | RN-MEN-02/03 | Se o ajuste for por associado, muda o modelo de cobrança. |
| PM-5 | PIN numérico de 6 dígitos, sessão de 30 dias, bloqueio de 15 min após 5 erros. | RN-ASS-06/07, US-03 | |
| PM-6 | Uma banca por associado, reunindo todos os seus boxes. | RN-BOX-05 | Se cada box tiver banca própria, muda vitrine e produtos. |
| PM-7 | Preço informativo opcional (texto livre) no produto. | RN-VIT-03 | O Brief exclui preços dinâmicos, e este campo não calcula nada. |
| PM-8 | ~~Foto opcional na carteirinha~~ **Movida para a Fase 2.** | RN-VIT-08, US-07 | MVP com zero upload. |
| PM-9 | Reserva por banca, itens com quantidade livre e produtos indisponíveis não reserváveis. | RN-RES-02, RN-VIT-04 | |
| PM-10 | Limite de 3 reservas pendentes por telefone e por banca. | RN-RES-08 | |
| PM-11 | Aviso ao cliente só por WhatsApp acionado pelo feirante, sem página de acompanhamento. | RN-RES-05 | Se o cliente precisar ver o status sozinho, entra nova história. |
| PM-12 | Lista inicial de categorias gerida pela Diretoria. | RN-VIT-05 | |
| PM-13 | Alvos numéricos dos RNF (48 px, 7:1, 3 s, 300 KB, 100 usuários, 5 tentativas) são metas de projeto, a validar na Arquitetura e no piloto. | Seção 4 | |

### Pontos que seguem para a Arquitetura (não decididos aqui)
- Banco de dados (SQL Server ou PostgreSQL) e hospedagem.
- Estratégia técnica de fila offline, idempotência e agendamento das rotinas (expiração de reservas e retenção de 30 dias).
- Sem armazenamento de arquivos no MVP (zero upload): nada de object storage nem volumes de mídia.
- Modelo de autenticação e sessão.

---

## 7. Rastreabilidade com o Brief

| Brief (escopo) | Épicos neste PRD |
|---|---|
| A. Associados, boxes, setores, carteirinha, dias de feira | E01, E02 |
| B. Vitrine e catálogo | E05, E06 |
| C. Reserva e contato rápido | E07 |
| D. Mensalidades, Pix, comunicados | E03, E04 |
| E. Acesso e operação (PWA) | E01, E08 |
