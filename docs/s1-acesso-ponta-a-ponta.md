# Plano Detalhado da Fatia S1 — Acesso ponta a ponta

| Campo | Valor |
|---|---|
| Versão | 1.1 (**fechada e pronta para implementação**; Q-6 e Q-7 respondidas) |
| Data | 2026-12-09 |
| Autoria | Sofia (Product Owner, BMAD Method) |
| Base | `docs/po-execution-plan.md` (seção 3.3, S1), `docs/architecture.md` (v1.2), `docs/ux-tokens.md`, `docs/prd.md` (v1.1) |
| Decisões aplicadas | D-1, D-2, D-3 (aprovadas), Q-5 (definida), Q-6 e Q-7 (respondidas) |
| Estado | **S1 fechada e pronta para implementação.** Nenhum código foi escrito, nenhuma pasta de `backend/` ou `frontend/` foi criada e nenhum ticket foi criado em `_bmad-output/`. |
| Convenção | **[Premissa PO]** = decisão de mecânica minha, a confirmar · **Pergunta aberta** = decisão de produto, sem palpite meu |

---

## 1. Objetivo e escopo da S1

### 1.1 Jornada
A Diretoria entra com a conta inicial, cadastra um associado com telefone e PIN inicial. O feirante entra no celular com telefone e PIN, é levado a trocar o PIN no primeiro acesso e abre a **carteirinha** (nome, telefone e badge de status, ainda sem box).

### 1.2 Histórias
| História | Na S1 |
|---|---|
| US-01 Cadastrar associado | Completa |
| US-03 Login do feirante | Completa |
| US-04 Redefinir PIN | Completa |
| US-05 Login da Diretoria | Completa |
| US-06 Carteirinha digital | **Parcial:** nome, telefone e badge de status. Box e setor chegam na S2 |

### 1.3 Decisões que moldam a S1
- **D-1:** a migration desta fatia é a **1** e inclui `auditoria`. Não inclui `configuracao_associacao` (chega na S4).
- **D-2:** **não há banca** no cadastro do associado. Nenhuma tabela de catálogo existe na S1.
- **D-3:** os tokens de `docs/ux-tokens.md` valem para todas as telas.
- **Q-5:** a Diretoria cadastra ou gera o PIN e o informa pessoalmente ou manualmente. **O sistema não envia o PIN a ninguém.** O feirante pode trocá-lo depois.
- **Q-6:** a **troca obrigatória do PIN no primeiro acesso** continua valendo (PRD US-04, Arquitetura 4.2). `PUT /auth/pin` devolve **204** e o app faz **login silencioso** com o PIN novo.
- **Q-7a:** pacote raiz oficial do backend: **`br.org.associacaofeirantes`**.
- **Q-7b:** **não há limite numérico fixo de boxes** por associado no MVP: ele possui um ou mais boxes vinculados. A S1 e as fatias seguintes **não criam** trava numérica nenhuma (PRD RN-BOX-06).

### 1.4 Fora da S1 (não construir agora)
Edição de associado e mudança de status (S2), setores, boxes e dias de feira (S2), banca e produtos (S3), vitrine pública (S3), fila de escrita e cache de dados autenticados (S3), reservas (S4), cobrança (S6), comunicados (S8), cache offline completo e instalação guiada (S9).

---

## 2. Ponto de partida: o que a S1 precisa fechar no início

| Item | Como fechar | Quem |
|---|---|---|
| Versões exatas de Java, Spring Boot, Angular e Node | Usar a versão **estável vigente** no dia do scaffolding e registrar no `README` | Quem constrói |
| Nome do pacote raiz do backend | **Decidido:** `br.org.associacaofeirantes` (Q-7a) | Já definido |
| Gerenciador de pacotes do frontend e versão do Node | Padrão do Angular CLI | Quem constrói |
| Valores do ambiente local (banco, segredos) | Arquivo de exemplo no repositório, **sem segredo real** (seção 7.4) | Quem constrói |

---

## 3. Ordem interna de trabalho

Cada passo termina com algo verificável. Nenhum passo é uma fatia à parte: todos servem à jornada da seção 1.

| # | Passo | Verificação |
|---|---|---|
| 1 | **Esqueleto do repositório:** `backend/`, `frontend/`, `deploy/`, CI mínima, `README` com versões | A CI roda em uma branch vazia e fica verde |
| 2 | **Banco e migration 1** no PostgreSQL local (seção 5) | Em ambiente limpo, subir o backend aplica a migration 1 sem erro e o JPA em modo de validação não reclama |
| 3 | **Módulo `shared`:** erros no formato RFC 7807, relógio injetável, utilitários de telefone e PIN, limite de requisições, auditoria, mascaramento de log | Testes unitários dos utilitários e de um erro de exemplo |
| 4 | **Módulo `auth`:** usuário, hash do PIN, emissão e validação de JWT, bloqueio por tentativas, login dos dois perfis, troca de PIN | Testes de integração com banco real (seção 9) |
| 5 | **Conta inicial da Diretoria** (AR-2) por variáveis de ambiente | Primeira subida cria a conta; segunda subida não duplica |
| 6 | **Módulo `associacao`:** cadastro de associado, lista, redefinição de PIN e carteirinha | Testes de integração dos critérios da seção 10 |
| 7 | **Segurança transversal:** regras por prefixo de rota, cabeçalhos, CSP, limite de requisições no login | Teste que prova que rota fora dos prefixos é negada |
| 8 | **Frontend:** tokens de UX, componentes base, rotas, interceptors, telas (seção 8) | Auditoria de acessibilidade e contraste sem violações |
| 9 | **PWA mínimo:** `manifest` e service worker só dos arquivos do app | O aplicativo é instalável no celular, sem cache de dados |
| 10 | **Docker Compose local** e fechamento: orçamento de bundle e conferência dos critérios da seção 10 | Um colega sobe tudo com um comando e passa pelo roteiro da seção 10 |

---

## 4. Estrutura de pastas (o que a S1 cria)

O que ainda não é da S1 aparece com *(depois)*, só para mostrar onde cada coisa vai morar. Não é para criar agora.

### 4.1 Raiz do repositório

```
sistema-feirante/
  AGENTS.md  CLAUDE.md  skills-lock.json
  docs/                      (já existe)
  backend/                   (S1)
  frontend/                  (S1)
  deploy/                    (S1: docker-compose.yml para desenvolvimento, .env.example)
  .github/ ou equivalente    (S1: pipeline de CI)
```

### 4.2 `backend/` (Maven)

```
backend/
  pom.xml
  src/main/java/br/org/associacaofeirantes/
    FeiraApplication
    shared/
      config/        # Clock, propriedades tipadas, Jackson
      erro/          # exceções de negócio, ProblemDetail, códigos estáveis
      auditoria/     # registro de autor, data e ação
      ratelimit/     # limites por rota e por IP
      util/          # normalização de telefone, política de PIN
    auth/
      api/           # interface pública do módulo
      web/           # controllers e DTOs de login e de PIN
      service/  domain/  repository/
    associacao/
      api/
      web/           # associados (admin) e carteirinha (feirante)
      service/  domain/  repository/
    feirante/        (depois: S3)
    vitrine/         (depois: S3)
    reserva/         (depois: S4)
    cobranca/        (depois: S6)
    comunicado/      (depois: S8)
  src/main/resources/
    application.yml  application-prod.yml
    db/migration/    # 1 arquivo na S1 (seção 5)
  src/test/java/br/org/associacaofeirantes/
    auth/  associacao/  shared/
    arquitetura/     # teste que impede ciclos e acesso a pacote interno (AR-10)
```

**Regras:** camadas `web` → `service` → `repository` com `domain` dentro do módulo. Entidades JPA **não** saem do módulo, e as respostas usam DTOs. Um módulo só chama outro pela interface em `api`. `associacao` depende de `auth` para criar o acesso do feirante, e `auth` não depende de ninguém.

### 4.3 `frontend/` (Angular)

```
frontend/
  angular.json  ngsw-config.json  package.json
  src/
    manifest.webmanifest
    styles/                # tokens de docs/ux-tokens.md como variáveis, base global
    app/
      core/
        auth/              # sessão, guards por perfil, tela de "sessão expirada"
        http/              # interceptors: Authorization, erros em português simples
        pwa/               # service worker (só arquivos do app)
        offline/           (depois: S3)
      shared/
        ui/                # botão, campo, campo de telefone, campo de PIN, badge de estado,
                           # cartão, faixa de aviso, estado vazio
        util/              # telefone (máscara e normalização), mensagens
      features/
        feirante/
          entrar/  trocar-pin/  carteirinha/
        admin/
          entrar/  associados/ (lista, novo, PIN gerado, redefinir PIN)
        public/            (depois: S3)
      app.routes.ts
```

---

## 5. Migration 1 da S1

Arquivo único, no padrão do Flyway, em `backend/src/main/resources/db/migration/`. Conteúdo conforme a seção 3.2 da Arquitetura, com estes destaques. Enquanto nenhum ambiente compartilhado a tiver aplicado, ela pode ser ajustada. Depois disso vira **imutável**.

| Tabela | Colunas da S1 | Constraints e índices que importam agora |
|---|---|---|
| `usuario` | `id`, `perfil` (`DIRETORIA`/`FEIRANTE`), `login`, `senha_hash`, `deve_trocar_senha`, `tentativas_falhas`, `bloqueado_ate`, `versao_token`, `ativo`, `criado_em`, `atualizado_em` | `UNIQUE (login)`, `CHECK` do perfil. O `login` é o **e-mail** (Diretoria) ou o **telefone E.164** (Feirante) |
| `associado` | `id`, `usuario_id`, `nome`, `telefone`, `status`, `inadimplente_desde`, `visivel_vitrine`, `versao`, `criado_em`, `atualizado_em` | `UNIQUE (usuario_id)`, `UNIQUE (telefone)`, `CHECK` do status (`ativo`/`inadimplente`/`suspenso`), `CHECK` do telefone (`^\+55[0-9]{10,11}$`), padrões: status `ativo` e `visivel_vitrine` verdadeiro |
| `associado_status_hist` | `id`, `associado_id`, `status_anterior`, `status_novo`, `origem`, `usuario_id`, `motivo`, `criado_em` | Índice `(associado_id, criado_em desc)`. Ainda **sem uso** na S1 (a mudança de status é da S2) |
| `setor`, `box`, `box_vinculo`, `feira_dia` | Conforme a Arquitetura 3.2 | Chegam **vazias** e sem endpoint. Ficam aqui por serem o mesmo conceito "identidade e associação" da Arquitetura (D-1). Usadas na S2 |
| `auditoria` | `id`, `entidade`, `entidade_id`, `acao`, `usuario_id`, `detalhe` (jsonb), `criado_em` | Índice `(entidade, entidade_id, criado_em desc)`. **Nunca guarda PIN, senha ou dado de cliente** |

**Não faz parte da S1:** `configuracao_associacao` (S4), `banca`, `categoria`, `produto` (S3), reservas, lançamentos e comunicados. A migration **não** cria usuário nenhum: a conta da Diretoria vem do passo de inicialização (seção 7.4), para não versionar senha.

---

## 6. Contratos de API da S1

Base `/api/v1`. Erros no formato `application/problem+json`, com o campo estável `codigo`. Todas as mensagens exibidas ao usuário saem em português simples.

### 6.1 Resumo

| Método | Endpoint | Perfil | História |
|---|---|---|---|
| POST | `/auth/feirante/login` | Público | US-03 |
| POST | `/auth/diretoria/login` | Público | US-05 |
| PUT | `/auth/pin` | Feirante | US-03, US-04 |
| GET | `/auth/me` | Feirante, Diretoria | US-03, US-05 |
| POST | `/admin/associados` | Diretoria | US-01 |
| GET | `/admin/associados` | Diretoria | US-01 (lista mínima) |
| PUT | `/admin/associados/{id}/pin` | Diretoria | US-04 |
| GET | `/feirante/carteirinha` | Feirante | US-06 |

### 6.2 Detalhe

**`POST /auth/feirante/login`**
- **Pedido:** `{telefone, pin}`. O telefone é aceito com ou sem máscara e normalizado para E.164 antes de qualquer consulta.
- **200:** `{accessToken, expiraEm, deveTrocarPin}`.
- **401:** `Telefone ou PIN inválidos`, sem indicar qual falhou (também quando o telefone não existe).
- **423:** conta bloqueada. Corpo com `bloqueadoAte` e cabeçalho `Retry-After`. Mensagem: "Muitas tentativas. Tente de novo em N minutos."
- **429:** limite de requisições por IP, com `Retry-After`.
- **Regras:** 5 falhas seguidas bloqueiam por 15 minutos e o contador zera no sucesso. Associado `suspenso` **entra normalmente** (RN-STA).

**`POST /auth/diretoria/login`**
- **Pedido:** `{email, senha}`. **200 / 401 / 423 / 429** como acima.

**`PUT /auth/pin`** (Feirante)
- **Pedido:** `{pinAtual, pinNovo}`. O `pinNovo` passa pela política da seção 7.2.
- **204:** PIN trocado. Invalida os tokens antigos (incrementa `versao_token`) e zera `deveTrocarPin`.
- **401:** `pinAtual` errado (conta para o bloqueio por tentativas). **422** `PIN_FRACO`.
- **[Confirmado, Q-6]** Como o token antigo deixa de valer, o app faz um login silencioso com o telefone e o PIN novo logo após o 204. Assim o contrato da Arquitetura (204) não muda.

**`GET /auth/me`**
- **200:** `{perfil, nome, deveTrocarPin}`. Para a Diretoria, `nome` é o e-mail.

**`POST /admin/associados`**
- **Pedido:** `{nome, telefone, pinInicial?}`.
  - `nome`: obrigatório, até 120 caracteres.
  - `telefone`: obrigatório, válido e único.
  - `pinInicial`: opcional. **Se omitido, o sistema gera** um PIN aleatório de 6 dígitos que respeita a política (Q-5).
- **201:** `{id, nome, telefone, status: "ativo", criadoEm, pinGerado?}`. O `pinGerado` só aparece **quando o sistema gerou** e é devolvido **uma única vez**. Não há como consultá-lo depois.
- **400:** validação, com `campos`. **409** `TELEFONE_JA_CADASTRADO`. **422** `PIN_FRACO`. **403:** quem não for Diretoria.
- **Efeitos:** cria `usuario` (perfil `FEIRANTE`, `deve_trocar_senha` verdadeiro) e `associado` (status `ativo`) na mesma transação e registra `ASSOCIADO_CRIADO` na auditoria. **Não cria banca** (D-2).

**`GET /admin/associados`**
- **Pedido:** `?page=0&size=20` (máximo 50). **Sem filtros** na S1.
- **200:** `{content:[{id, nome, telefone, status, criadoEm}], page, size, totalElements}`, ordenado por nome.

**`PUT /admin/associados/{id}/pin`**
- **Pedido:** `{pinNovo?}`. Sem `pinNovo`, o sistema gera um PIN.
- **200** com `{pinGerado}` (devolvido uma única vez) quando o sistema gera. **204** quando a Diretoria informa.
- **Efeitos:** novo `senha_hash`, `deve_trocar_senha` verdadeiro, `versao_token` incrementado (derruba sessões antigas), contador de falhas e bloqueio zerados. Registra `PIN_REDEFINIDO` na auditoria **sem o valor**.
- **404** se o associado não existe. **422** `PIN_FRACO`.

**`GET /feirante/carteirinha`**
- **200:** `{nome, telefone, status, boxes: [], atualizadoEm}`. A lista `boxes` existe e vem **vazia** (S2 a preenche, sem mudar o contrato).
- O associado vem **sempre do token**. Não há parâmetro de id.

### 6.3 Token (JWT)
| Item | Valor |
|---|---|
| Algoritmo | HS256, segredo de 256 bits no ambiente |
| Claims | `sub` (id do usuário), `perfil`, `associadoId` (feirante), `ver` (versão do token), `iat`, `exp` |
| Validade | **Feirante 30 dias, Diretoria 8 horas** (AR-4) |
| Verificação | A cada requisição: assinatura, expiração, `ver` igual a `usuario.versao_token` e `ativo` verdadeiro |

### 6.4 Limites de requisição (por IP, em memória)
| Rota | Limite | Resposta |
|---|---|---|
| `POST /auth/*/login` | 10 por minuto, além do bloqueio por conta | 429 com `Retry-After` |
| Demais rotas autenticadas | Sem limite na S1 | n/a |

O IP real só é lido de `X-Forwarded-For` quando a requisição vem do proxy confiável.

---

## 7. Segurança e operação da S1

### 7.1 Superfícies e autorização
- Prefixos `/auth`, `/admin` (Diretoria) e `/feirante` (Feirante). Qualquer rota fora disso é **negada por padrão**.
- Nenhum endpoint do feirante recebe id de associado: o dado vem do token.
- Recurso de outro usuário responde como **inexistente** (404), não como proibido.

### 7.2 PIN e senha
- **PIN:** 6 dígitos. É rejeitado quando todos os dígitos são iguais, quando é sequência crescente ou decrescente (ex.: 123456, 654321) ou quando é padrão repetido (ex.: 121212).
- **Geração:** aleatória e segura, repetida até passar na política.
- **Hash:** o PIN passa por HMAC-SHA-256 com o **pepper** (segredo no ambiente) e depois por **BCrypt, custo 11** (AR-3). Trocar o pepper invalida todos os PINs, e o segredo precisa de cópia separada.
- **Senha da Diretoria:** mínimo de 10 caracteres, mesma proteção de hash.
- **Nenhum PIN ou senha** é gravado em log, auditoria, mensagem de erro ou URL.

### 7.3 Transporte, cabeçalhos e logs
- HTTPS no proxy (em desenvolvimento local, HTTP). Cabeçalhos: CSP restritiva sem origens externas, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` mínima, HSTS em produção.
- Sem CORS: frontend e API na mesma origem pelo proxy. Em desenvolvimento, o servidor do Angular encaminha `/api` ao backend.
- **Telefones mascarados nos logs** (ex.: `+55 11 *****-5678`). Erros sem stack trace para o cliente.

### 7.4 Conta inicial da Diretoria e variáveis de ambiente
- Na subida, **se não existe nenhum usuário `DIRETORIA`**, o sistema cria um a partir de e-mail e senha informados pelo ambiente. Se já existe, ignora. A senha inicial **não** fica em migration nem no repositório.
- **Variáveis** (nomes provisórios, em `deploy/.env.example` **sem valores reais**): endereço, usuário e senha do banco; segredo do JWT; pepper do PIN; e-mail e senha da conta inicial da Diretoria; fuso (`America/Sao_Paulo`); validade dos tokens.
- Nenhum segredo real é commitado.

---

## 8. Telas iniciais

Todas seguem `docs/ux-tokens.md` (alvo ≥ 48 px, texto ≥ 16 px, contraste ≥ 7:1, rótulo sempre visível, estado com texto e ícone).

### 8.1 Rotas

| Rota | Quem | Tela |
|---|---|---|
| `/` | Qualquer pessoa | Leva a `/entrar` (a vitrine pública chega na S3) |
| `/entrar` | Feirante | Login (T-F1) |
| `/trocar-pin` | Feirante autenticado | Troca de PIN (T-F2) |
| `/carteirinha` | Feirante autenticado | Carteirinha (T-F3) |
| `/diretoria/entrar` | Diretoria | Login (T-A1) |
| `/diretoria/associados` | Diretoria | Lista (T-A2) |
| `/diretoria/associados/novo` | Diretoria | Cadastro (T-A3) |

Um guard por perfil protege as rotas e leva à tela de entrada certa. Um 401 mostra "Sua sessão acabou. Entre de novo."

### 8.2 Telas

| Tela | Conteúdo e comportamento |
|---|---|
| **T-F1 Login do feirante** | Campo de telefone (teclado numérico, máscara) e campo de PIN (seis posições, "Mostrar"). Botão principal "Entrar" de 56 px na metade inferior. Erros abaixo do campo. Bloqueio (423) mostra a mensagem com o tempo restante. Sem conexão: "Sem conexão. Para entrar é preciso internet." |
| **T-F2 Trocar PIN** | Aparece **forçada** quando `deveTrocarPin` é verdadeiro (troca obrigatória, Q-6). Campos "PIN atual", "Novo PIN" e "Repita o novo PIN". Explica a regra em uma linha: "6 números. Não use 123456 nem números repetidos." Em sucesso, entra na carteirinha |
| **T-F3 Carteirinha** | Nome grande, telefone, **badge de status** (ATIVO, INADIMPLENTE, SUSPENSO) conforme a seção 7.1 dos tokens. Em S1, "Boxes: nenhum box vinculado" em texto de apoio. Botão "Sair". Pensada para ser mostrada na feira: legível ao sol, sem rolagem |
| **T-A1 Login da Diretoria** | E-mail e senha, "Entrar". Mesmos erros e bloqueio |
| **T-A2 Lista de associados** | Cartões (celular) ou tabela (≥ 1024 px) com nome, telefone e badge de status, paginada. Botão "Novo associado". Em cada associado, a ação "Redefinir PIN". Estado vazio: "Nenhum associado cadastrado" com o botão de novo |
| **T-A3 Novo associado** | Nome, telefone e PIN inicial com duas formas: **digitar** ou **"Gerar PIN"**. Erros por campo, incluindo "Telefone já cadastrado" |
| **Tela de PIN gerado** | Após o cadastro (ou a redefinição) com PIN gerado, mostra o PIN em **número grande**, com o aviso "Este PIN só aparece agora. Anote e entregue ao associado." Botão "Copiar PIN". Ao sair da tela, o PIN **some** e não há como vê-lo de novo. O sistema não envia o PIN (Q-5) |
| **Redefinir PIN** | Diálogo de confirmação "Redefinir o PIN de {nome}? O PIN antigo deixa de valer e o associado precisará trocar no próximo acesso." Opção de digitar ou gerar |

### 8.3 Componentes de `shared/ui` criados na S1
Botão (principal, secundário, perigo), campo de texto, campo de telefone, campo de PIN, badge de estado, cartão, faixa de aviso (para "Sem conexão" no login e mensagens de sessão) e estado vazio.

---

## 9. Plano de testes e CI

| Camada | O que testar |
|---|---|
| **Utilitários** (unidade) | Normalização de telefone (com e sem máscara, inválidos), política de PIN (todos os padrões fracos), geração de PIN |
| **Backend** (integração, banco real em contêiner) | Todos os critérios da seção 10, incluindo: telefone duplicado, bloqueio em 5 falhas e liberação por relógio de teste, mensagem genérica de login, troca de PIN invalidando token, redefinição derrubando sessão, acesso cruzado entre perfis, PIN gerado devolvido uma vez, criação da conta inicial sem duplicar |
| **Arquitetura** (AR-10) | Sem ciclos entre módulos e sem acesso a pacote interno de outro módulo |
| **Migration** | Aplicação em banco limpo, validação do esquema contra as entidades |
| **Segurança** | Rota fora dos prefixos negada; resposta sem stack trace; log sem telefone completo nem PIN |
| **Frontend** (unidade e componente) | Máscara e normalização do telefone, campo de PIN, guards, tratamento de 401, 423 e 429, tela de PIN gerado |
| **Tokens de UX** | Contraste dos pares ≥ 7:1 (texto) e ≥ 3:1 (componentes), alvo ≥ 48 px, texto ≥ 16 px |
| **Acessibilidade** | Ferramenta automática (ex.: axe) nas telas da fatia, sem violações críticas |
| **Orçamento de bundle** | Falha de build ao estourar; checagem de JS inicial ≤ 300 KB comprimido |
| **CI** | Compila, roda todos os testes acima e falha se algum cair |

---

## 10. Critérios de pronto da S1

Roteiro que alguém que não construiu consegue seguir, em ambiente limpo.

| # | Verificação | Resultado esperado |
|---|---|---|
| 1 | Subir o ambiente com um comando | A migration 1 é aplicada e a Diretoria entra com a conta inicial. Subir de novo **não** cria outra conta |
| 2 | Cadastrar associado com nome e telefone | Criado como `ativo`. Mesmo telefone de novo: **"Telefone já cadastrado"**, nada criado |
| 3 | Cadastrar escolhendo **"Gerar PIN"** | O PIN aparece **uma única vez** na tela. Recarregar a tela não o mostra mais |
| 4 | Cadastrar informando PIN fraco (ex.: 123456) | Recusado com mensagem clara |
| 5 | O feirante entra com telefone e PIN (com e sem máscara no telefone) | Entra e é levado à troca de PIN |
| 6 | Trocar o PIN e entrar de novo | PIN antigo não funciona mais; o novo sim |
| 7 | Errar o PIN 5 vezes | Bloqueio de 15 minutos com mensagem e tempo restante. A mensagem de erro nunca diz qual campo errou |
| 8 | Diretoria redefine o PIN do feirante | A sessão antiga do feirante deixa de valer. Na próxima entrada, a troca é exigida |
| 9 | Feirante tenta abrir tela ou endpoint da Diretoria | Acesso negado |
| 10 | Abrir a carteirinha | Nome, telefone e badge de status em **texto e cor**, sem rolagem em 360 × 640 px |
| 11 | Associado `suspenso` (alterado direto no banco de teste) entra | Entra e vê a carteirinha com o badge **SUSPENSO** |
| 12 | Conferir logs, auditoria e respostas | Nenhum PIN, senha ou telefone completo. Auditoria tem `ASSOCIADO_CRIADO` e `PIN_REDEFINIDO` sem valores sensíveis |
| 13 | Rodar a CI | Verde: testes, arquitetura, contraste, alvo de toque, acessibilidade e orçamento de bundle |
| 14 | Instalar o app no celular | Instalável, abre em tela cheia e **não** guarda dados pessoais em cache |

---

## 11. Riscos, perguntas e entrega

### 11.1 Riscos da S1
| Risco | Mitigação |
|---|---|
| É a maior fatia: fixa a pilha inteira e a segurança | A ordem da seção 3 dá um resultado verificável a cada passo. Se estourar, o corte limpo é **adiar o PWA instalável (passo 9)** para a S9, sem tocar na jornada |
| Migration 1 grande e imutável depois de aplicada | Revisar com cuidado antes de qualquer ambiente compartilhado aplicá-la |
| PIN de 6 dígitos é fraco por natureza | Pepper, BCrypt, bloqueio por conta, limite por IP e política de PIN (seção 7) |
| PIN gerado visível só uma vez: perder o PIN exige redefinir | Fluxo de redefinição existe (US-04) e é rápido |
| Sem teste em celular real de entrada | Verificar a carteirinha e o login em um aparelho modesto antes de fechar a fatia |

### 11.2 Perguntas decididas (rodada de 2026-12-09)

| # | Pergunta | Observação |
|---|---|---|
| **Q-6** | A **troca obrigatória do PIN no primeiro acesso** continua valendo? | **Sim.** `PUT /auth/pin` devolve 204 e o app faz login silencioso com o PIN novo. Já refletido na seção 6.2 e na tela T-F2 |
| **Q-7a** | Qual o pacote raiz do backend? | **`br.org.associacaofeirantes`.** Já refletido na seção 4.2 e na Arquitetura 2.2 |
| **Q-7b** | Existe limite de boxes por associado? | **Não há limite numérico fixo no MVP.** O associado possui um ou mais boxes vinculados. Registrado como **RN-BOX-06** no PRD. Nenhuma trava numérica foi criada (nem no modelo, nem na validação) |

### 11.2.1 Fechamento da S1

| Conferência | Situação |
|---|---|
| Decisões que travavam a S1 (D-1, D-2, D-3, Q-5, Q-6, Q-7a) | **Todas resolvidas** |
| Contratos da S1 batem com a Arquitetura (v1.3) e com o PRD (v1.2) | Sim: `PUT /auth/pin` em 204, troca obrigatória, PIN gerado uma vez, sem banca no cadastro |
| Pacote raiz definido | `br.org.associacaofeirantes` |
| Dependências externas da S1 | **Nenhuma**. Hospedagem, WhatsApp da associação, chave Pix e lista de associados só importam em fatias posteriores |
| O que **não** trava a S1 e segue em aberto | D-4 (ordem das fatias, segue como proposta), D-5 (árvore de tickets) e as perguntas Q-1 a Q-4 (fatias posteriores) |
| Veredito | **S1 fechada e pronta para implementação** |

### 11.3 Como entregar para construção
- A construção roda em **conversa nova**, com `bmad-build` (Amelia) ou outro executor, lendo este arquivo, `docs/architecture.md`, `docs/ux-tokens.md` e `docs/po-execution-plan.md`.
- A **árvore de tickets** (D-5) ainda não foi criada. Se você aprovar D-5, eu crio a iniciativa e transformo esta fatia em ticket refinado, e a construção passa a partir dele.
- Aprovar este plano **não** inicia a construção. Isso é um sim separado.
