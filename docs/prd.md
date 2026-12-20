# PRD — Sistema da Associação de Feirantes (MVP Fase 1 e Fase 2)

| Campo | Valor |
|---|---|
| Versão | 2.0 (Fase 2 aprovada em 2026-12-11: histórias US-40 a US-53, US-07 reativada, regras de arquivos RN-ARQ; ver `docs/fase-2-plano.md`). Versão 1.2: premissas PM aprovadas; foto da carteirinha movida para a Fase 2; PIN inicial e limite de boxes esclarecidos |
| Autoria | John (Product Manager, BMAD Method) com decisões do patrocinador |
| Fontes | `AGENTS.md`, `docs/project-brief.md` (v1.1), decisões da etapa de PRD e, para a Fase 2, `docs/fase-2-plano.md` (decisões DF-1 a DF-17) |
| Próxima etapa | Fase 1: concluída na `main`. Fase 2: documento de cada fatia (`docs/f2-sN-*.md`), revisado antes do código. Este documento **não** define classes, tabelas nem código. |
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
| D2 | Pagamento: botão **"Copiar chave Pix"** e botão **"Informar pagamento no WhatsApp"**. **Sem upload** de imagem ou PDF no MVP; upload fica para a Fase 2. **Fase 2:** comprovante opcional, só imagem (US-45, US-46, RN-ARQ-06), e Pix Copia e Cola com valor (US-48). Continua sem gateway e com baixa manual. |
| D3 | Efeito do status: `ativo` (visível e apto a reservas), `inadimplente` (visível durante a tolerância, padrão **15 dias** após o vencimento, com alerta no painel), `suspenso` (banca oculta e novas reservas bloqueadas, painel do feirante continua acessível). |
| D4 | Mensalidade: valor configurável pela Diretoria (**padrão por box**, com ajuste individual) e **vencimento em dia fixo do mês**, configurável. |
| D5 | Dados do cliente na reserva (nome e telefone) mantidos por **até 30 dias**, depois **anonimizados/expurgados**. |
| D6 | (do Brief) Cadastro de associados só pela Diretoria; carteirinha digital; dias e horários de feira configuráveis; chave Pix da associação exibida no painel; reserva sem cadastro, sem pagamento online, disponibilidade binária e expiração ao fim do dia de feira; PWA com cache de leitura e fila/retentativa simples. |
| D7 | **Decisões finais do PRD:** premissas **PM-1 a PM-13 aprovadas** como padrão do MVP (inclui PM-1, PM-2, PM-4 e o preço informativo em texto livre, ex.: "R$ 15,00/kg", sem cálculo nem carrinho). A **foto da carteirinha foi movida para a Fase 2**: o MVP tem **zero upload de arquivos ou imagens** e dispensa object storage e volumes de mídia. A carteirinha mostra nome, telefone, box(es), setor e badge de status. **Fase 2:** o zero upload acaba só nas finalidades da RN-ARQ-01 (fotos de produto, banca e associado, comprovante, PDF do mural e planta opcional), com arquivos guardados no próprio banco. |
| D8 | **Fase 2 [Confirmado em 2026-12-11, 21:40]:** plano `docs/fase-2-plano.md` aprovado com as recomendações das decisões **DF-1 a DF-17**: fatias F2-S1 a F2-S10 (F2-S11 só se houver planta da feira), começar sem esperar o piloto, sem notificação automática, sem conta de cliente (o cliente continua anônimo) e sem custo mensal novo. Presença, ocorrências, estoque, carrinho e gestão da banca ficam para a Fase 3. |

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
| E09 | Contas da Diretoria **(Fase 2)** | Diretoria |
| E10 | Fotos e arquivos **(Fase 2)** | Feirante, Diretoria, Cliente |
| E11 | Divulgação da banca **(Fase 2)** | Feirante, Cliente |
| E12 | Gestão financeira **(Fase 2)** | Diretoria, Feirante |
| E13 | Acompanhamento e leitura **(Fase 2)** | Cliente, Diretoria |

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
| RN-ASS-08 | A Diretoria tem login administrativo próprio, separado do login do feirante. **Fase 2:** cada pessoa da Diretoria tem a própria conta (nome, e-mail e senha), criada por outra pessoa da Diretoria (US-41). |
| RN-ASS-10 | **Fase 2.** Senha da Diretoria com **no mínimo 10 caracteres**. Conta nova entra com senha inicial e é **obrigada a trocá-la** no primeiro acesso. Trocar a senha encerra as outras sessões daquela conta. E-mail repetido é recusado. A **última conta ativa não pode ser desativada**. Conta desativada perde a sessão na hora. Criação, desativação, reativação e troca de senha ficam registradas, sem a senha. A configuração do servidor só cria a **primeira** conta. |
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
| RN-BOX-01 | Boxes têm **número único no lugar da feira** e pertencem a um **setor**, que pertence a um **lugar** (FI-S2). O nome do setor também é único no lugar. O box fica no lugar do seu setor e não muda de lugar. A Diretoria gerencia setores e boxes. |
| RN-PAR-01 | **Dias da banca (FI-S3):** cada associado tem os dias da semana em que vai à feira, cada um com data de início e, se houver, de fim (último dia em que vai). Só a Diretoria marca e encerra; encerrar guarda o histórico. Um dia não fica marcado duas vezes ao mesmo tempo. |
| RN-PAR-02 | **Não vai nesta data (FI-S3):** a Diretoria marca as datas em que o associado avisou que não vai, só de hoje em diante e só em datas em que ele vai. A falta continua paga. |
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
| RN-DIA-05 | Feira itinerante (FI-S1): cada dia da semana tem um **lugar de costume** (nome e endereço opcional). A vitrine mostra o lugar de cada dia e o link do mapa quando há endereço. |
| RN-DIA-06 | A Diretoria pode marcar uma data como **cancelada** ou **em outro lugar** (uma mudança por data, só hoje ou datas futuras, só em dia da semana com feira). A próxima feira pula a data cancelada e usa o lugar da mudança. A vitrine mostra as mudanças dos próximos 60 dias; o motivo fica só para a Diretoria. |

### 2.5 Mensalidades e pagamento (RN-MEN)
| ID | Regra |
|---|---|
| RN-MEN-01 | A Diretoria configura: **valor padrão por box**, **dia de vencimento** (1 a 28), **tolerância de inadimplência**, **chave Pix** e **número de WhatsApp da associação**. **O dia de vencimento é do mês seguinte ao da mensalidade** (usa primeiro, paga depois): com o dia 10, a mensalidade de dezembro vence em 10 de janeiro (docs/plano-cobranca-pos-paga.md, P-1). |
| RN-MEN-02 | Cada box usa o valor padrão ou um **valor individual (ajuste)**. Na regra **mensal por box** (padrão), a mensalidade do associado no mês é a **soma dos valores dos seus boxes**. **[Premissa PM]** |
| RN-MEN-02a | **Feira itinerante (FI-S5):** a Diretoria escolhe a regra da mensalidade: **mensal por box** (RN-MEN-02), **por dia de feira** (valor por feira × datas do mês em que a banca estava marcada) ou **por dia e por lugar** (cada lugar com o seu valor por feira; sem valor, usa o geral). Nas regras por dia: feira cancelada não conta; "não vai nesta data" conta; entrada ou saída no meio do mês conta só as datas marcadas; o total é o valor exato, sem arredondar (R$ 162,50 em mês de 5 quintas a R$ 32,50; mudou em 13/12/2026 a pedido do usuário); quem vai a mais de um lugar recebe uma mensalidade só, com a soma dos lugares; associado sem data no mês não recebe; associado com todos os boxes em zero segue isento. Cada mensalidade guarda **como a conta foi feita**, que a Diretoria e o feirante veem. Ao cancelar uma data de um mês já gerado, a Diretoria vê as mensalidades em aberto e as pagas daquele mês; nada muda sozinho. Detalhes em `docs/plano-feira-itinerante.md`. |
| RN-MEN-03 | A Diretoria **gera as mensalidades do mês** para os associados `ativo` e `inadimplente`. A geração é **idempotente** (não duplica a competência). **[Premissa PM]** Para `suspenso`, não gera automaticamente, e a Diretoria pode fazer lançamento avulso. **Vale o status no dia da geração:** quem é suspenso depois do fim do mês e antes da geração não recebe a mensalidade do mês que usou; a prévia lembra de lançar uma taxa (plano-cobranca-pos-paga, P-4). A geração aceita de 12 meses atrás até o mês atual (o mês que vem não). |
| RN-MEN-04 | A Diretoria pode lançar **taxa avulsa** (descrição, valor, vencimento) para um associado. |
| RN-MEN-05 | Estados de um lançamento: `em aberto`, `vencido` (calculado pela data), `pago` (baixa) e `cancelado`. |
| RN-MEN-06 | **Baixa manual** pela Diretoria: data de pagamento, forma (Pix, dinheiro, boleto, outro) e observação. A baixa pode ser **estornada**, e o estorno é registrado. |
| RN-MEN-07 | O feirante pode usar **"Informar pagamento"**, que abre o WhatsApp da associação com mensagem pré-preenchida (nome, box, competência, valor) e **marca o lançamento como "pagamento informado"** para a Diretoria conferir. Isso **não** dá baixa. Só a Diretoria dá baixa. |
| RN-MEN-08 | Não há gateway nem conciliação automática. **Fase 2:** o feirante pode anexar a imagem do comprovante ao "Informar pagamento" (RN-ARQ-06) e copiar um Pix Copia e Cola com o valor do lançamento (US-48). A baixa continua manual e só da Diretoria. |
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
| RN-VIT-07 | A vitrine mostra os dias e horários vigentes da feira e os comunicados públicos. **Feira itinerante (FI-S4):** o cliente escolhe uma das datas dos próximos 7 dias e vê só as bancas que vão nela, com o box do lugar da data; a página da banca mostra onde encontrar em cada dia. |
| RN-VIT-08 | ~~Zero upload no MVP~~ **Fase 2:** cada produto e cada banca podem ter **uma foto** (US-43, US-44, RN-ARQ). A foto do associado **nunca** aparece na vitrine. |

### 2.7 Reservas e contato (RN-RES)
| ID | Regra |
|---|---|
| RN-RES-01 | O cliente reserva **sem cadastro**, informando nome, telefone/WhatsApp e horário estimado de retirada. |
| RN-RES-02 | A reserva é feita **para uma banca**, com itens escolhidos entre os produtos `disponível`, mais uma observação opcional. **[Premissa PM]** Quantidade livre por item, sem controle de estoque. |
| RN-RES-03 | A reserva se refere ao **próximo dia de feira** aberto. O horário de retirada deve estar dentro do horário de funcionamento desse dia. **Feira itinerante (FI-S4):** a reserva vai para a próxima data **da banca** (seus dias, sem as datas em que não vai e sem feiras canceladas); banca sem dias marcados segue a próxima feira. A reserva guarda o lugar da data, e a confirmação e o acompanhamento dizem onde retirar. |
| RN-RES-04 | Estados: `pendente`, `confirmada`, `recusada`, `expirada`, `concluída`, `encerrada`. |
| RN-RES-05 | O feirante **confirma ou recusa**. Depois, pode **avisar o cliente pelo WhatsApp** (mensagem pré-preenchida). Não há página de acompanhamento nem notificação automática no MVP. **[Premissa PM]** **Fase 2:** o cliente acompanha a reserva por um link com código (US-49, feito na F2-S9, `docs/f2-s9-acompanhamento-da-reserva.md`); **o cliente continua sem notificação automática. O feirante recebe aviso de reserva nova no celular (Web Push) e som com o app aberto** (DF-14 revertida, `docs/plano-aviso-no-celular.md`). |
| RN-RES-06 | **Expiração automática:** ao fim do dia de feira, reservas `pendente` viram `expirada`, e as `confirmada` não marcadas como `concluída` viram `encerrada`. |
| RN-RES-07 | Não há pagamento online. A retirada e o pagamento acontecem na banca. |
| RN-RES-08 | **[Premissa PM]** Limite anti-abuso: no máximo **3 reservas `pendente`** por telefone e por banca, configurável. |
| RN-RES-09 | Nova reserva é bloqueada se a banca estiver oculta ou suspensa (RN-STA), se não houver dia de feira aberto, ou se não houver produto `disponível`. |
| RN-RES-10 | **Retenção (D5):** nome e telefone do cliente são mantidos por **até 30 dias** a partir da data da reserva. Depois são **anonimizados**, e itens, estado e datas permanecem para histórico da banca. |
| RN-RES-11 | **Contato rápido:** cada banca exibe um botão que abre o WhatsApp do feirante, sem criar reserva. |

### 2.8 Arquivos e fotos (RN-ARQ) — Fase 2
| ID | Regra |
|---|---|
| RN-ARQ-01 | Só estas finalidades aceitam arquivo: **foto de produto**, **foto da banca**, **foto do associado** (carteirinha), **comprovante de pagamento**, **documento do mural** e, se a associação tiver, **planta da feira**. Nenhum outro envio existe. |
| RN-ARQ-02 | **Imagens:** o celular reduz a foto antes de enviar (lado maior 1280 px, JPEG). O servidor aceita só imagem de verdade, **regrava** como JPEG novo, sem dados escondidos (como a localização da foto), e recusa o resto com mensagem simples. **Limites (F2-S3):** o celular manda até ~300 KB; o servidor aceita até **1 MB** por envio, só JPEG ou PNG, e guarda a foto grande (até 1280 px) e uma miniatura (até 320 px) para as listas. |
| RN-ARQ-03 | **Documento do mural:** só PDF (conferido pelo conteúdo, não pela extensão), até **5 MB**, enviado só pela Diretoria e sempre entregue para **baixar**, nunca aberto dentro do app. Sem antivírus no servidor. **F2-S6:** um PDF por comunicado; o servidor confere o começo (`%PDF-`) e o fim (`%%EOF`); o arquivo baixado se chama `comunicado-{id}.pdf` (o nome original não é guardado); nunca fica guardado no aparelho nem no cache. |
| RN-ARQ-04 | **Quem vê:** foto de produto e de banca são públicas enquanto a banca estiver visível (RN-STA). Foto do associado: só o próprio associado e a Diretoria, nunca por endereço público. Comprovante: só o dono do lançamento e a Diretoria. Documento do mural: quem pode ler o comunicado. |
| RN-ARQ-05 | Uma foto por produto e uma por banca; enviar outra substitui, e remover volta a "sem foto". O feirante só mexe nas fotos da própria banca. A foto do associado é posta, trocada e removida **só pela Diretoria**. **F2-S5:** uma por associado, posta na ficha (não no cadastro); a carteirinha e o aparelho recebem só a miniatura (até 320 px); fica enquanto o associado existir, também suspenso ou inadimplente; a auditoria registra quem pôs, trocou ou tirou, sem a imagem. |
| RN-ARQ-06 | **Comprovante:** opcional, só imagem, apagado automaticamente **90 dias** depois da baixa ou do cancelamento do lançamento. A baixa continua registrada depois de o comprovante ser apagado. **F2-S4:** um por lançamento; o feirante troca ou remove enquanto está em aberto; enviar também marca "pagamento informado"; o estorno mantém o comprovante e para a contagem, que recomeça na próxima baixa ou no cancelamento. |
| RN-ARQ-07 | **Rede ruim:** a foto só sobe com conexão e **não entra na fila de escrita**. Sem a confirmação do servidor, o app mostra "Foto não enviada. Tentar de novo" e nunca "salvo". Os dados de texto continuam usando a fila (E08). |
| RN-ARQ-08 | Retirar ou vencer um comunicado tira o documento dele na hora, para todos. **F2-S6:** retirar apaga o arquivo do banco; o vencido guarda o arquivo, mas ninguém baixa, nem a Diretoria (volta se a validade for estendida). |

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

**US-07 (S) — Foto na carteirinha. Fase 2 (F2-S5), reativada.** Como Diretoria, quero colocar a foto do associado na carteirinha, para identificar a pessoa na feira.
- **Dado** a ficha de um associado, **quando** a Diretoria tira ou escolhe a foto e salva, **então** a carteirinha do associado passa a mostrá-la.
- **Dado** uma carteirinha com foto já carregada, **quando** o feirante a abre sem conexão, **então** vê a foto guardada no aparelho, com "Atualizado em dd/mm hh:mm". Ao sair do app, a foto é apagada do aparelho.
- **Dado** qualquer foto de associado, **quando** alguém procura por ela na vitrine ou por endereço público, **então** não a encontra (RN-ARQ-04).
- **Dado** um feirante logado, **quando** tenta trocar a própria foto, **então** não há essa opção: só a Diretoria troca ou remove (RN-ARQ-05).
- **F2-S5:** detalhe e escolhas C-1 a C-10 em `docs/f2-s5-foto-na-carteirinha.md`. Sem foto, a carteirinha fica como antes; uma foto posta depois da última abertura com rede só aparece sem rede depois de uma abertura com rede.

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
- **Nota (revisão de UX, UX-008):** quando a tela também oferece "Copiar Pix com valor" (F2-S8), o botão da chave passa a dizer "Copiar só a chave Pix", para não confundir os dois. Sem o Pix com valor, o rótulo continua "Copiar chave Pix".
- **Dado** que o aparelho não permite copiar automaticamente, **quando** o feirante toca no botão, **então** a chave é exibida em texto selecionável.
- **Dado** que a chave Pix não foi configurada, **quando** o feirante abre a tela, **então** vê a orientação de procurar a Diretoria.

**US-19 (M) — Informar pagamento / enviar no WhatsApp.** Como feirante, quero avisar a Diretoria do meu pagamento sem enviar arquivos.
- **Dado** um lançamento `em aberto` ou `vencido`, **quando** o feirante toca em "Informar pagamento no WhatsApp", **então** o WhatsApp da associação abre com a mensagem pré-preenchida (nome, box, competência e valor).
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

## 3A. Requisitos Funcionais da Fase 2

Aprovados em 2026-12-11 (decisão D8). Cada história indica a fatia de `docs/fase-2-plano.md`. A US-07 (foto na carteirinha) foi reativada em E01. O documento de cada fatia detalha estes critérios em passos verificáveis.

### E09 — Contas da Diretoria

**US-40 (M) — Trocar a própria senha. (F2-S1)** Como pessoa da Diretoria, quero trocar a minha senha, para não depender da senha que veio da instalação.
- **Dado** a pessoa da Diretoria logada, **quando** informa a senha atual e uma nova com pelo menos 10 caracteres, **então** a nova senha passa a valer e as outras sessões dessa conta são encerradas.
- **Dado** a senha atual errada ou uma nova com menos de 10 caracteres, **quando** tenta trocar, **então** o sistema recusa com mensagem simples.
- **Dado** uma conta marcada para trocar a senha, **quando** a pessoa entra, **então** só consegue usar o sistema depois de trocar a senha.

**US-41 (M) — Gerir as contas da Diretoria. (F2-S1)** Como Diretoria, quero cadastrar e desativar as contas de outras pessoas da Diretoria, para que cada uma tenha o próprio acesso.
- **Dado** nome, e-mail e senha inicial (digitada ou gerada, mostrada uma vez), **quando** a Diretoria cria a conta, **então** a pessoa entra com ela e é obrigada a trocar a senha.
- **Dado** um e-mail já usado por outra conta, **quando** a Diretoria tenta criar a conta, **então** o sistema recusa.
- **Dado** uma conta ativa, **quando** a Diretoria a desativa, **então** a pessoa perde a sessão na hora e não consegue mais entrar; reativar devolve o acesso.
- **Dado** que só resta uma conta ativa, **quando** alguém tenta desativá-la, **então** o sistema recusa.
- **Dado** uma pessoa da Diretoria que esqueceu a senha, **quando** outra pessoa da Diretoria redefine a senha dela, **então** a senha antiga e as sessões abertas deixam de valer, a nova senha é mostrada uma vez e a troca volta a ser obrigatória no próximo acesso. (Q-2 da F2-S1, aprovada em 2026-12-11)
- **Dado** a própria conta, **quando** a pessoa tenta desativá-la, **então** o sistema recusa. (Q-3 da F2-S1)
- **Dado** qualquer dessas ações, **quando** ela termina, **então** fica registrado quem fez, quando e em qual conta, sem a senha.

### E10 — Fotos e arquivos

**US-43 (M) — Foto do produto. (F2-S3)** Como feirante, quero pôr a foto do produto, para o cliente ver o que está comprando.
- **Dado** um produto da minha banca, **quando** tiro a foto ou escolho da galeria e salvo, **então** vejo a prévia e a vitrine passa a mostrar a foto pequena na lista e maior na página da banca.
- **Dado** um arquivo que não é imagem, **quando** tento enviar, **então** o sistema recusa com mensagem simples.
- **Dado** a rede caindo durante o envio, **quando** o servidor não confirma, **então** vejo "Foto não enviada. Tentar de novo" e a foto antiga continua.
- **Dado** um produto com foto, **quando** removo a foto, **então** a vitrine volta a mostrar o produto sem foto.

**US-44 (S) — Foto da banca. (F2-S3)** Como feirante, quero pôr a foto da minha banca, para o cliente reconhecê-la na feira.
- **Dado** a minha banca, **quando** envio a foto, **então** ela aparece no topo da página da banca e no cartão da banca na vitrine.
- **Dado** uma banca oculta (RN-STA), **quando** alguém tenta abrir a foto dela pelo endereço, **então** não a encontra.

**US-45 (S) — Anexar o comprovante. (F2-S4)** Como feirante, quero anexar o print do comprovante ao informar o pagamento, para a Diretoria conferir mais rápido.
- **Dado** um lançamento `em aberto` ou `vencido`, **quando** toco em "Informar pagamento", **então** posso anexar uma imagem, e o anexo é opcional.
- **Dado** que anexei e enviei, **quando** o servidor confirma, **então** o lançamento fica "pagamento informado" com comprovante, e o WhatsApp da associação abre como antes (US-19).
- **Dado** que estou sem conexão, **quando** informo o pagamento, **então** a informação entra na fila como na US-19 e o comprovante pode ser anexado depois, com conexão.
- **Dado** a tela de anexo, **quando** a abro, **então** vejo para que serve o comprovante e por quanto tempo fica guardado.

**US-46 (S) — Conferir o comprovante. (F2-S4)** Como Diretoria, quero ver o comprovante antes de dar a baixa.
- **Dado** um lançamento com comprovante, **quando** o abro, **então** vejo a imagem ampliada ao lado do botão de baixa.
- **Dado** um comprovante, **quando** alguém que não é o dono do lançamento nem a Diretoria tenta abri-lo, **então** o acesso é negado.
- **Dado** 90 dias depois da baixa ou do cancelamento, **quando** a rotina diária roda, **então** o comprovante é apagado e a baixa continua registrada.

**US-47 (S) — Documento no mural. (F2-S6)** Como Diretoria, quero anexar um PDF a um comunicado, como a ata ou o regulamento.
- **Dado** um comunicado, **quando** a Diretoria anexa um PDF de até 5 MB e publica, **então** quem pode ler o comunicado vê "Baixar documento" e baixa o arquivo.
- **Dado** um arquivo que não é PDF ou que passa de 5 MB, **quando** a Diretoria tenta anexar, **então** o sistema recusa com mensagem simples.
- **Dado** um comunicado interno, **quando** um visitante tenta baixar o documento, **então** o acesso é negado.
- **Dado** um comunicado retirado ou vencido, **quando** alguém tenta baixar o documento, **então** não o encontra.
- **F2-S6:** detalhe e escolhas C-1 a C-12 em `docs/f2-s6-documentos-no-mural.md`. Baixar não marca o comunicado como lido; sem internet, o app avisa que é preciso internet para baixar.

**US-53 (C, opcional) — Planta da feira. (F2-S11)** Como cliente, quero ver a planta da feira com os setores, para achar as bancas.
- **Dado** que a Diretoria enviou a imagem da planta, **quando** o cliente abre a aba "Mapa" da vitrine, **então** vê a planta e a lista de setores ao lado.
- **Dado** que não há planta enviada, **quando** o cliente abre a vitrine, **então** a aba "Mapa" não aparece.

### E11 — Divulgação da banca

**US-42 (M) — Cartaz da banca com QR Code. (F2-S2)** Como feirante, quero imprimir um cartaz com QR Code, para o cliente abrir minha banca no celular.
- **Dado** a minha banca, **quando** abro "Cartaz da banca", **então** vejo uma folha com nome da banca, setor, box, endereço curto e o QR Code, pronta para imprimir ou salvar em PDF pelo navegador.
- **Dado** o cartaz impresso, **quando** alguém lê o QR com o celular, **então** abre a página da banca.
- **Dado** uma banca oculta (RN-STA), **quando** alguém lê o QR, **então** vê "Banca não encontrada", e o cartaz avisa isso em letra pequena.
- **Dado** a Diretoria, **quando** abre o cartaz de uma banca ou de todas, **então** consegue imprimir.

### E12 — Gestão financeira

**US-48 (S) — Pix Copia e Cola com valor. (F2-S8)** Como feirante, quero copiar um Pix que já vem com o valor do lançamento, para não digitar o valor no banco.
- **Dado** que a Diretoria configurou chave Pix, nome do recebedor e cidade, **quando** toco em "Copiar Pix com valor" num lançamento, **então** o código é copiado e o app do banco abre o pagamento com o valor e o identificador do lançamento.
- **Dado** que nome do recebedor ou cidade não foram configurados, **quando** abro a tela, **então** só aparece o "Copiar chave Pix" (US-18).
- **Dado** um Pix pago, **quando** a Diretoria abre o lançamento, **então** ele continua aguardando a baixa manual: o sistema não sabe se o Pix foi pago.

**US-50 (S) — Resumo do mês. (F2-S7)** Como Diretoria, quero ver o resumo financeiro do mês, para prestar contas à associação.
- **Dado** uma competência, **quando** abro "Resumo do mês", **então** vejo previsto, recebido, em aberto, recebido por forma de pagamento, inadimplentes e suspensos.
- **Dado** lançamentos com baixas e estornos, **quando** comparo o resumo com a lista de lançamentos, **então** os totais batem.

**US-51 (S) — Planilha para o contador. (F2-S7)** Como Diretoria, quero baixar os lançamentos do mês numa planilha.
- **Dado** uma competência, **quando** toco em "Baixar planilha", **então** recebo um CSV que abre no Excel e no Google Planilhas com os acentos certos.
- **Dado** o CSV, **quando** o abro, **então** vejo nome, box, competência, valor, estado, data e forma da baixa, e **não** vejo telefone.
- **F2-S7:** detalhe e escolhas C-1 a C-12 em `docs/f2-s7-relatorio-financeiro-simples.md`. O mês é o das mensalidades daquela competência e das taxas que vencem nele; inadimplentes e suspensos são os de hoje; o download fica na auditoria.

### E13 — Acompanhamento e leitura

**US-49 (S) — Acompanhar a reserva. (F2-S9)** Como cliente, quero ver se a minha reserva foi confirmada sem depender do WhatsApp.
- **Dado** uma reserva criada, **quando** vejo a confirmação, **então** recebo o link `/reserva/CODIGO`.
- **Dado** o link, **quando** o abro, **então** vejo o estado (pendente, confirmada, recusada, expirada, concluída ou encerrada), a banca, os itens e o horário, **sem** nome nem telefone.
- **Dado** muitos códigos tentados em sequência, **quando** passam do limite de requisições, **então** o sistema bloqueia por um tempo.
- **Dado** uma reserva já anonimizada (RN-RES-10), **quando** abro o link, **então** vejo "Reserva não encontrada".
- **Dado** a rede ruim, **quando** abro o link já visitado, **então** vejo o último estado guardado com "Atualizado em dd/mm hh:mm".
- **Detalhe (F2-S9):** `docs/f2-s9-acompanhamento-da-reserva.md`. O link funciona até 30 dias depois da reserva; a página não atualiza sozinha (botão "Atualizar") e não permite cancelar.

**US-52 (S) — Quem leu o comunicado. (F2-S10)** Como Diretoria, quero ver quem ainda não leu um comunicado interno, para chamar essas pessoas.
- **Dado** um comunicado interno, **quando** o abro, **então** vejo "lido por X de Y" e a lista de quem não leu, com o botão de WhatsApp de cada um.
- **Dado** o painel, **quando** o leio, **então** ele diz que "lido" quer dizer que a pessoa abriu o comunicado.
- **Dado** um feirante, **quando** abre o comunicado, **então** não vê o painel.
- **Detalhe (F2-S10):** `docs/f2-s10-painel-de-leitura.md`. Y é o total de associados cadastrados, qualquer status, como na lista de comunicados; o painel só existe para comunicados internos; o botão abre o WhatsApp com uma mensagem pronta e o sistema não envia nada nem guarda quem foi chamado.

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
| RNF-PWA-04 | Leveza | Carga inicial da vitrine **≤ 3 s (LCP)** em Slow 4G. **JS inicial ≤ 300 KB** comprimido. **Fase 2:** vale também com 50 produtos com foto; fotos carregadas sob demanda e funções pesadas (QR Code, envio de foto) fora do JS inicial |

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
| RNF-SEG-09 | Cópias de segurança | Backup do banco **diário**, com teste de restauração antes do piloto. **Fase 2:** os arquivos ficam no banco e entram no mesmo backup e no mesmo teste de restauração |
| RNF-SEG-10 | Arquivos (Fase 2) | Só as finalidades da RN-ARQ-01, com tipo conferido pelo conteúdo e limite de tamanho no servidor e no proxy. Imagens regravadas sem metadados. Comprovante apagado em **90 dias** (RN-ARQ-06) por rotina automática e verificável. CSV financeiro sem telefone |

### 4.6 Capacidade e manutenção
| ID | Requisito | Medida |
|---|---|---|
| RNF-CAP-01 | Carga do MVP | Atender **200 associados** e **picos de 100 usuários simultâneos** na vitrine, com resposta da API **≤ 1 s (p95)** nas leituras |
| RNF-CAP-02 | Simplicidade | Monolito modular, sem componentes extras sem justificativa (regra **anti-bloat** do `AGENTS.md`) |
| RNF-CAP-03 | Rastreabilidade | Nomes de entidades, endpoints e regras consistentes entre Brief, PRD, Arquitetura e código |

---

## 5. Fora de Escopo

### 5.1 O que saiu do "fora" e entrou na Fase 2 (D8)

| Item | Onde está agora |
|---|---|
| Upload de comprovante (só imagem) | US-45, US-46, RN-ARQ-06 (F2-S4) |
| Fotos de produto, banca e associado | US-43, US-44, US-07, RN-ARQ (F2-S3, F2-S5) |
| Página de acompanhamento da reserva (sem notificação) | US-49 (F2-S9) |
| Pix Copia e Cola com valor (sem gateway, baixa manual) | US-48 (F2-S8) |
| Relatório financeiro simples (resumo e CSV) | US-50, US-51 (F2-S7) |
| Contas individuais da Diretoria | US-40, US-41 (F2-S1) |

### 5.2 Continua fora (Fase 3 ou depois)

A tabela abaixo é a lista original do MVP. Os itens riscados entraram na Fase 2 (5.1). O que destravaria cada item restante está em `docs/fase-2-plano.md`, seção 5.

| Item | Observação |
|---|---|
| ~~**Upload de comprovante** (imagem/PDF)~~ | **Fase 2:** só imagem (US-45). PDF de comprovante continua fora |
| ~~Fotos (produtos, banca, foto do associado na carteirinha)~~ e qualquer upload de arquivo | **Fase 2:** só as finalidades da RN-ARQ-01, guardadas no banco. Qualquer outro upload continua fora, e não há object storage |
| Pagamento online, gateway, Pix dinâmico, conciliação automática | Só baixa manual. O Pix Copia e Cola com valor (US-48) não é Pix dinâmico: é um código estático montado pelo sistema e não confirma pagamento |
| Cobrança automática (boleto, débito, régua por WhatsApp/SMS) | |
| Controle de estoque, quantidades, preços dinâmicos | A disponibilidade é binária |
| Carrinho multi-banca e checkout | A reserva é por banca |
| Conta de cliente, favoritos e avaliações ~~e histórico do cliente~~ | O cliente é anônimo. **Histórico no aparelho (19/12/2026):** a lista "Minhas reservas" no próprio celular do cliente entrou, sem conta e sem dado novo no servidor (`docs/plano-historico-do-cliente.md`); a conta de cliente continua fora (DF-16) |
| ~~Página de acompanhamento da reserva~~ e notificações automáticas (push, SMS, API oficial do WhatsApp) | **Fase 2:** página por código (US-49). Notificação automática **ao cliente** continua fora; ao feirante entrou (DF-14 revertida, `docs/plano-aviso-no-celular.md`) |
| Recuperação de PIN por SMS ou WhatsApp automático | A Diretoria redefine o PIN |
| Autenticação com CPF, login social ou biometria | |
| Cadastro por autocadastro do associado ou aprovação em fluxo | O cadastro é só da Diretoria |
| Rodízio ou sorteio diário de boxes | |
| Modo offline completo (escrita local com sincronização complexa) | Só cache de leitura e fila simples |
| Aplicativo nativo em loja | A evolução é por PWA |
| Entrega e logística | |
| Relatórios financeiros avançados, contabilidade, emissão fiscal | **Fase 2:** só o resumo do mês e o CSV (US-50, US-51) |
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
| PM-7 | Preço informativo opcional (texto livre) no produto. | RN-VIT-03 | O Brief exclui preços dinâmicos, e este campo não calcula nada. **Mudou em 14/12/2026:** a pedido do usuário, o produto também pode ter preço em número com unidade, e a reserva soma (`docs/pix-da-banca.md`, seção 11). O texto livre continua. |
| PM-8 | ~~Foto opcional na carteirinha~~ **Movida para a Fase 2 e reativada** (US-07, F2-S5): só a Diretoria põe a foto. | RN-VIT-08, US-07 | MVP com zero upload. |
| PM-9 | Reserva por banca, itens com quantidade livre e produtos indisponíveis não reserváveis. | RN-RES-02, RN-VIT-04 | **Mudou em 14/12/2026:** em produto com preço em número, a quantidade é em número na unidade do preço (`docs/pix-da-banca.md`, seção 11). |
| PM-10 | Limite de 3 reservas pendentes por telefone e por banca. | RN-RES-08 | |
| PM-11 | Aviso ao cliente só por WhatsApp acionado pelo feirante. ~~Sem página de acompanhamento.~~ **Fase 2 (DF-12):** página por código (US-49, feita na F2-S9), ainda sem aviso automático. | RN-RES-05 | Entrou a nova história US-49. |
| PM-12 | Lista inicial de categorias gerida pela Diretoria. | RN-VIT-05 | |
| PM-13 | Alvos numéricos dos RNF (48 px, 7:1, 3 s, 300 KB, 100 usuários, 5 tentativas) são metas de projeto, a validar na Arquitetura e no piloto. | Seção 4 | |

### Pontos que seguem para a Arquitetura (não decididos aqui)
- Banco de dados (SQL Server ou PostgreSQL) e hospedagem.
- Estratégia técnica de fila offline, idempotência e agendamento das rotinas (expiração de reservas e retenção de 30 dias).
- Sem armazenamento de arquivos no MVP (zero upload): nada de object storage nem volumes de mídia. **Fase 2:** arquivos no PostgreSQL (DF-5, ADR-16 da Arquitetura).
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
| Fase 2 (`docs/fase-2-plano.md`, D8) | E09 a E13 e US-07 |
