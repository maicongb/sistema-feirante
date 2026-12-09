# Project Brief — Sistema da Associação de Feirantes (MVP Fase 1)

| Campo | Valor |
|---|---|
| Versão | 1.1 (decisões da seção 5.2 incorporadas; ver `docs/prd.md`) |
| Autoria | Mary (Analyst, BMAD Method) com validação do patrocinador do projeto |
| Fontes | `AGENTS.md`, respostas do patrocinador na descoberta inicial |
| Convenção | **[Confirmado]** = decidido pelo patrocinador · **[Premissa]** = assumido, ainda não verificado com a associação |

---

## 1. Visão Geral e Problema Resolvido

### Visão
Um sistema simples, usável no celular, que aproxima três públicos: a **Diretoria** da associação, os **feirantes associados** e os **clientes finais** da feira. A Diretoria ganha controle administrativo, o feirante ganha visibilidade e rotina prática, e o cliente consegue descobrir bancas e produtos e reservar sem fricção.

### Problema
> Os problemas abaixo vêm do contexto descrito no `AGENTS.md` e **não foram medidos**. Devem ser validados com a Diretoria antes do PRD (ver seção 5.2).

- **Gestão administrativa dispersa [Premissa]:** cadastro de associados, atribuição de boxes, mensalidades e avisos tendem a viver em planilhas, cadernos e grupos de mensagens, sem visão única de quem está em dia.
- **Baixa visibilidade dos feirantes [Premissa]:** o cliente não sabe de antemão quem vende o quê, em qual setor ou box, nem em que dias e horários a feira funciona.
- **Reserva informal [Premissa]:** encomendas e pedidos de retirada acontecem por conversas soltas, sem registro nem confirmação clara.
- **Comunicação com associados [Premissa]:** comunicados importantes se perdem em canais informais.

### Resultado esperado do MVP
Substituir o controle manual essencial por um fluxo digital mínimo e confiável, **sem exigir alta afinidade tecnológica** dos feirantes e **sem depender de conexão estável**.

---

## 2. Perfis de Usuário e Necessidades Principais

### 2.1 Diretoria / Administração
Opera principalmente em computador ou tablet, com acesso também pelo celular.

| Necessidade | Descrição |
|---|---|
| Gerir associados | Cadastrar, editar e alterar o status (`ativo`, `inadimplente`, `suspenso`). Só a Diretoria cria associados. |
| Gerir boxes e setores | Cadastrar boxes numerados, agrupá-los em setores e vinculá-los a um associado. |
| Configurar a feira | Definir dias e horários de funcionamento, sem alterar código. |
| Lançar cobranças | Lançar a mensalidade por box ou por associado e dar baixa manual. |
| Confirmar pagamentos | Receber o aviso de pagamento do feirante (via WhatsApp) e dar a baixa. |
| Comunicar | Publicar comunicados internos (só associados) e públicos. |
| Ter visão de situação | Ver rapidamente quem está em dia, em atraso ou suspenso. |

### 2.2 Feirante (Associado)
Opera no **celular, com pressa e com uma mão**, muitas vezes ao ar livre.

| Necessidade | Descrição |
|---|---|
| Manter a banca | Editar perfil e descrição da banca e cadastrar produtos. |
| Marcar disponibilidade | Alternar cada produto entre `disponível` e `indisponível` com um toque. |
| Atender reservas | Ver pedidos recebidos, confirmar ou recusar e contatar o cliente por WhatsApp. |
| Consultar sua situação | Ver status na associação, mensalidades e histórico. |
| Pagar com facilidade | Ver a chave Pix da associação, copiá-la com um toque e informar o pagamento pelo WhatsApp. |
| Ler comunicados | Receber avisos da associação no painel. |
| Comprovar vínculo | Exibir a **carteirinha digital** para conferência rápida na feira. |

### 2.3 Cliente Final
Acessa sem cadastro, pelo celular.

| Necessidade | Descrição |
|---|---|
| Descobrir | Navegar pela vitrine e buscar por produto, categoria ou banca. |
| Localizar | Saber onde fica a banca (setor e box) e quando a feira abre. |
| Reservar | Reservar informando só nome, telefone/WhatsApp e horário estimado de retirada. |
| Falar com o feirante | Chamar direto no WhatsApp. |

---

## 3. Escopo do MVP Fase 1

### 3.1 Incluído

**A. Associados, boxes e setores (Diretoria)**
- Cadastro e gestão de associados. Cadastro **exclusivo da Diretoria**.
- Status do associado: `ativo`, `inadimplente`, `suspenso`.
- Titular com **um ou mais boxes**.
- Cadastro de boxes **numerados**, agrupados por **setor**, com vínculo fixo a um associado e **sem rodízio diário** [Confirmado].
- **Dias e horários de funcionamento da feira configuráveis** pela Diretoria [Confirmado].
- **Carteirinha digital simples** [Confirmado]: tela com nome, telefone, box(es), setor e badge de status (foto movida para a Fase 2), para conferência rápida na feira.

**B. Vitrine / catálogo público**
- Página pública da feira com bancas e produtos.
- Busca e filtro por **produto, categoria e banca**.
- Exibição de setor e box da banca e dos dias e horários da feira.
- Gestão de produtos e disponibilidade binária (`disponível` / `indisponível`) pelo feirante.

**C. Reserva / contato rápido**
- Cliente **sem cadastro obrigatório**: informa nome, telefone/WhatsApp e horário estimado de retirada [Confirmado].
- **Sem pagamento online** [Confirmado].
- O feirante confirma ou recusa a reserva.
- Botão de **contato direto no WhatsApp** [Confirmado].
- **Expiração automática** de reservas não confirmadas após o encerramento do dia de feira [Confirmado].
- Retirada presencial na banca.

**D. Mensalidades, taxas e comunicados**
- A Diretoria lança a mensalidade **por box ou por associado** e dá **baixa manual** [Confirmado].
- **Sem gateway de pagamento** [Confirmado].
- Cadastro da **chave Pix da associação**, exibida no painel do feirante com botão **"Copiar chave Pix"** [Confirmado].
- O feirante usa **"Informar pagamento / Enviar no WhatsApp"** e a Diretoria confirma a baixa. **Sem upload de arquivo no MVP** (fica para a Fase 2) [Confirmado].
- Visão de situação e histórico para o feirante.
- Comunicados **internos** (só associados) e **públicos**.

**E. Acesso e operação**
- Feirante: login simples por **telefone (WhatsApp) + senha/PIN simples**, sem coleta de CPF no MVP [Confirmado].
- Diretoria: login administrativo separado [Confirmado].
- Cliente: acesso público, sem login.
- **PWA** com cache de leitura e **fila/retentativa simples** para ações de gravação [Confirmado].

### 3.2 Excluído explicitamente (não antecipar, conforme `AGENTS.md`)

- Pagamento online de qualquer tipo (gateway, cartão, Pix dinâmico, conciliação automática).
- Upload de comprovante (imagem/PDF): Fase 2.
- Cobrança automática (boleto, débito, régua de cobrança por WhatsApp ou SMS).
- Controle de estoque, quantidades ou preços dinâmicos. A disponibilidade é só binária.
- Carrinho de compras multi-banca e checkout.
- Entrega, logística ou frete.
- Cadastro obrigatório ou conta de cliente final, com avaliações, favoritos ou histórico.
- Rodízio ou sorteio diário de boxes.
- Modo offline completo, com escrita local e sincronização complexa. O MVP tem apenas cache de leitura e retentativa simples.
- Aplicativo nativo em loja (a evolução prevista é PWA).
- Relatórios financeiros avançados, contabilidade e emissão fiscal.
- Notificações push e integrações automatizadas com WhatsApp (API oficial). O MVP usa apenas o link de contato direto.
- Multiassociação (várias associações ou feiras no mesmo sistema).
- Microserviços. A arquitetura é de **monolito modular**.

---

## 4. Requisitos Não Funcionais Críticos

### 4.1 UX de campo (feirante)
- **Mobile-first**, pensado para uso **com uma mão**: ações principais ao alcance do polegar.
- **Botões grandes** (alvo de toque confortável), textos curtos e diretos, uma tarefa principal por tela.
- **Alto contraste** para leitura ao ar livre sob sol forte, sem depender só de cor para indicar estado (usar também texto e ícone).
- Linguagem simples, sem jargão técnico, para atender feirantes de **baixa afinidade tecnológica**.
- Tarefas frequentes (marcar produto indisponível, confirmar reserva) em **poucos toques**.
- Carteirinha digital abre rápido e legível sem navegação complexa.

### 4.2 Conectividade
- Conexão móvel **4G pode oscilar ou cair** durante o expediente.
- PWA com **cache de leitura** (vitrine, carteirinha, reservas recentes e comunicados).
- **Fila e retentativa simples** para ações de gravação, com **feedback claro** de "pendente / enviado / falhou". O usuário nunca pode achar que salvou quando não salvou.
- Páginas e imagens leves, para carregar bem em rede lenta.

### 4.3 Simplicidade operacional
- **Simplicidade supera complexidade técnica** no MVP.
- Stack definida: **Java + Spring Boot** (API REST), **Angular** (mobile-first, preparado para PWA), banco relacional (**SQL Server ou PostgreSQL**, ainda a decidir na etapa de Arquitetura).
- Monolito modular, sem bibliotecas ou camadas extras sem justificativa direta para o MVP (regra **anti-bloat**).

### 4.4 Segurança e dados pessoais
- Dados pessoais de associados (telefone; **CPF e foto não são coletados no MVP**) e de clientes (nome e telefone) exigem tratamento conforme a **LGPD**: coleta mínima, acesso por perfil e senhas armazenadas com hash.
- O cadastro e a edição de associados são restritos à Diretoria.
- Não há upload de comprovantes no MVP (Fase 2).
- A vitrine pública **não deve expor** dados pessoais além dos necessários (por exemplo, nome da banca e do contato comercial).

### 4.5 Rastreabilidade
- Nomes de entidades, endpoints e regras devem permanecer **consistentes** entre este Brief, o PRD, a Arquitetura e o código.

---

## 5. Riscos, Premissas e Métricas de Sucesso

### 5.1 Premissas
Ainda **não verificadas** com a associação, salvo as marcadas como confirmadas na seção 3.

| # | Premissa | Impacto se falsa |
|---|---|---|
| P1 | A associação tem entre 100 e 200 associados. | Dimensionamento e esforço de cadastro inicial. |
| P2 | A feira acontece em dias fixos, configuráveis pela Diretoria. | Modelo de dias e horários. |
| P3 | O vínculo box–associado é fixo e não há rodízio diário. | Modelo de boxes. |
| P4 | A mensalidade é cobrada **por box ou por associado**, com valor definido pela Diretoria. | Modelo de cobrança. É preciso decidir se o valor é único ou varia por setor. |
| P5 | Pagamentos acontecem por Pix, dinheiro ou boleto **fora do sistema**. | Fluxo de baixa manual. |
| P6 | A maior parte dos feirantes tem smartphone com WhatsApp e acesso 4G. | Adoção. |
| P7 | A Diretoria tem pessoa(s) disposta(s) a operar o cadastro e as baixas. | Qualidade dos dados. |
| P8 | O cliente aceita reservar apenas com nome, telefone e horário, sem confirmação de identidade. | Risco de reservas falsas (ver R4). |

### 5.2 Pontos em aberto (para o PRD)
> **Atualização v1.1:** os itens de mensalidade, prazo de tolerância e efeito dos status, retenção de dados de reserva e comprovante foram fechados em `docs/prd.md` (seções 1.2 e 2). Permanecem em aberto os demais.

- Valor e regra de cálculo da mensalidade (por box, por associado ou ambos), com ou sem variação por setor.
- Prazo de vencimento e critério para mudar o status de `ativo` para `inadimplente` e `suspenso`, e o efeito prático do `suspenso` (some da vitrine? perde a carteirinha?).
- Catálogo inicial de **categorias** de produto (alimentos, hortifrúti, cosméticos, roupas, utilidades e outros, conforme `AGENTS.md`) e quem as mantém.
- Janela de **horário de retirada** permitido na reserva e limite de reservas abertas por cliente ou por produto.
- Política de retenção de dados de clientes (reservas antigas) e de comprovantes anexados.
- Escolha do banco (**SQL Server ou PostgreSQL**) e do local de hospedagem. Isso é decisão da fase de Arquitetura.

### 5.3 Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | **Baixa adoção** pelos feirantes (afinidade tecnológica) | Alta | Alto | UI mínima, botões grandes, treinamento presencial curto, Diretoria como multiplicadora, cadastro assistido. |
| R2 | **Falha de conexão** causa perda ou dúvida sobre ações gravadas | Média | Alto | Fila/retentativa com status visível; cache de leitura. |
| R3 | **Dados desatualizados na vitrine** (produto "disponível" já esgotado) | Alta | Médio | Ação de 1 toque para alternar disponibilidade; mostrar "atualizado há X" na banca. |
| R4 | **Reservas falsas ou não retiradas** | Média | Médio | Confirmação pelo feirante, expiração automática, contato via WhatsApp. |
| R5 | **Escopo cresce** (pagamento online, estoque, entrega) | Média | Alto | Lista de exclusões (seção 3.2) como referência e regra de não antecipar fases futuras. |
| R6 | **LGPD / exposição de dados** (telefones de associados e clientes) | Média | Alto | Coleta mínima, acesso por perfil, vitrine sem dados pessoais, senha com hash. |
| R7 | **Sobrecarga operacional da Diretoria** (cadastro, baixas, conferência de comprovantes) | Média | Médio | Fluxos curtos, lista de pendências priorizada, importação inicial simples. |
| R8 | ~~Upload de comprovantes~~ **Eliminado:** movido para a Fase 2 (decisão do PRD) | — | — | — |

### 5.4 Métricas de Sucesso do MVP
Os alvos abaixo são **propostos** e devem ser validados e calibrados com a Diretoria. Não há linha de base medida.

| Área | Métrica | Alvo proposto |
|---|---|---|
| Cadastro | % de associados ativos cadastrados no sistema | ≥ 90% até o fim do piloto |
| Adoção (feirante) | % de feirantes que acessaram o sistema ao menos 1 vez por semana | ≥ 60% |
| Vitrine | % de bancas com perfil e ao menos 1 produto cadastrado | ≥ 70% |
| Cobrança | % de mensalidades com baixa registrada no sistema (não em planilha) | ≥ 90% |
| Cobrança | Pagamentos informados pelo botão "Informar pagamento" entre os pagamentos via Pix | ≥ 50% |
| Reserva | Número de reservas criadas por feira | Tendência crescente, com piso a definir após as 4 primeiras feiras |
| Reserva | % de reservas respondidas (confirmadas ou recusadas) antes de expirar | ≥ 70% |
| Comunicação | % de associados que visualizaram os comunicados | ≥ 70% |
| Usabilidade | Feirante conclui "marcar produto como indisponível" sem ajuda | ≥ 80% dos testados, em até 3 toques |
| Confiabilidade | Ações de gravação concluídas após retentativa em rede instável | ≥ 99% |

### 5.5 Critério de conclusão do MVP
O MVP está pronto para piloto quando a Diretoria consegue, **sem planilhas paralelas**, cadastrar associados e boxes, lançar e baixar mensalidades, publicar comunicados e configurar a feira. Além disso, um feirante precisa conseguir, só com o celular e sob 4G instável, mostrar a carteirinha, atualizar a disponibilidade, responder a uma reserva e informar um pagamento, e um cliente precisa conseguir encontrar uma banca e reservar sem cadastro.

---

## 6. Próximos Passos Sugeridos
1. Validar a seção 5.2 e as premissas P1 a P8 com a Diretoria.
2. Gerar o **PRD** (agente PM) a partir deste Brief.
3. Definir a **Arquitetura** (agente Architect), incluindo a escolha do banco e a estratégia de PWA, fila de gravações e armazenamento de comprovantes.
4. Desenhar a **UX** (agente UX Designer), priorizando as telas de campo do feirante e a carteirinha.
