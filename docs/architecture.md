# Arquitetura — Sistema da Associação de Feirantes (MVP Fase 1 e Fase 2)

| Campo | Valor |
|---|---|
| Versão | 2.0 (Fase 2 aprovada em 2026-12-11, `docs/fase-2-plano.md`: ADR-16 substitui o ADR-12, módulo `arquivo`, contas da Diretoria, nova rotina de comprovantes). Versão 1.3: AR-1 a AR-10 aprovadas; D-1, D-2, D-3, Q-5, Q-6 e Q-7 do PO registradas; seção 6.3 ajustada; pacote raiz definido |
| Autoria | Winston (System Architect, BMAD Method) |
| Fontes | `AGENTS.md`, `docs/project-brief.md` (v1.1), `docs/prd.md` (v1.1; Fase 2 na v2.0), `docs/fase-2-plano.md` (seção 6) |
| Escopo | Arquitetura do MVP Fase 1 e o impacto da Fase 2. **Sem código de aplicação.** Trechos de modelagem são especificação, não implementação. Na Fase 2, nomes de colunas e migrations são proposta: o documento de cada fatia (`docs/f2-sN-*.md`) os fixa |
| Convenção | **[Decidido]** = definido no pedido do patrocinador ou no PRD · **[Premissa AR]** = decisão minha, a confirmar (lista na seção 8) |

---

## 1. Visão Arquitetural e Diagrama de Componentes

### 1.1 Princípios
1. **Monolito modular** por domínio, com um único deployável e um único banco. Sem microserviços (`AGENTS.md`).
2. **Boring technology:** Spring Boot, Angular, PostgreSQL. Cada dependência extra precisa de justificativa direta (regra anti-bloat).
3. **A rede é o componente menos confiável.** Leitura vem do cache, escrita tem fila, e toda operação de escrita é segura de repetir.
4. ~~**Zero upload** no MVP~~ **Fase 2 (ADR-16):** arquivos só nas finalidades aprovadas (RN-ARQ-01 do PRD), pequenos, conferidos e guardados **no próprio PostgreSQL**. Continua sem object storage e sem volume de mídia, e o backup continua sendo só o do banco.
5. **Regra de visibilidade materializada:** a vitrine consulta uma coluna, não recalcula inadimplência a cada requisição.

### 1.2 Componentes (visão de implantação)

```mermaid
flowchart LR
  subgraph NAV["Navegador do usuário (PWA Angular)"]
    UI["Telas: public / feirante / admin"]
    SW["Service Worker (ngsw)\nassets + leituras públicas"]
    IDB["IndexedDB\ncache autenticado + fila de escrita"]
    UI --- SW
    UI --- IDB
  end

  PROXY["Reverse proxy HTTPS\n(estáticos Angular + /api)"]

  subgraph API["Spring Boot: monolito modular (/api/v1)"]
    SEC["Spring Security\nJWT + rate limit"]
    MOD["Módulos de domínio"]
    JOBS["@Scheduled\nrotinas diárias e periódicas"]
    SEC --> MOD
    JOBS --> MOD
  end

  DB[("PostgreSQL\nFlyway")]

  NAV -->|HTTPS| PROXY
  PROXY -->|/api/v1| SEC
  MOD --> DB
```

### 1.3 Módulos de domínio e dependências permitidas

```mermaid
flowchart TB
  shared["shared (kernel técnico)"]
  auth
  associacao
  feirante
  vitrine
  reserva
  cobranca
  comunicado

  associacao --> auth
  feirante --> associacao
  vitrine --> feirante
  vitrine --> associacao
  reserva --> feirante
  reserva --> associacao
  cobranca --> associacao
  comunicado --> associacao
  arquivo["arquivo (Fase 2)"]
  feirante --> arquivo
  associacao --> arquivo
  cobranca --> arquivo
  comunicado --> arquivo
  vitrine --> arquivo
```

- As setas indicam "depende de". **Não há ciclos.** `auth` não depende de ninguém e todos podem usar `shared`.
- Um módulo só chama outro pela **interface pública** (`api`) dele. Repositórios, entidades e serviços internos ficam com visibilidade de pacote.
- `cobranca` é dona dos lançamentos e **chama** `associacao` para atualizar status e visibilidade, o que evita a dependência no sentido oposto.
- **Fase 2:** `arquivo` não depende de nenhum módulo de domínio. Ele guarda, confere e entrega bytes; **quem é dono do arquivo decide quem pode vê-lo** (ex.: `vitrine` só entrega a foto de banca visível). O teste de arquitetura (AR-10) passa a incluir o módulo novo.

### 1.4 Responsabilidade dos módulos

| Módulo | Responsabilidade | Épicos do PRD |
|---|---|---|
| `auth` | Usuários e credenciais, login (Diretoria e Feirante), troca e reset de PIN, emissão e validação de JWT, bloqueio por tentativas. **Fase 2:** contas da Diretoria (criar, desativar, reativar, redefinir senha) e troca de senha | E01, E09 |
| `associacao` | Associados e status (com histórico), boxes, setores, vínculos, dias de feira, **configuração da associação** (valor padrão, vencimento, tolerância, Pix, WhatsApp, limites), visibilidade da vitrine, carteirinha | E01, E02 |
| `feirante` | Banca, produtos, categorias, disponibilidade (visão do dono) | E06 |
| `vitrine` | Leituras **públicas** e somente leitura: bancas, produtos, categorias, busca, dias da feira | E05 |
| `reserva` | Reservas, itens, máquina de estados, idempotência, limite anti-abuso, expiração, anonimização | E07 |
| `cobranca` | Lançamentos (mensalidade e taxa), geração mensal, baixa e estorno, "pagamento informado", rotina de inadimplência | E03 |
| `comunicado` | Comunicados internos e públicos, validade, leitura por associado | E04 |
| `arquivo` | **Fase 2.** Recebe, confere (tipo pelo conteúdo, tamanho), regrava imagens como JPEG sem metadados, guarda e entrega arquivos; rotina de apagar comprovantes vencidos chamada por `cobranca` | E10 |
| `shared` | Tratamento de erros, auditoria, relógio injetável, rate limiting, utilidades de telefone e PIN | todos |

E08 (PWA e resiliência) é **transversal** e vive no frontend (seção 5). O backend contribui com idempotência, operações repetíveis e cabeçalhos de cache.

### 1.5 Stack
| Camada | Escolha |
|---|---|
| Backend | **Java 21 LTS** ou superior, **Spring Boot** (Web, Validation, Security + OAuth2 Resource Server, Data JPA, Actuator), **Maven** |
| Banco | **PostgreSQL** com **Flyway**. JPA em modo `validate` (o esquema é dono das migrations) |
| Frontend | **Angular** (versão estável vigente no scaffolding), componentes standalone, rotas com carregamento sob demanda, `@angular/service-worker` |
| Testes | JUnit 5 e **Testcontainers (PostgreSQL)** no backend. Testes unitários e de componente padrão do Angular CLI no frontend |
| Implantação | Docker Compose em um host: proxy HTTPS, aplicação Spring Boot, PostgreSQL ([Premissa AR-9]) |

Versões exatas são fixadas na primeira história técnica de scaffolding, na versão estável vigente naquele dia.

### 1.6 Fuso horário e relógio
- **[Premissa AR-5]** Fuso único `America/Sao_Paulo` para regras de negócio (dia de feira, vencimento, tolerância, jobs).
- Instantes são gravados em `timestamptz`. Datas de negócio (`vencimento`, `dia_feira`, `competencia`) são `date`.
- O tempo é obtido por um **`Clock` injetável**, o que permite testar expiração, tolerância e retenção.

---

## 2. Estrutura de Pastas e Módulos

### 2.1 Repositório

```
sistema-feirante/
  AGENTS.md  CLAUDE.md
  docs/                     project-brief.md  prd.md  architecture.md
  backend/                  (Spring Boot, Maven)
  frontend/                 (Angular)
  deploy/                   docker-compose.yml, proxy, exemplo de variáveis de ambiente
```

### 2.2 Backend (`backend/`)

O pacote raiz oficial é **`br.org.associacaofeirantes`** (decisão Q-7a, substitui o provisório `br.org.feira`).

```
backend/
  pom.xml
  src/main/java/br/org/associacaofeirantes/
    FeiraApplication
    shared/
      config/        # Clock, Jackson, Web, propriedades tipadas
      erro/          # exceções de negócio, ProblemDetail (RFC 7807), códigos estáveis
      auditoria/     # registro de autor/data/ação
      ratelimit/     # filtro e limites por rota
      util/          # normalização de telefone, validação de PIN
    auth/
      api/           # interface pública do módulo
      web/           # controllers e DTOs
      service/  domain/  repository/
    associacao/      # associado, status, box, setor, vínculo, dia de feira, configuração
    feirante/        # banca, produto, categoria
    vitrine/         # leituras públicas
    reserva/         # reserva, item, idempotência, jobs
    cobranca/        # lançamento, geração, baixa, job de inadimplência
    comunicado/
  src/main/resources/
    application.yml  # o perfil prod não muda nada aqui; tudo vem do ambiente (SEG-08)
    db/migration/    # V1__..., V2__... (imutáveis depois de aplicadas)
  src/test/java/...  # espelha os módulos; Testcontainers para integração
```

**Camadas por módulo:** `web` → `service` → `repository`, com `domain` compartilhado dentro do módulo. Controllers só conhecem DTOs e serviços. Entidades JPA **não** saem do módulo (as respostas usam DTOs/records).

**Regras de organização**
- Um teste de arquitetura simples impede ciclos e acesso a pacotes internos de outro módulo. [Premissa AR-10]
- Sem MapStruct, QueryDSL ou bibliotecas de CRUD genérico: mapeamento manual com records.
- Configuração por variáveis de ambiente (banco, segredo do JWT, pepper do PIN, fuso, usuário inicial da Diretoria).

### 2.3 Frontend (`frontend/`)

```
frontend/
  angular.json  ngsw-config.json  package.json
  src/
    manifest.webmanifest
    app/
      core/
        auth/            # token, guards por perfil, interceptor
        http/            # interceptors: Authorization, erro amigável, Idempotency-Key
        offline/         # fila de escrita, cache autenticado, detector de conexão
        pwa/             # atualização de versão, convite de instalação
      shared/
        ui/              # botão grande, badge de status, banner de conexão, estado vazio
        pipes/  util/
      features/
        public/          # vitrine, busca, página da banca, reserva, comunicados
        feirante/        # carteirinha, produtos, reservas, mensalidades, comunicados, banca
        admin/           # associados, boxes e setores, feira, cobrança, comunicados, categorias
      app.routes.ts
    styles/              # tokens de design (cores, tipografia, espaçamento), alto contraste
```

**Regras**
- Três áreas (`public`, `feirante`, `admin`) com **rotas carregadas sob demanda**. O visitante da vitrine não baixa código do painel.
- Sem biblioteca de componentes pesada. Estilos próprios com tokens de design que garantem toque ≥ 48 px e contraste ≥ 7:1 [Premissa AR-8].
- Detecção de mudanças com `OnPush` e sinais. O modo sem `zone.js` é adotado se estiver estável na versão escolhida.
- **Orçamento de bundle** em `angular.json`, com falha de build ao estourar, e checagem de **JS inicial ≤ 300 KB comprimido** na CI (RNF-PWA-04).

---

## 3. Modelagem de Dados Relacional

PostgreSQL. Convenções: nomes em `snake_case` em português, `id bigint generated always as identity`, valores monetários em `numeric(10,2)` (BRL), instantes em `timestamptz`, chaves estrangeiras com `ON DELETE RESTRICT` (nada é apagado fisicamente nas tabelas de negócio, apenas desativado), `criado_em` e `atualizado_em` nas tabelas principais.

### 3.1 Diagrama entidade-relacionamento

```mermaid
erDiagram
  USUARIO ||--o| ASSOCIADO : "credencial de"
  ASSOCIADO ||--o{ ASSOCIADO_STATUS_HIST : registra
  ASSOCIADO ||--o{ BOX_VINCULO : possui
  BOX ||--o{ BOX_VINCULO : "vinculado em"
  SETOR ||--o{ BOX : agrupa
  ASSOCIADO ||--|| BANCA : mantem
  BANCA ||--o{ PRODUTO : oferece
  CATEGORIA ||--o{ PRODUTO : classifica
  BANCA ||--o{ RESERVA : recebe
  RESERVA ||--o{ RESERVA_ITEM : contem
  PRODUTO ||--o{ RESERVA_ITEM : referencia
  ASSOCIADO ||--o{ LANCAMENTO : deve
  COMUNICADO ||--o{ COMUNICADO_LEITURA : lido
  ASSOCIADO ||--o{ COMUNICADO_LEITURA : leu
```

### 3.2 Tabelas

**Identidade e acesso (`auth`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `usuario` | `id` PK · `perfil` (`DIRETORIA`/`FEIRANTE`) · `login` · `senha_hash` · `deve_trocar_senha` bool · `tentativas_falhas` int · `bloqueado_ate` timestamptz · `versao_token` int · `ativo` bool · `criado_em`, `atualizado_em` | `UNIQUE (login)` · `CHECK perfil IN (...)` · `login` guarda o **e-mail** (Diretoria) ou o **telefone E.164** (Feirante) |

> **Fase 2 (F2-S1):** `usuario` ganha `nome` (nome da pessoa da Diretoria; nulo para feirante, que tem o nome em `associado`). As demais colunas que as contas da Diretoria usam (`deve_trocar_senha`, `ativo`, `versao_token`) já existem.

**Associação (`associacao`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `associado` | `id` PK · `usuario_id` FK `usuario` · `nome` · `telefone` (E.164) · `status` (`ativo`/`inadimplente`/`suspenso`) · `inadimplente_desde` date null · `visivel_vitrine` bool · `versao` (lock otimista) · `criado_em`, `atualizado_em` | `UNIQUE (usuario_id)` · `UNIQUE (telefone)` · `CHECK status IN (...)` · `CHECK telefone ~ '^\+55[0-9]{10,11}$'` · índice em `(status)` |
| `associado_status_hist` | `id` PK · `associado_id` FK · `status_anterior` · `status_novo` · `origem` (`DIRETORIA`/`SISTEMA`) · `usuario_id` FK null · `motivo` · `criado_em` | índice `(associado_id, criado_em desc)` |
| `setor` | `id` PK · `nome` · `ordem` | `UNIQUE (nome)` |
| `box` | `id` PK · `numero` · `setor_id` FK · `valor_individual` numeric null · `ativo` bool | `UNIQUE (numero)` · `CHECK valor_individual IS NULL OR valor_individual >= 0` |
| `box_vinculo` | `id` PK · `box_id` FK · `associado_id` FK · `inicio` date · `fim` date null | **Índice único parcial `(box_id) WHERE fim IS NULL`** (RN-BOX-02: um associado por box) · índice parcial `(associado_id) WHERE fim IS NULL` · `CHECK fim IS NULL OR fim >= inicio` |
| `feira_dia` | `id` PK · `dia_semana` smallint (1 a 7, ISO) · `abertura` time · `fechamento` time · `ativo` bool | `UNIQUE (dia_semana)` · `CHECK fechamento > abertura` (RN-DIA-02) |
| `configuracao_associacao` | `id` (sempre 1) · `valor_padrao_box` numeric · `dia_vencimento` smallint · `tolerancia_dias` int default 15 · `chave_pix` · `whatsapp_associacao` · `limite_reservas_pendentes` int default 3 · `pix_nome_recebedor` varchar(25) · `pix_cidade` varchar(15) (F2-S8) · `atualizado_em` | `CHECK id = 1` (linha única) · `CHECK dia_vencimento BETWEEN 1 AND 28` · `CHECK tolerancia_dias >= 0` · nome e cidade do Pix nulos ou não vazios |

**Catálogo (`feirante`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `banca` | `id` PK · `associado_id` FK · `nome` · `nome_busca` · `descricao` · `whatsapp_comercial` null · `atualizado_em` | `UNIQUE (associado_id)` · índice **GIN trigram** em `nome_busca` |
| `categoria` | `id` PK · `nome` · `ordem` · `ativa` bool | `UNIQUE (nome)` |
| `produto` | `id` PK · `banca_id` FK · `categoria_id` FK · `nome` · `nome_busca` · `descricao_curta` · `preco_info` varchar(40) null · `disponivel` bool default true · `ativo` bool default true · `criado_em`, `atualizado_em` | índice `(banca_id) WHERE ativo` · índice `(categoria_id) WHERE ativo` · índice **GIN trigram** em `nome_busca` · `preco_info` é **texto livre informativo**, sem cálculo (PM-7) · **V19:** `preco` numeric(8,2) e `unidade` varchar(10), juntos ou vazios, para a soma da reserva (`docs/pix-da-banca.md` seção 11) |

`nome_busca` guarda o nome em minúsculas e sem acentos, calculado pela aplicação. Assim a busca ignora maiúsculas e acentos (RN-VIT-06) sem depender de funções não imutáveis do PostgreSQL em índices.

**Cobrança (`cobranca`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `lancamento` | `id` PK · `associado_id` FK · `tipo` (`MENSALIDADE`/`TAXA`) · `competencia` date null (1º dia do mês) · `descricao` · `valor` numeric · `vencimento` date · `estado` (`EM_ABERTO`/`PAGO`/`CANCELADO`) · `pagamento_informado_em` timestamptz null · `pago_em` date null · `forma_pagamento` null · `observacao` null · `baixa_usuario_id` FK null · `criado_em`, `atualizado_em` | `CHECK valor > 0` · **Índice único parcial `(associado_id, competencia) WHERE tipo='MENSALIDADE' AND estado <> 'CANCELADO'`** (geração idempotente, RN-MEN-03) · índice `(associado_id, estado, vencimento)` · índice `(estado, vencimento)` para a rotina de inadimplência · "vencido" é **calculado** (`EM_ABERTO` com `vencimento` anterior a hoje), não é estado gravado |

**Comunicados (`comunicado`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `comunicado` | `id` PK · `titulo` · `texto` · `visibilidade` (`INTERNO`/`PUBLICO`) · `publicado_em` · `valido_ate` timestamptz null · `ativo` bool · `autor_usuario_id` FK | índice `(visibilidade, publicado_em desc) WHERE ativo` |
| `comunicado_leitura` | `comunicado_id` FK · `associado_id` FK · `lido_em` | **PK composta** `(comunicado_id, associado_id)` (marcar como lido é idempotente) |

**Reservas (`reserva`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `reserva` | `id` PK · `codigo` char(8) (código legível, sem caracteres ambíguos) · `banca_id` FK · `dia_feira` date · `retirada_horario` time · `fechamento_em` timestamptz · `estado` (`PENDENTE`/`CONFIRMADA`/`RECUSADA`/`EXPIRADA`/`CONCLUIDA`/`ENCERRADA`) · `cliente_nome` null · `cliente_telefone` null · `observacao` varchar(300) null · `anonimizado_em` timestamptz null · `chave_idempotencia` uuid · `hash_requisicao` char(64) · `criado_em`, `atualizado_em`, `respondido_em` | `UNIQUE (codigo)` · **`UNIQUE (chave_idempotencia)`** · `CHECK ((anonimizado_em IS NULL AND cliente_nome IS NOT NULL AND cliente_telefone IS NOT NULL) OR (anonimizado_em IS NOT NULL AND cliente_nome IS NULL AND cliente_telefone IS NULL AND observacao IS NULL))` · índice `(banca_id, estado, dia_feira)` · índice parcial `(estado, fechamento_em) WHERE estado IN ('PENDENTE','CONFIRMADA')` (job de expiração) · índice parcial `(criado_em) WHERE anonimizado_em IS NULL` (job LGPD) · índice parcial `(cliente_telefone, banca_id) WHERE estado = 'PENDENTE'` (limite anti-abuso, RN-RES-08) |
| `reserva_item` | `id` PK · `reserva_id` FK · `produto_id` FK · `nome_produto` (cópia do nome na hora da reserva) · `quantidade` varchar(30) (texto livre, ex.: "2 kg") · `ordem` | índice `(reserva_id)` · a cópia do nome mantém o histórico mesmo se o produto for desativado · **V19:** `preco_unitario`, `unidade` e `quantidade_numero`, os três juntos ou vazios (preço guardado na hora do pedido) |

**Transversal (`shared`)**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `auditoria` | `id` PK · `entidade` · `entidade_id` · `acao` · `usuario_id` FK null · `detalhe` jsonb · `criado_em` | índice `(entidade, entidade_id, criado_em desc)` · registra alteração de configuração, baixa, estorno e cancelamento (RNF-SEG-07) · **não guarda dados de cliente** · **Fase 2:** registra também criação, desativação, reativação e troca de senha de conta da Diretoria, sem a senha |

**Arquivos (`arquivo`, Fase 2) [fixada na F2-S3, `V7__arquivos_e_fotos.sql`]**

| Tabela | Colunas principais | Constraints e índices |
|---|---|---|
| `arquivo` | `id` uuid PK (não sequencial, para não ser adivinhado) · `finalidade` (`FOTO_PRODUTO`/`FOTO_BANCA`/`FOTO_ASSOCIADO`/`COMPROVANTE`/`DOCUMENTO_MURAL`/`PLANTA`) · `tipo_conteudo` (`image/jpeg` ou `application/pdf`) · `tamanho_bytes` · `sha256` · `conteudo` bytea · `miniatura` bytea null (até 320 px, só em imagem) · `enviado_por_usuario_id` FK · `criado_em` | `CHECK finalidade IN (...)` · `CHECK tipo_conteudo IN (...)` · `CHECK tamanho_bytes = octet_length(conteudo)` · imagem até 1 MB, PDF até 5 MB · miniatura só em JPEG, até 256 KB · `sha256` com 64 hex |

Referências nas tabelas donas, cada uma com a migration da fatia que a usa: `produto.foto_arquivo_id` e `banca.foto_arquivo_id` (F2-S3), `lancamento.comprovante_arquivo_id` (F2-S4), `associado.foto_arquivo_id` (F2-S5), `comunicado.documento_arquivo_id` (F2-S6), e os campos `pix_nome_recebedor` e `pix_cidade` em `configuracao_associacao` (F2-S8). Trocar um arquivo grava um novo e apaga o antigo na mesma transação. **F2-S3:** `produto.foto_arquivo_id` e `banca.foto_arquivo_id` com FK para `arquivo` e índice único parcial (um arquivo serve a um dono só); remover o produto apaga a foto dele. **F2-S4:** `lancamento.comprovante_arquivo_id` (FK, índice único parcial) e `lancamento.comprovante_apagar_em` (quando a rotina apaga); o `CHECK` `ck_lancamento_comprovante` só aceita prazo com comprovante e fora de `EM_ABERTO`, e o exige nesse caso. O comprovante não tem miniatura. **F2-S5:** `associado.foto_arquivo_id` (FK, índice único parcial); a foto do associado tem miniatura e nunca é servida por `/public/imagens`. **F2-S6:** `comunicado.documento_arquivo_id` (FK, índice único parcial); o `CHECK` `ck_comunicado_documento_ativo` recusa documento em comunicado retirado. O PDF não tem miniatura.

### 3.3 Regras materializadas e jobs de dados

**Visibilidade da vitrine (`associado.visivel_vitrine`)**
- `visivel_vitrine = true` quando `status = 'ativo'`, **ou** quando `status = 'inadimplente'` e `hoje <= inadimplente_desde + tolerancia_dias` (PM-1).
- `inadimplente_desde` é o **vencimento mais antigo** entre os lançamentos `EM_ABERTO` já vencidos do associado.
- A coluna é recalculada **na hora** quando muda o status, quando há baixa ou estorno e quando a tolerância é alterada, e **todo dia** pela rotina diária (porque a tolerância expira com a passagem do tempo, sem nenhum evento).
- A mesma coluna decide se a banca aceita **novas reservas** (RN-STA, PM-3).

**Jobs agendados (`@Scheduled`, fuso `America/Sao_Paulo`)**
> **S9, alerta das rotinas:** `deploy/verificar-lgpd.sql` (e `scripts/verificar-lgpd.sh`, diário às 04:45) acusa rotina parada: reserva com dado pessoal além de 31 dias ou reserva aberta com prazo vencido há mais de 1 hora. **F2-S4:** também comprovante além do prazo há mais de 1 dia e comprovante sem lançamento. **F2-S5:** e foto de associado sem associado. **F2-S6:** e documento do mural sem comunicado. Provado por `InvariantesDeRotinasIT`. Sem migration e sem tabela de execução.

| Job | Quando | O que faz | Por que é seguro repetir |
|---|---|---|---|
| Expiração de reservas | a cada 5 min | `PENDENTE` com `fechamento_em` vencido vira `EXPIRADA`. `CONFIRMADA` vencida sem conclusão vira `ENCERRADA` | Atualização em massa condicionada ao estado atual |
| Inadimplência e visibilidade | diário, 00:10 | Marca `ativo` → `inadimplente` quando há lançamento vencido, devolve a `ativo` quando não há, **nunca altera `suspenso`**, atualiza `inadimplente_desde` e recalcula `visivel_vitrine` de todos | Recalcula o estado correto a partir dos dados, não "incrementa" nada |
| Anonimização LGPD | diário, 03:30 | Para `reserva` com `criado_em` há mais de **30 dias** e `anonimizado_em IS NULL`: zera `cliente_nome`, `cliente_telefone` e `observacao` e grava `anonimizado_em`. Processa em **lotes** (ex.: 500) | A condição `anonimizado_em IS NULL` impede reprocessar |
| Apagar comprovantes (**Fase 2, F2-S4**) | diário, 03:45 (antes do backup das 04:30) | Apaga o comprovante de lançamentos com `comprovante_apagar_em` vencido (baixa ou cancelamento há mais de **90 dias**, RN-ARQ-06) e limpa a referência. Estorno limpa o prazo. Lotes (`feira.rotinas.lote-anonimizacao`, `FOR UPDATE SKIP LOCKED`), catch-up ao iniciar, alerta em `verificar-lgpd.sql`. `ApagarComprovantes`, provado por `ApagarComprovantesIT` | A condição "tem comprovante" impede reprocessar |

- **Recuperação:** ao iniciar a aplicação, os jobs rodam **uma vez** (catch-up). Se a máquina ficou desligada na hora agendada, nada se perde.
- **Idempotência garante a segurança** de execução duplicada. Com uma única instância (AR-9), não há necessidade de ShedLock ou Quartz.
- Toda mudança de status feita pelo job grava linha em `associado_status_hist` com `origem = 'SISTEMA'`.
- **Defesa em consulta:** as regras de confirmar/recusar também comparam `fechamento_em` com o relógio. Uma reserva vencida é tratada como expirada mesmo que o job ainda não tenha rodado.

### 3.4 Máquina de estados da reserva

| De | Para | Quem | Observação |
|---|---|---|---|
| (criação) | `PENDENTE` | Cliente | |
| `PENDENTE` | `CONFIRMADA` | Feirante | Repetir a ação é **no-op** (200) |
| `PENDENTE` | `RECUSADA` | Feirante | Idem |
| `PENDENTE` | `EXPIRADA` | Job | Fim do dia de feira |
| `CONFIRMADA` | `CONCLUIDA` | Feirante | Retirada feita |
| `CONFIRMADA` | `ENCERRADA` | Job | Fim do dia sem conclusão |
| qualquer outra | qualquer | n/a | **409** com código de negócio |

### 3.5 Migrations (Flyway)

| Migration | Conteúdo |
|---|---|
| `V1__identidade_e_associacao` | `usuario`, `associado`, `associado_status_hist`, `setor`, `box`, `box_vinculo`, `feira_dia`, `configuracao_associacao` |
| `V2__catalogo` | `banca`, `categoria`, `produto` e extensão `pg_trgm` com os índices de busca |
| `V3__cobranca_e_comunicados` | `lancamento`, `comunicado`, `comunicado_leitura`. **Na prática a S6 criou `V4__cobranca.sql`** (D-1): `lancamento` e as colunas de cobrança de `configuracao_associacao` (valor, dia, tolerância, Pix, WhatsApp); `comunicado` e `comunicado_leitura` vieram na S8, em **`V5__comunicados.sql`** (D-1), com `CHECK` de visibilidade e de validade e chave composta em `comunicado_leitura` |
| `V4__reservas` | `reserva`, `reserva_item` e índices dos jobs. **Na prática foi a `V3__reservas`** (migrations por ordem de chegada, D-1), e a S5 não criou migration: usa os índices e o `CHECK` da `V3` |
| `V5__auditoria` | `auditoria` |
| `V6__dados_iniciais` | linha única de `configuracao_associacao` e as categorias iniciais (alimentos, hortifrúti, cosméticos, roupas, utilidades, outros) |

- **D-1 (aprovada):** as migrations são numeradas **em ordem incremental, conforme cada fatia do plano do PO entra**, mantendo os mesmos conceitos da tabela acima. O resultado esperado são 5 arquivos: (1) identidade e associação **mais** `auditoria`; (2) catálogo **mais** categorias iniciais; (3) reservas **mais** `configuracao_associacao` (tabela e linha única, que só chega quando a S4 a consome); (4) lançamentos; (5) comunicados. A V5 e a V6 acima deixam de existir como arquivos próprios. Nenhuma tabela, coluna ou índice muda, e o plano detalhado está em `docs/po-execution-plan.md`, seção 3.4.
- Migrations são **imutáveis** depois de aplicadas em ambiente compartilhado. Mudança nova vira migration nova.
- A primeira conta da Diretoria **não** vem de migration (para não versionar senha). Um comando de inicialização cria a conta a partir de variáveis de ambiente quando não existe nenhum usuário `DIRETORIA` [Premissa AR-2]. **Fase 2:** as demais contas são criadas pela própria Diretoria (US-41); a variável só serve para a primeira.
- **Fase 2:** as migrations continuam por ordem de chegada (D-1), a partir da `V6` (F2-S1). A ordem prevista está em `docs/fase-2-plano.md`, seção 4.3.
- **F2-S1 (feita):** `V6__contas_da_diretoria.sql` adiciona `usuario.nome` (até 120 caracteres), dá o nome "Diretoria" à conta que já existia e cria o `CHECK` `ck_usuario_nome_diretoria` (conta da Diretoria precisa de nome; feirante não). Nenhuma tabela nova. O servidor também recusa `/admin/**` com 403 `TROCA_DE_SENHA_PENDENTE` enquanto a conta da Diretoria tem troca de senha pendente (claim `trc` no token, Q-1).
- **F2-S3 (feita):** `V7__arquivos_e_fotos.sql` cria `arquivo` (com a miniatura) e as colunas `foto_arquivo_id` de `produto` e `banca`. O módulo `arquivo` expõe só `arquivo.api` (`Arquivos`, `Finalidade`, `CorpoDoEnvio`, `ErrosDeFoto`); a regravação (`RegravadorDeImagem`, Java ImageIO, sem biblioteca nova) e o JDBC ficam em `arquivo.service`, que ninguém de fora usa (`ArquiteturaTest`).
- **F2-S4 (feita):** `V8__comprovante_do_lancamento.sql` adiciona `comprovante_arquivo_id` e `comprovante_apagar_em` ao `lancamento`, com o `CHECK` e os índices da seção 3.2. `Finalidade.COMPROVANTE` passa a ser usada; o comprovante é guardado sem miniatura. Detalhe em `docs/f2-s4-comprovante-no-informar-pagamento.md`.
- **F2-S5 (feita):** `V9__foto_do_associado.sql` adiciona `associado.foto_arquivo_id` (FK para `arquivo`, índice único parcial). `Finalidade.FOTO_ASSOCIADO` passa a ser usada, com miniatura. Trocar ou remover bloqueia a linha do associado (`FOR UPDATE`) para nenhum arquivo ficar solto. Detalhe em `docs/f2-s5-foto-na-carteirinha.md`.
- **F2-S6 (feita):** `V10__documento_do_comunicado.sql` adiciona `comunicado.documento_arquivo_id`. `Finalidade.DOCUMENTO_MURAL` passa a ser usada, sem miniatura. Anexar, trocar, remover e retirar bloqueiam a linha do comunicado (`FOR UPDATE`); retirar apaga o arquivo na mesma transação. Detalhe em `docs/f2-s6-documentos-no-mural.md`.
- **F2-S7 (feita):** sem migration. `cobranca` lê os lançamentos do mês (desde 19/12/2026, por decisão do dono: os pagos pela data do pagamento, com o mês de referência; os em aberto e cancelados pelo vencimento, `docs/plano-cobranca-pos-paga.md` seção 11) e pede à associação, por `associacao.api.DadosDoAssociado.inadimplentesESuspensos()`, quem está inadimplente ou suspenso hoje (sem telefone), o que mantém o sentido `cobranca → associacao` (AR-10). Baixar a planilha registra `PLANILHA_BAIXADA` na auditoria (entidade `planilha_cobranca`, id `AAAAMM`, detalhe com o mês e a quantidade de linhas). Detalhe em `docs/f2-s7-relatorio-financeiro-simples.md`.
- **F2-S8 (feita):** `V11__pix_copia_e_cola.sql` adiciona `pix_nome_recebedor` e `pix_cidade` a `configuracao_associacao`. O servidor monta o Pix Copia e Cola estático (BR Code com valor, identificador `LANC` + id do lançamento e CRC16) em `PixCopiaECola` (hoje em `shared.util`, ver Pix da banca), sem biblioteca nova; a chave é reconhecida e escrita no formato do padrão por `shared.util.ChavePix`. Nada é gravado: o código sai a cada leitura dos lançamentos do feirante. Detalhe em `docs/f2-s8-pix-copia-e-cola.md`.
- **Posição do box (V20):** `box.latitude` e `box.longitude` (`numeric(9,6)`, as duas ou nenhuma, na faixa do mapa). O feirante marca a dos boxes vinculados a ele e a Diretoria a de qualquer um; a vitrine, a reserva criada e o acompanhamento trazem a posição lida de hoje. Detalhe em `docs/plano-posicao-do-box.md`.
- **Pix da banca (etapa 1):** `V18__pix_da_banca.sql` adiciona `pix_chave`, `pix_titular`, `pix_cidade` e `pix_alterado_em` a `banca`, e `valor_pix` e `pago_em` a `reserva`. Trocar a chave pede o PIN (`auth.api.ConfirmacaoDoPin`, transação própria, 5 erros travam). `PixCopiaECola` foi para `shared.util`, porque a cobrança (`LANC` + id) e a reserva (`RES` + código) geram o código. A página pública da reserva só mostra o Pix com a reserva confirmada e não paga; o feirante marca como paga depois de conferir o extrato. Detalhe em `docs/pix-da-banca.md`.
- **F2-S9 (feita):** sem migration. `reserva.service.AcompanhamentoDaReserva` lê, pelo código, só estado, banca, dia, horário e itens (nunca nome, telefone nem observação) e responde 404 para reserva anonimizada ou criada há 30 dias ou mais. A banca vem de `feirante.api.BancaParaReserva.porId`, que também mostra a banca oculta. Detalhe em `docs/f2-s9-acompanhamento-da-reserva.md`.
- **F2-S10 (feita):** sem migration. `comunicado.service.PainelDeLeitura` conta as leituras em `comunicado_leitura` e pede à associação, por `associacao.api.ContatosDosAssociados.todos()`, nome e telefone de todos os associados (qualquer status), numa só transação `REPEATABLE READ`, para lidos + quem não leu = total. A interface é nova para `DadosDoAssociado` continuar sem telefone; o sentido `comunicado → associacao` se mantém (AR-10). O painel não grava nada. Detalhe em `docs/f2-s10-painel-de-leitura.md`.
- A extensão `pg_trgm` exige permissão no banco. Se não for possível, o fallback é a busca por `LIKE` sem índice trigram, aceitável no volume do MVP (ADR-11).

### 3.6 Dimensionamento esperado
Cerca de 200 associados, poucos milhares de produtos e algumas centenas de reservas por semana. Uma instância da API e um PostgreSQL pequeno atendem com folga. Nenhum índice acima é para escala, e sim para manter as consultas dos jobs e da busca previsíveis.

---

## 4. Segurança, Autenticação e Proteção Pública

### 4.1 Perfis e superfícies da API

| Prefixo | Quem acessa | Regra |
|---|---|---|
| `/api/v1/public/**` | Qualquer pessoa | Sem login. **Rate limit** por IP |
| `/api/v1/auth/**` | Qualquer pessoa (login) ou autenticado (trocar PIN) | Rate limit rígido e bloqueio por conta |
| `/api/v1/feirante/**` | Perfil `FEIRANTE` | O associado vem **sempre do token**, nunca de parâmetro de URL |
| `/api/v1/admin/**` | Perfil `DIRETORIA` | |

Esse desenho permite proteger por **prefixo de rota** no Spring Security, com poucas regras, e reduz a chance de esquecer a proteção de um endpoint novo. Qualquer rota fora desses prefixos é negada por padrão.

**Autorização por posse:** nenhum endpoint de feirante recebe `associadoId` ou `bancaId` do cliente. O serviço obtém o associado do token e busca a banca a partir dele. Acessar o recurso de outro associado é, por construção, impossível, e recursos por `id` (produto, reserva, lançamento) são sempre filtrados pelo dono.

### 4.2 Autenticação

| Aspecto | Decisão |
|---|---|
| Diretoria | Login por **e-mail + senha** (mínimo 10 caracteres), endpoint próprio [Premissa AR-1] |
| Feirante | Login por **telefone (WhatsApp) + PIN numérico de 6 dígitos** (PRD D1, PM-5). Sem CPF |
| Hash | **BCrypt** (custo 11). Antes do BCrypt, o PIN passa por **HMAC-SHA-256 com um segredo ("pepper") fora do banco**. Um vazamento só do banco não permite quebrar PINs de 6 dígitos offline [Premissa AR-3] |
| Política de PIN | 6 dígitos. Rejeita sequências e repetições triviais (000000, 123456, 111111...) |
| PIN inicial | Definido pela Diretoria, com `deve_trocar_senha = true`. O primeiro login exige trocar |
| Reset de PIN | Pela Diretoria (sem SMS). Incrementa `versao_token` e exige nova troca |
| Bloqueio | **5 falhas seguidas** bloqueiam a conta por **15 min** (`bloqueado_ate`). O contador zera no sucesso |
| Mensagens | Erro de login sempre genérico ("Telefone ou PIN inválidos"), sem revelar qual campo falhou |
| Contas da Diretoria (**Fase 2**) | Uma conta por pessoa. Conta nova nasce com `deve_trocar_senha = true`. Trocar a senha ou desativar a conta incrementa `versao_token`, o que derruba as sessões abertas. A última conta ativa não pode ser desativada. Sem recuperação de senha por e-mail; a redefinição por outra pessoa da Diretoria é a Q-2 da F2-S1 |

### 4.3 JWT

| Aspecto | Decisão |
|---|---|
| Emissão | O próprio monólito emite e valida. Spring Security como **resource server** com chave simétrica **HS256**, segredo de 256 bits em variável de ambiente (sem JWKS, pois só há um emissor e um consumidor) |
| Claims | `sub` (id do usuário), `perfil`, `associadoId` (feirante), `ver` (versão do token), `iat`, `exp` |
| Validade | **Feirante: 30 dias** (PM-5, para não deslogar na feira). **Diretoria: 8 horas** [Premissa AR-4] |
| Revogação | A cada requisição, o filtro confere `ver` com `usuario.versao_token` e `ativo`. Trocar o PIN, resetar o PIN ou desativar a conta invalida tokens antigos. O custo é uma busca por chave primária, irrelevante na escala do MVP |
| Armazenamento no cliente | Cabeçalho `Authorization: Bearer`, token guardado no armazenamento do navegador. Risco de XSS aceito e mitigado por CSP restritiva, sem scripts de terceiros e sanitização padrão do Angular (ADR-3) |
| Sem refresh token | Evita fluxo de renovação que quebraria a fila de escrita em 4G instável. Ao expirar, o app pede novo login **sem perder a fila** |

### 4.4 Proteção dos endpoints públicos (sem cadastro)

Limites por IP, em memória (ADR-10). Valores iniciais configuráveis por propriedade:

| Rota | Limite | Resposta ao exceder |
|---|---|---|
| `POST /public/bancas/{id}/reservas` | 5 por minuto e 20 por hora, por IP | **429** + `Retry-After` |
| `GET /public/**` (vitrine, busca) | 120 por minuto, por IP | 429 |
| `GET /public/reservas/{codigo}` (**F2-S9**) | 20 por minuto (era 5; a tela ao vivo busca de novo a cada aviso), por IP, contador próprio (`FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO`), contando código existente ou não; também conta no limite da vitrine. Não gasta o limite da criação de reserva | **429** + `Retry-After` |
| `GET /public/imagens/**` (**F2-S3**) | 600 por minuto, por IP, contador próprio (`FEIRA_LIMITE_IMAGEM_POR_MINUTO`): uma página com 50 miniaturas não gasta o limite da vitrine | 429 |
| `POST /auth/*/login` | 10 por minuto, por IP (além do bloqueio por conta) | 429 |

Os contadores em memória expiram com a janela: um IP sem tentativas recentes sai da contagem na limpeza periódica, e há um teto de IPs contados ao mesmo tempo (50 mil). Com o teto cheio, um IP novo recebe **429** até a próxima limpeza, e os IPs já contados seguem normalmente.

Defesas adicionais na reserva pública:
- **Limite de negócio:** no máximo **3 reservas `PENDENTE`** por telefone e por banca (padrão configurável, RN-RES-08). Resposta **422** com código `LIMITE_RESERVAS_PENDENTES`.
- **Validação estrita:** telefone no formato brasileiro, nome e observação com tamanho máximo, até **20 itens** por reserva, apenas produtos `disponível` da própria banca.
- **Elegibilidade:** banca oculta ou suspensa responde como **404** (RN-STA-05), sem revelar que existe.
- **Campo isca (honeypot)** no formulário, rejeitado em silêncio, como defesa barata contra robôs. Sem CAPTCHA, que prejudicaria a UX de campo e traria terceiros [Premissa AR-6].
- **IP real:** o IP do cliente só é lido de `X-Forwarded-For` quando a requisição vem do proxy confiável. Sem isso, o limite por IP seria burlável.

### 4.5 Cabeçalhos e transporte
- **HTTPS obrigatório** no proxy, com HSTS.
- Cabeçalhos: `Content-Security-Policy` restritiva (sem inline e sem origens externas), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` mínima.
- **Sem CORS**: o proxy serve o frontend e a API na **mesma origem**.
- Respostas de erro no formato **RFC 7807** (`application/problem+json`), sem stack trace e sem detalhes internos.

### 4.6 LGPD na arquitetura
| Tema | Decisão |
|---|---|
| Minimização | Sem CPF. Cliente informa nome, telefone e horário. **Fase 2:** arquivos só nas finalidades da RN-ARQ-01; imagens regravadas sem metadados (como a localização); CSV financeiro sem telefone |
| Foto do associado (**Fase 2**) | Dado pessoal. Só o próprio associado e a Diretoria veem, nunca por endpoint público. Só a Diretoria põe, troca e remove. No aparelho, fica no IndexedDB e é apagada no logout (ADR-6) |
| Comprovante (**Fase 2**) | Pode ter dados bancários de quem pagou. Só o dono do lançamento e a Diretoria veem. Apagado em 90 dias após a baixa ou o cancelamento (job da seção 3.3) |
| Retenção | Anonimização automática aos **30 dias** (job da seção 3.3), com índice próprio. O aviso na tela de reserva informa finalidade e prazo (RNF-SEG-08) |
| Exposição pública | A vitrine só expõe nome e descrição da banca, setor, box, WhatsApp comercial e produtos. Nome e telefone **do associado** não aparecem em endpoints públicos |
| Logs | **Nunca** registram telefone, nome ou PIN completos. Telefones são mascarados (ex.: `+55 11 *****-1234`) |
| Auditoria | `auditoria` não guarda dados de clientes |
| Backup | `pg_dump` diário com retenção definida e **teste de restauração** antes do piloto. Backups contêm dados de reservas ainda não anonimizadas, então a retenção do backup não deve exceder em muito os 30 dias [Premissa AR-7] |

> **S9, backup e restauração:** `pg_dump -Fc` às 04:30 (depois da anonimização das 03:30), retenção de 14 dias (`FEIRA_BACKUP_RETENCAO_DIAS`), arquivo com permissão 600. Restaurar só por `deploy/scripts/restaurar.sh`: tráfego fechado, a partida do backend reexecuta expiração e anonimização (idempotente) e o tráfego só abre com `verificar-lgpd.sql` em zero. Provado por `RestauracaoDeBackupIT` e pelo job `operacao` da CI. Passo a passo: `docs/operacao.md`.

### 4.7 Auditoria
Mudanças de status (`associado_status_hist`), valores e configuração, baixas, estornos e cancelamentos registram autor, data e ação (RN-ASS-05, RN-MEN-09, RNF-SEG-07).

---

## 5. Estratégia PWA e Resiliência a 4G Instável

### 5.1 O que fica em cada camada de cache

| Conteúdo | Mecanismo | Estratégia |
|---|---|---|
| Código da aplicação (HTML, JS, CSS, ícones) | **Service Worker** (`@angular/service-worker`) | Pré-carregado. Nova versão avisa o usuário e atualiza ao recarregar |
| Leituras **públicas** (`/public/**`: vitrine, produtos, categorias, dias da feira, comunicados públicos) | Service Worker, grupo de dados | **Rede primeiro** com limite de espera curto (ex.: 3 s) e **cache como reserva**. Idade máxima do cache de 1 dia. Com conexão, o dado nunca fica mais velho que 5 min (RNF-PWA-03) |
| Leituras **autenticadas** (carteirinha, reservas, lançamentos, comunicados internos) | **IndexedDB** gerenciado pelo app | Grava ao carregar e lê do cache quando offline, sempre com o carimbo **"Atualizado em dd/mm hh:mm"**. **Limpo no logout** |
| Escritas do feirante | Fila no **IndexedDB** | Seção 5.3 |

Dados pessoais autenticados ficam fora do cache do Service Worker de propósito. Assim o app controla o carimbo de atualização e apaga tudo no logout, o que importa em celular compartilhado (ADR-6).

> **S9:** a Carteirinha passou a ter cache no IndexedDB (chave `carteirinha`, por associado, com "Atualizado em", apagado no logout; **F2-S5:** a miniatura da foto fica na chave `carteirinha-foto`, com o id dela, e sai junto). O app avisa "Há uma versão nova do app. Atualizar" (`SwUpdate`) e guarda o convite de instalação do navegador (`PwaService`, dispensável e fora da Carteirinha). **`E01-REQ-21` lê-se como "nenhum dado pessoal autenticado no cache do Service Worker"**, mantido o cache de `/public/**`; `e2e/testes/pwa-instalavel.spec.ts` confere o Cache Storage depois de usar todas as telas do feirante e a instalabilidade pelo próprio Chrome.

### 5.2 Cabeçalhos HTTP que ajudam em 4G
- **ETag** nas leituras públicas (resposta **304** sem corpo quando nada mudou) e `Cache-Control` curto (ex.: 60 s). **F2-S9:** a consulta da reserva pelo código sai com `Cache-Control: no-store` (o estado muda quando o feirante responde); a tela guarda a última leitura no próprio aparelho (`localStorage`, `feira:acompanhamento:CODIGO`) até o link vencer, e mostra "Atualizado em" quando a rede falha.
- Compressão (gzip e brotli) no proxy.
- Respostas **enxutas**: listas paginadas (padrão 20, máximo 50), sem campos que a tela não usa. **F2-S3:** as listas trazem só o `fotoId`; a imagem vem à parte, com `Cache-Control: public, max-age=86400` e ETag, e o Service Worker guarda as fotos no grupo `fotos-publicas` (cache primeiro, 1 dia, até 200). As listas usam a miniatura (até 320 px); só o topo da página da banca usa a grande (até 1280 px).

### 5.3 Fila de escrita com feedback claro

**Quais ações entram na fila** (apenas feirante): alternar disponibilidade, confirmar, recusar ou concluir reserva, informar pagamento e marcar comunicado como lido.

**O que não entra:** login, qualquer ação da Diretoria (feita online, em geral com computador) e a reserva do cliente (tem fluxo próprio, 5.4).

**Registro na fila:** identificador local, tipo, método e rota, corpo, estado, número de tentativas, próxima tentativa e último erro.

| Estado visível | Texto e ícone | Quando |
|---|---|---|
| Pendente de envio | "Pendente de envio" com ícone de relógio | Gravada na fila, ainda não confirmada pelo servidor |
| Enviado | "Enviado" com ícone de confere | Servidor respondeu com sucesso |
| Falhou | "Falhou. Toque para tentar de novo" com ícone de alerta | Tentativas esgotadas ou rejeição do servidor |

**Regras**
1. **Ordem FIFO por aparelho.** A fila para no primeiro erro de rede e segue só depois de resolvê-lo, para não reordenar ações (ex.: indisponível e depois disponível).
2. **Quando tenta enviar:** ao abrir o app, no evento de volta da conexão, ao voltar para o primeiro plano e por temporizador com **espera crescente**: 5 s, 30 s, 2 min, 5 min e 10 min. São **5 tentativas em mais de 10 minutos** (RNF-RES-02). Depois marca "Falhou".
3. **Classificação do erro:** rede, tempo esgotado e 5xx são retentáveis. **4xx** não é (ex.: 409 "reserva já expirou") e marca "Falhou" **na hora**, com o motivo em português simples.
4. **401:** pausa a fila, pede novo login e **mantém** as ações pendentes.
5. **Nunca mostrar "salvo" antes da confirmação.** A tela pode mostrar o novo valor como **provisório**, sempre junto do selo "Pendente de envio" (RNF-RES-03).
6. **Sem Background Sync API.** Não há suporte em todos os navegadores móveis (notadamente iOS), então a fila **só envia com o app aberto** ou voltando ao primeiro plano. A tela de pendências deixa isso claro.
7. **Tela de pendências:** lista a fila, mostra o estado de cada ação e permite tentar de novo ou descartar uma ação que falhou.

> **S9, pendências:** `/pendencias` (T-F11) lista a fila em ordem com descrição legível, estado, motivo, "Tentar de novo" e "Descartar" (com a consequência), e diz que o envio só acontece com o app aberto. A faixa de conexão leva a ela ("N aguardando", "N ações falharam"). Depois de uma falha de rede o app confere a saúde em 5 s (antes, 30 s), para a escada de espera da fila valer. Medido em `fila-resiliencia.spec.ts` (20 sementes × 500 ações, relógio falso) e `resiliencia-intermitente.spec.ts` (navegador real).

### 5.4 Idempotência

**Princípio:** as operações foram desenhadas para serem **seguras de repetir**.

| Operação | Como é idempotente |
|---|---|
| Alternar disponibilidade | `PUT` com **valor absoluto** (`disponivel: true/false`), não um "alternar". Repetir produz o mesmo resultado |
| Confirmar, recusar, concluir reserva | Máquina de estados: repetir a ação já aplicada devolve **200** sem mudar nada. Ação incompatível devolve **409** |
| Informar pagamento | Marca o lançamento (data do primeiro informe preservada) e responde 200 |
| Marcar comunicado como lido | Chave primária composta, repetir não duplica |
| Gerar mensalidades do mês | Índice único parcial por associado e competência, repetir não duplica |

**Reserva pública (criação): `Idempotency-Key` obrigatório.**
1. O formulário gera um **UUID** ao abrir a tela e o reutiliza em **todas** as tentativas daquela reserva.
2. O servidor guarda a chave em `reserva.chave_idempotencia` (única) junto de um **hash do corpo**.
3. **Mesma chave e mesmo corpo:** devolve a **mesma reserva** com **201** e o cabeçalho `Idempotent-Replayed: true`. Nada é duplicado, mesmo que a primeira resposta tenha se perdido no 4G.
4. **Mesma chave e corpo diferente:** **409** com código `IDEMPOTENCY_KEY_REUSADA`.
5. **Chave ausente ou malformada:** **400**.
6. Requisições simultâneas com a mesma chave são resolvidas pela restrição única. A perdedora lê a reserva existente.

```mermaid
sequenceDiagram
  participant C as Cliente (PWA)
  participant A as API
  participant D as PostgreSQL
  C->>A: POST reserva (Idempotency-Key = K)
  A->>D: INSERT reserva (chave K)
  D-->>A: ok
  A--xC: resposta perdida (4G caiu)
  C->>A: mesmo POST (mesma chave K)
  A->>D: INSERT reserva (chave K)
  D-->>A: violação de unicidade
  A->>D: SELECT reserva da chave K
  A-->>C: 201 + Idempotent-Replayed (mesma reserva)
```

**Experiência do cliente ao reservar:** a tela mostra "Enviando...", repete a tentativa automaticamente até 3 vezes enquanto estiver aberta e, se não conseguir, **preserva o formulário** e mostra "Sem conexão. Toque para tentar de novo" (mesma chave). A reserva não vai para fila em segundo plano, porque um cliente anônimo pode fechar a página. Sucesso mostra o **código da reserva** e o botão de WhatsApp da banca.

### 5.5 Experiência de reconexão
- **Faixa fixa** no topo, em texto e ícone (não só cor): "Sem conexão. Você vê dados salvos" e, ao voltar, "Conexão restabelecida. Enviando N ações".
- Leitura offline sempre mostra **"Atualizado em..."**. Conteúdo nunca carregado mostra "Sem conexão. Tente novamente", sem erro técnico (US-37).
- Detecção de conexão por eventos do navegador e por uma chamada leve a `GET /api/v1/public/saude` (resposta **204**, sem corpo), porque o aparelho pode indicar "online" sem ter rede útil.
- Todas as chamadas têm **tempo limite** e mensagem amigável, sem tela travada (RNF-RES-06).

### 5.6 Desempenho e bundle
| Meta | Como a arquitetura atende |
|---|---|
| JS inicial ≤ 300 KB comprimido, LCP ≤ 3 s em Slow 4G | Rotas sob demanda por área, sem biblioteca de UI pesada, sem fontes ou scripts externos, orçamento de bundle com falha de build, checagem de tamanho na CI |
| Toque ≥ 48 px | Tokens de design e componentes base (`botão grande`) usados em todas as telas |
| Contraste ≥ 7:1 | Paleta de tokens validada, status sempre com texto e ícone, verificação de contraste na CI |
| Instalável | `manifest.webmanifest` e Service Worker. Convite de instalação discreto (US-39) |

---

## 6. Contratos Principais da API REST

Base: **`/api/v1`**. JSON em UTF-8. Autenticação por `Authorization: Bearer <token>`.

### 6.1 Convenções
| Tema | Regra |
|---|---|
| Paginação | `?page=0&size=20` (máximo 50). Resposta: `{content, page, size, totalElements}` |
| Erros | `application/problem+json` com `type`, `title`, `status`, `detail`, **`codigo`** (estável, para a tela traduzir em português simples) e `campos` (erros de validação) |
| Datas e horas | Datas `YYYY-MM-DD`, horários `HH:mm`, instantes em ISO-8601 com fuso |
| Valores | Numéricos com 2 casas, BRL |

**Códigos de status**
| Status | Uso |
|---|---|
| 200 / 201 / 204 | Sucesso (201 em criação, 204 sem corpo) |
| 400 | JSON inválido, falha de Bean Validation (com `campos`), cabeçalho obrigatório ausente |
| 401 | Não autenticado ou token inválido, expirado ou revogado |
| 403 | Autenticado, mas sem o perfil necessário |
| 404 | Não encontrado, ou **não visível** para quem pergunta (inclui recurso de outro associado) |
| 409 | Conflito de estado ou unicidade (telefone repetido, box já vinculado, reserva em estado incompatível, chave de idempotência reutilizada) |
| 422 | Regra de negócio violada, com `codigo` |
| 423 | Conta temporariamente bloqueada (com `Retry-After`) |
| 429 | Limite de requisições (com `Retry-After`) |

**Códigos de negócio principais:** `TELEFONE_JA_CADASTRADO`, `BOX_JA_VINCULADO`, `PIN_FRACO`, `RESERVA_BLOQUEADA`, `SEM_DIA_DE_FEIRA`, `HORARIO_FORA_DO_FUNCIONAMENTO`, `LIMITE_RESERVAS_PENDENTES`, `PRODUTO_INDISPONIVEL`, `RESERVA_EXPIRADA`, `RESERVA_ENCERRADA`, `LANCAMENTO_JA_PAGO`, `CATEGORIA_EM_USO`, `SETOR_COM_BOXES`, `IDEMPOTENCY_KEY_REUSADA`.

### 6.2 Autenticação e conta (E01)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| POST | `/auth/feirante/login` | Público | `{telefone, pin}` → `{accessToken, expiraEm, deveTrocarPin}` | 200 · 401 · 423 · 429 |
| POST | `/auth/diretoria/login` | Público | `{email, senha}` → `{accessToken, expiraEm}` | 200 · 401 · 423 · 429 |
| PUT | `/auth/pin` | Feirante | `{pinAtual, pinNovo}` troca o PIN e invalida tokens antigos | 204 · 401 · 422 (`PIN_FRACO`) |
| GET | `/auth/me` | Feirante, Diretoria | Perfil e dados básicos do usuário | 200 · 401 |

### 6.3 Associados, carteirinha e acesso (E01, painel Diretoria)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| POST | `/admin/associados` | Diretoria | `{nome, telefone, pinInicial?}` cria associado `ativo` e o acesso do feirante. Se `pinInicial` for omitido, o sistema **gera** um PIN e o devolve **uma única vez** (Q-5). **A banca não é criada aqui** (D-2) | 201 · 400 · 409 (`TELEFONE_JA_CADASTRADO`) · 422 (`PIN_FRACO`) |
| GET | `/admin/associados` | Diretoria | Filtros `status`, `q`, `pagamentoInformado`, paginado, com valor em aberto | 200 |
| GET | `/admin/associados/{id}` | Diretoria | Detalhe com boxes e situação | 200 · 404 |
| PUT | `/admin/associados/{id}` | Diretoria | `{nome, telefone}` | 200 · 400 · 409 |
| PATCH | `/admin/associados/{id}/status` | Diretoria | `{status, motivo}` altera status e recalcula visibilidade | 200 · 404 · 422 |
| PUT | `/admin/associados/{id}/pin` | Diretoria | `{pinNovo?}` redefine o PIN (troca obrigatória no próximo login). Se `pinNovo` for omitido, o sistema **gera** um PIN e o devolve **uma única vez** (Q-5) | 200 (PIN gerado, devolvido uma vez) · 204 (PIN informado) · 422 |
| GET | `/admin/associados/{id}/historico-status` | Diretoria | Mudanças de status com autor, data e origem | 200 |
| GET | `/feirante/carteirinha` | Feirante | `{nome, telefone, status, boxes:[{numero, setor}], atualizadoEm, fotoId?}` (`fotoId` desde a F2-S5, ausente sem foto) | 200 · 401 |
| PUT / DELETE / GET | `/admin/associados/{id}/foto` | Diretoria | **F2-S5 (US-07, DF-8).** O corpo do PUT é a foto (JPEG ou PNG, até 1 MB), regravada sem metadados; troca a anterior. PUT e DELETE devolvem a ficha (com `fotoId`). O GET devolve a miniatura com `Cache-Control: no-store`. A ficha (`GET /admin/associados/{id}`) traz `fotoId`. Só com conexão, fora da fila (DF-7) | 200 · 400 `FOTO_INVALIDA` · 404 · 413 `FOTO_GRANDE_DEMAIS` |
| GET | `/feirante/carteirinha/foto` | Feirante | **F2-S5.** A miniatura da própria foto (associado do token, INV-4), com `no-store`. O app guarda uma cópia no IndexedDB (chave `carteirinha-foto`), apagada no logout. Nenhuma rota pública entrega a foto do associado | 200 · 404 |

### 6.4 Boxes, setores e dias de feira (E02)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET / POST | `/admin/setores` | Diretoria | Lista e cria setor | 200 · 201 · 409 |
| PUT / DELETE | `/admin/setores/{id}` | Diretoria | Edita e remove setor | 200 · 204 · 422 (`SETOR_COM_BOXES`) |
| GET / POST | `/admin/boxes` | Diretoria | Lista e cria box `{numero, setorId}` | 200 · 201 · 409 |
| PUT | `/admin/boxes/{id}` | Diretoria | Edita box | 200 · 404 · 409 |
| PUT | `/admin/boxes/{id}/valor` | Diretoria | `{valorIndividual}` (nulo volta ao padrão) | 200 · 400 |
| PUT | `/admin/boxes/{id}/posicao` | Diretoria | `{latitude, longitude}` do box no mapa (as duas nulas apagam). `docs/plano-posicao-do-box.md` | 200 · 400 · 404 |
| GET | `/feirante/boxes` | Feirante | Os boxes dele com a posição no mapa | 200 |
| PUT / DELETE | `/feirante/boxes/{id}/posicao` | Feirante | Marca ou apaga a posição de um box **dele**; outro box responde 404 | 200 · 204 · 400 · 404 |
| POST | `/admin/boxes/{id}/vinculo` | Diretoria | `{associadoId}` vincula | 201 · 404 · 409 (`BOX_JA_VINCULADO`) |
| DELETE | `/admin/boxes/{id}/vinculo` | Diretoria | Desvincula e preserva o histórico | 204 · 404 |
| GET | `/public/feira` | Público | Dias e horários ativos e **próximo dia de feira** | 200 |
| PUT | `/admin/feira/dias` | Diretoria | Substitui a lista `[{diaSemana, abertura, fechamento, ativo}]` | 200 · 400 (fechamento ≤ abertura) |

### 6.5 Configuração, mensalidades e pagamento (E03)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET / PUT | `/admin/configuracao` | Diretoria | `{valorPadraoBox, diaVencimento, toleranciaDias, chavePix, whatsappAssociacao, limiteReservasPendentes, pixNomeRecebedor, pixCidade}` (a alteração é auditada; **a S6 só grava**: o recálculo de visibilidade pela tolerância é da S7. Pix, WhatsApp, nome do recebedor e cidade não vão para a auditoria, só a marca de alterado). **F2-S8:** a resposta traz também `pixComValor: {ativo, tipoChave?, chaveNoCodigo?, pendencias[]}` | 200 · 400 |
| GET | `/admin/mensalidades/previa?competencia=AAAA-MM` | Diretoria | S6: `{competencia, vencimento, associadosAbrangidos, valorTotal, jaGeradas, ignoradasPorMotivo}`; não grava nada | 200 · 400 · 422 (`CONFIGURACAO_INCOMPLETA`, com `faltando`) |
| POST | `/admin/mensalidades/geracao` | Diretoria | `{competencia: "AAAA-MM"}` → `{criadas, ignoradas, ignoradasPorMotivo}` (motivos `SUSPENSO`, `JA_GERADA`, `SEM_BOX`, `ISENTO`). **Idempotente** | 200 · 400 · 422 (`CONFIGURACAO_INCOMPLETA`) |
| POST | `/admin/lancamentos` | Diretoria | Taxa avulsa `{associadoId, descricao, valor, vencimento}` | 201 · 400 · 404 |
| GET | `/admin/lancamentos` | Diretoria | Filtros `associadoId`, `estado` (`EM_ABERTO`, `VENCIDO`, `PAGO`, `CANCELADO`; `EM_ABERTO` inclui os vencidos), `competencia`; `pagamentoInformado` fica para a S7 | 200 |
| POST | `/admin/lancamentos/{id}/baixa` | Diretoria | `{dataPagamento, forma, observacao}` → `PAGO`; **o recálculo de status é da S7**; não aceita data futura | 200 · 400 · 404 · 409 (`LANCAMENTO_JA_PAGO`, `LANCAMENTO_ESTADO_INCOMPATIVEL`) |
| POST | `/admin/lancamentos/{id}/estorno` | Diretoria | Volta a `EM_ABERTO`, auditado | 200 · 404 · 409 (`LANCAMENTO_ESTADO_INCOMPATIVEL`) |
| POST | `/admin/lancamentos/{id}/cancelamento` | Diretoria | `CANCELADO`, auditado; cancelado não reabre | 200 · 404 · 409 (`LANCAMENTO_ESTADO_INCOMPATIVEL`) |
| GET | `/feirante/situacao` | Feirante | `{status, inadimplenteDesde, diasToleranciaRestantes, visivelNaVitrine, totalEmAberto}` | 200 |
| GET | `/feirante/lancamentos` | Feirante | Lançamentos do próprio associado com estado e `vencido` calculado. **F2-S8:** os em aberto trazem `pixCopiaECola` (texto do Pix com o valor) quando a chave é reconhecida e há nome do recebedor e cidade | 200 |
| GET | `/feirante/pagamento` | Feirante | `{chavePix, whatsappAssociacao}` | 200 |
| POST | `/feirante/lancamentos/{id}/pagamento-informado` | Feirante | Marca "pagamento informado" e devolve `{informadoEm, whatsappAssociacao, mensagemSugerida}`. **Não dá baixa.** Idempotente | 200 · 404 |
| PUT / DELETE / GET | `/feirante/lancamentos/{id}/comprovante` | Feirante | **F2-S4.** O corpo do PUT é o print (JPEG ou PNG, até 1 MB), regravado sem metadados; troca o anterior e marca "pagamento informado" se ainda não estava. Devolve `{comprovanteId, informadoEm}`. PUT e DELETE só em aberto. O GET devolve a imagem com `Cache-Control: no-store`. Só com conexão, fora da fila (DF-7) | 200 · 400 `FOTO_INVALIDA` · 404 · 409 · 413 `FOTO_GRANDE_DEMAIS` |
| GET | `/admin/lancamentos/{id}/comprovante` | Diretoria | **F2-S4.** O print de qualquer lançamento, enquanto existir, com `no-store`. As listas de lançamentos trazem `comprovanteId`. Nenhuma rota pública entrega comprovante | 200 · 404 |

| GET | `/admin/resumo-do-mes?competencia=AAAA-MM` | Diretoria | **F2-S7 (US-50).** `{competencia, previsto, recebido, emAberto, vencido, cancelado, recebidoPorForma[], recebidoPorReferencia[], inadimplentesESuspensos[]}`; cada total é `{quantidade, total}`. O pago conta no mês da data do pagamento e o resto no mês do vencimento; `recebidoPorReferencia` traz `{referencia, quantidade, total}` (`referencia` "AAAA-MM" da mensalidade, nula nas taxas) (plano da cobrança pós-paga, seção 11). Previsto = recebido + em aberto; vencido é parte do em aberto, na data de hoje; cancelado fica à parte; as quatro formas vêm sempre, na ordem Pix, dinheiro, boleto, outro. A lista traz `{id, nome, status, inadimplenteDesde, emAberto}` de hoje, por nome, sem telefone. Competência de 12 meses atrás a 1 à frente | 200 · 400 |
| GET | `/admin/resumo-do-mes/planilha?competencia=AAAA-MM` | Diretoria | **F2-S7 (US-51).** CSV `text/csv;charset=UTF-8` com BOM, separador `;`, CRLF, campos entre aspas, valor `1234,50` e datas `dd/mm/aaaa`; `attachment; filename="cobranca-AAAA-MM.csv"`, `no-store`. Uma linha por lançamento do mês (pago pela data do pagamento; em aberto e cancelado pelo vencimento), por nome: nome, boxes vigentes, tipo, descrição, referente a (competência), vencimento, valor, situação, data e forma da baixa. Sem telefone, observação, autor da baixa ou comprovante; texto que começa com `=`, `+`, `-` ou `@` ganha um apóstrofo. Auditado (`PLANILHA_BAIXADA`) | 200 · 400 |

O botão "Copiar chave Pix" é uma ação local do app sobre `chavePix`. Não há endpoint para copiar. **F2-S8:** "Copiar Pix com valor" também é local, sobre `pixCopiaECola` do lançamento; copiar não informa pagamento nem dá baixa.

### 6.6 Comunicados (E04)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| POST | `/admin/comunicados` | Diretoria | `{titulo, texto, visibilidade, validoAte}` | 201 · 400 |
| GET | `/admin/comunicados` | Diretoria | Lista paginada (`page`, `size`, `situacao` = TODOS/VIGENTE/VENCIDO/RETIRADO). Itens com `situacao`, `leituras` e `totalAssociados`, sem autor | 200 |
| PUT / DELETE | `/admin/comunicados/{id}` | Diretoria | Edita e retira. Retirar é definitivo; editar retirado dá `COMUNICADO_RETIRADO` | 200 · 204 · 404 · 409 |
| GET | `/feirante/comunicados` | Feirante | Internos e públicos vigentes, com `lido` | 200 |
| GET | `/admin/comunicados/{id}/leitura` | Diretoria | **F2-S10 (US-52).** `{comunicadoId, titulo, situacao, lidos, total, naoLeram[]}`; `naoLeram` traz `{associadoId, nome, telefone}` por nome. Total = todos os associados cadastrados, qualquer status; lidos + quem não leu = total. Vencido e retirado também abrem. `no-store`. O botão de WhatsApp é um link `wa.me` montado no app; o sistema não envia nada | 200 · 404 · 409 `COMUNICADO_PUBLICO` |
| POST | `/feirante/comunicados/{id}/leitura` | Feirante | Marca como lido. Idempotente. Comunicado retirado ou vencido dá 404 | 204 · 404 |
| GET | `/public/comunicados` | Público | Somente públicos vigentes (até 20), sem `visibilidade` nem autor. Cache público de 60 s | 200 |
| PUT / DELETE | `/admin/comunicados/{id}/documento` | Diretoria | **F2-S6 (US-47, DF-10).** O corpo do PUT é o PDF (`application/pdf`, até 5 MB, começa com `%PDF-` e termina com `%%EOF`); troca o anterior. PUT e DELETE devolvem o item da lista, com `documentoTamanhoBytes`. Comunicado retirado dá `COMUNICADO_RETIRADO`. Só com conexão, fora da fila (DF-7) | 200 · 400 `DOCUMENTO_INVALIDO` · 404 · 409 · 413 `DOCUMENTO_GRANDE_DEMAIS` |
| GET | `/admin/comunicados/{id}/documento`, `/feirante/comunicados/{id}/documento`, `/public/comunicados/{id}/documento` | Diretoria, feirante, público | **F2-S6.** O PDF de comunicado vigente (o público, só de comunicado público). Sempre `Content-Disposition: attachment; filename="comunicado-{id}.pdf"`, `Cache-Control: no-store`, `nosniff` e `Content-Security-Policy: default-src 'none'; sandbox`. As listas trazem `documentoTamanhoBytes` quando há documento | 200 · 404 |

### 6.7 Vitrine pública (E05)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET | `/public/bancas` | Público | Filtros `q`, `categoriaId`, paginado. Só bancas com `visivel_vitrine` | 200 |
| GET | `/public/bancas/{id}` | Público | Banca, setor, box(es), `whatsappComercial` e produtos com disponibilidade | 200 · 404 |
| GET | `/public/produtos` | Público | Busca de produtos `q`, `categoriaId`, com a banca de cada um | 200 |
| GET | `/public/categorias` | Público | Categorias ativas | 200 |
| GET | `/public/saude` | Público | Verificação leve de conectividade | 204 |
| GET | `/public/imagens/{id}` e `/public/imagens/{id}/miniatura` | Público | **F2-S3.** Foto da banca visível ou de produto ativo dela, em JPEG. As listas acima trazem `fotoId` (nulo sem foto). Banca oculta, produto removido ou id desconhecido: 404 | 200 · 404 |

O contato rápido por WhatsApp (US-35) usa o campo `whatsappComercial` do detalhe da banca. O app monta o link de WhatsApp. A API não expõe outro dado do feirante.

#### 6.7.1 Canais ao vivo (SSE)
Detalhes, limites e decisões em `docs/reservas-ao-vivo.md`.

| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET | `/feirante/reservas/eventos` | Feirante | Aviso `reserva-mudou` quando chega ou muda reserva da banca | 200 (stream) · 401 · 503 |
| GET | `/feirante/banca/eventos` | Feirante | Aviso `banca-do-feirante-mudou` (sem corpo) quando outro aparelho do mesmo feirante muda produto, disponibilidade, foto, dados da banca ou Pix; mesmo tópico e limite de 5 aparelhos das reservas | 200 (stream) · 401 · 503 |
| GET | `/public/reservas/{codigo}/eventos` | Público | Aviso `reserva-mudou` da reserva do código | 200 (stream) · 404 · 429 · 503 |
| GET | `/public/vitrine/eventos` | Público | Aviso `vitrine-mudou` (produto, preço, banca, dias, feira, box), com `bancaId` ou vazio quando vale para todas. `docs/reservas-ao-vivo.md` seção 7 | 200 (stream) · 503 |

- Os canais **só avisam** (sem dado pessoal); a tela busca de novo pelos endereços de sempre. Avisos saem depois do commit.
- Registro **em memória** (`shared/aovivo/CanaisAoVivo`). **Limite: uma instância do backend.** Com mais de uma, trocar por Redis, RabbitMQ ou Postgres `LISTEN/NOTIFY`.
- `/eventos` fica fora do `ShallowEtagHeaderFilter` e do `CachePublicoFilter` e sai com `no-store`. No nginx, `location` própria sem buffer e sem gzip; no Caddy, fora do `encode` e com `flush_interval -1`.
- O app lê o stream com `fetch` (não `EventSource`, que não manda `Authorization`), reconecta com espera crescente, fecha com a aba oculta e cai para consulta periódica se o canal não conectar.

### 6.8 Banca, produtos e categorias (E06)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| GET / PUT | `/feirante/banca` | Feirante | Lê e edita `{nome, descricao, whatsappComercial}`. **Na primeira abertura, cria a banca** do associado, de forma idempotente (nome inicial = nome do associado). **Uma banca por associado**, reunindo todos os boxes vinculados a ele (D-2) | 200 · 400 |
| GET | `/feirante/banca/cartaz` | Feirante | **F2-S2.** Dados do cartaz da própria banca: `{bancaId, nome, boxes[{numero, setor}], visivelNaVitrine}`. Cria a banca na primeira abertura, como `/feirante/banca` | 200 |
| GET | `/admin/cartazes` | Diretoria | **F2-S2.** Os mesmos dados, para todas as bancas que já existem (ordem do nome) ou, com `?associadoId=`, só a do associado (lista vazia se ele ainda não tem banca). Sem telefone nem nome do associado | 200 |
| GET | `/feirante/produtos` | Feirante | Produtos da própria banca | 200 |
| POST | `/feirante/produtos` | Feirante | `{nome, categoriaId, descricaoCurta, precoInfo}` cria `disponível` | 201 · 400 |
| PUT | `/feirante/produtos/{id}` | Feirante | Edita | 200 · 404 |
| DELETE | `/feirante/produtos/{id}` | Feirante | Desativa (não apaga) | 204 · 404 |
| PUT | `/feirante/produtos/{id}/disponibilidade` | Feirante | `{disponivel: true\|false}` valor **absoluto**, idempotente | 200 · 404 |
| PUT / DELETE / GET | `/feirante/produtos/{id}/foto` e `/feirante/banca/foto` | Feirante | **F2-S3.** O corpo do PUT é a própria imagem (JPEG ou PNG, até 1 MB), regravada no servidor. Devolve o produto ou a banca com o `fotoId` novo. O GET devolve a miniatura (produto) ou a grande (banca) para a prévia, mesmo com a banca fora da vitrine. Só com conexão, fora da fila (DF-7) | 200 · 400 `FOTO_INVALIDA` · 404 · 413 `FOTO_GRANDE_DEMAIS` |
| GET / POST | `/admin/categorias` | Diretoria | Lista e cria | 200 · 201 · 409 |
| PUT / DELETE | `/admin/categorias/{id}` | Diretoria | Edita e remove | 200 · 204 · 422 (`CATEGORIA_EM_USO`) |

### 6.9 Reservas e contato (E07)
| Método | Endpoint | Perfil | Resumo | Respostas |
|---|---|---|---|---|
| POST | `/public/bancas/{id}/reservas` | Público | Cabeçalho **`Idempotency-Key`** (UUID, obrigatório). Corpo `{clienteNome, clienteTelefone, retiradaHorario, observacao, itens:[{produtoId, quantidade}]}` → `{codigo, estado, diaFeira, retiradaHorario, itens, whatsappBanca}` | 201 (inclui reenvio, com `Idempotent-Replayed`) · 400 · 404 (banca inexistente; a **consulta pública** de banca oculta também é 404) · 409 (`IDEMPOTENCY_KEY_REUSADA`) · 422 (`RESERVA_BLOQUEADA`: banca existente mas oculta, por suspensão ou inadimplência além da tolerância, S7; `SEM_DIA_DE_FEIRA`, `HORARIO_FORA_DO_FUNCIONAMENTO`, `LIMITE_RESERVAS_PENDENTES`, `PRODUTO_INDISPONIVEL`) · 429 |
| GET | `/public/reservas/{codigo}` (**F2-S9**) | Público | Acompanhamento pelo cliente (tela T-C4, `/reserva/CODIGO`). Código sem diferença de maiúsculas → `{codigo, estado, banca:{id, nome}, diaFeira, retiradaHorario, itens:[{nome, quantidade}], disponivelAte}`, sem nome, telefone nem observação. `Cache-Control: no-store` | 200 · 404 (`RESERVA_NAO_ENCONTRADA`: formato inválido, inexistente, anonimizada ou com 30 dias) · 429 |
| GET | `/feirante/reservas` | Feirante | Filtros `estado`, `diaFeira`, ordenado por horário de retirada | 200 |
| GET | `/feirante/reservas/{id}` | Feirante | Detalhe com itens e telefone do cliente (enquanto não anonimizado) | 200 · 404 |
| POST | `/feirante/reservas/{id}/confirmacao` | Feirante | `PENDENTE` → `CONFIRMADA`, devolve `mensagemSugerida` para avisar o cliente | 200 (inclui repetição) · 404 · 409 (`RESERVA_EXPIRADA`) |
| POST | `/feirante/reservas/{id}/recusa` | Feirante | `PENDENTE` → `RECUSADA` | 200 · 404 · 409 |
| POST | `/feirante/reservas/{id}/conclusao` | Feirante | `CONFIRMADA` → `CONCLUIDA` | 200 · 404 · 409 |

A expiração (US-33) e a anonimização aos 30 dias (US-36) são **jobs internos**, sem endpoint.

### 6.10 Cobertura dos épicos

| Épico | Endpoints / mecanismo |
|---|---|
| E01 Associados e Acesso | 6.2, 6.3 |
| E02 Boxes, Setores e Dias | 6.4 |
| E03 Mensalidades e Pagamento | 6.5 |
| E04 Comunicados | 6.6 |
| E05 Vitrine Pública | 6.7 |
| E06 Banca e Produtos | 6.8 |
| E07 Reservas e Contato | 6.9 e jobs da seção 3.3 |
| E08 PWA e Resiliência | Seção 5 (frontend), `GET /public/saude`, `Idempotency-Key`, ETag, operações idempotentes |

---

## 7. Decisões Arquiteturais (ADRs resumidos)

| # | Decisão | Motivo | Alternativa descartada |
|---|---|---|---|
| ADR-1 | **Monolito modular** por domínio, um deployável | Equipe pequena, ~200 usuários, `AGENTS.md` exige simplicidade. Transações simples entre módulos | Microserviços: custo operacional sem ganho no MVP |
| ADR-2 | **PostgreSQL + Flyway**, JPA em `validate` | Open source, robusto, índices parciais e trigram úteis aqui. Esquema versionado e reproduzível | SQL Server: licença e hospedagem mais caras, sem benefício específico |
| ADR-3 | **JWT stateless** (HS256), `versao_token` para revogação, sem refresh token | Simples, funciona com a fila offline e sem sessão em servidor. 30 dias evita deslogar o feirante na feira | Sessão em servidor ou cookie HttpOnly: exige estado ou proteção CSRF, e complica a fila e o PWA |
| ADR-4 | **Dois logins** (Diretoria por e-mail e senha, Feirante por telefone e PIN) com BCrypt e pepper | Cada perfil tem fricção e risco diferentes. PIN curto pede defesa extra contra vazamento | Login único por telefone: senha fraca também para administradores |
| ADR-5 | **`Idempotency-Key` só na reserva pública**. O resto é idempotente por desenho (PUT absoluto, máquina de estados) | A reserva é o único `POST` de criação que o usuário repete sem querer. Chave em todo lugar seria complexidade sem uso | Tabela genérica de idempotência para todo endpoint |
| ADR-6 | **Dois caches no cliente:** Service Worker (assets e leituras públicas) e IndexedDB (dados autenticados) | Controle do carimbo "Atualizado em" e limpeza no logout. Dados pessoais fora do cache do SW | Cache do SW para tudo: não dá para apagar seletivamente no logout |
| ADR-7 | **Fila de escrita no app**, sem Background Sync | Background Sync não existe em todos os celulares. A fila é pequena, ordenada e visível | Dependência de Background Sync ou "otimista sem fila" |
| ADR-8 | **Visibilidade materializada** (`visivel_vitrine`) recalculada por eventos e por job diário | Vitrine rápida e simples. Mesma regra para vitrine e reserva | Calcular a cada consulta juntando lançamentos |
| ADR-9 | **`@Scheduled` em processo**, jobs idempotentes e catch-up ao iniciar | Uma instância, três rotinas simples. Sem Quartz nem ShedLock | Quartz ou fila de jobs: infraestrutura extra sem necessidade |
| ADR-10 | **Rate limit em memória** por IP (biblioteca leve de token bucket ou filtro próprio) | Instância única, sem Redis. Cobre abuso das rotas públicas | Redis ou gateway: componente novo para um problema pequeno |
| ADR-11 | **Busca no PostgreSQL** (`nome_busca` + trigram) | Milhares de linhas. Sem novo componente | Elasticsearch ou Meilisearch |
| ADR-12 | ~~**Zero upload**, sem object storage~~ **Substituído pelo ADR-16 na Fase 2** | Decisão do PRD (D2, D7). Menos falhas em 4G, backup só do banco | Armazenamento de arquivos desde o MVP |
| ADR-13 | **Docker Compose em um host**, proxy HTTPS na mesma origem | Barato, reproduzível, sem CORS. Backup diário do banco | Kubernetes ou serviços gerenciados múltiplos |
| ADR-14 | **Anonimização por job diário em lotes**, contagem a partir de `criado_em` | Cumpre os 30 dias do PRD sem apagar histórico da banca | Apagar a reserva inteira: perderia métricas e histórico |
| ADR-15 | **UI própria leve** com tokens de design, orçamento de bundle e rotas sob demanda | Toque, contraste e peso são requisitos de campo. Bibliotecas de UI completas pesam | Biblioteca de componentes completa |
| ADR-16 | **Fase 2: arquivos pequenos no PostgreSQL**, regravados no servidor. Foto reduzida no celular (lado maior 1280 px, JPEG), regravada como JPEG novo sem metadados; PDF só da Diretoria, conferido pelo começo do arquivo, até 5 MB, entregue como download com `Content-Disposition: attachment` e `X-Content-Type-Options: nosniff`. Limite de corpo explícito por rota no proxy e no `nginx` (**F2-S3:** fotos com 1 MB no `nginx` e trava de 2 MB no Caddy; **F2-S6:** documento com 5 MB no `nginx` e trava de 10 MB no Caddy). Fotos públicas com cache longo; foto fora da fila de escrita (DF-7) | Backup, restauração e verificação da S9 valem sem mudança. Estimativa: ~500 MB de fotos para 200 bancas; revemos se passar de 2 GB (DF-5) | Pasta no servidor (backup e restauração em dois lugares) e armazenamento externo tipo S3 (conta, custo e segredo a mais) |

> **F2-S2 (DF-6):** o QR Code do cartaz é gerado no navegador com `qrcode-generator` (licença MIT, sem dependências), importada só pelas rotas do cartaz, fora do JS inicial. O endereço do QR é `location.origin` + `/bancas/{id}`; por isso o cartaz deve ser impresso pelo domínio oficial (`docs/manual-diretoria.md`, seção 7).

### 7.1 O que foi intencionalmente evitado no MVP
- Microserviços, mensageria, Redis, Elasticsearch, Kubernetes e API Gateway.
- Object storage e qualquer upload de arquivo ou imagem. **Fase 2:** upload só nas finalidades do ADR-16, ainda sem object storage.
- Refresh token, login social, CPF e autenticação multifator.
- SMS e integração oficial com WhatsApp (só links `wa.me`). **Push:** o aviso de reserva nova **ao feirante** entrou (Web Push, DF-14 revertida, `docs/plano-aviso-no-celular.md`); `shared/push` guarda as inscrições (tabela `inscricao_push`, V21), cifra com o JDK (RFC 8291) e assina com VAPID; endpoints `/api/v1/feirante/push` (`GET /chave`, `PUT /inscricao`, `POST /inscricao/remocao`, `POST /teste`); variáveis `FEIRA_PUSH_CHAVE_PUBLICA`, `FEIRA_PUSH_CHAVE_PRIVADA`, `FEIRA_PUSH_CONTATO` (sem as chaves, desligado). Push ao cliente e à Diretoria continuam fora.
- Pagamento online, Pix dinâmico e conciliação. **Continua na Fase 2:** o Pix Copia e Cola com valor é estático, montado pelo servidor junto com os lançamentos do feirante, sem banco no meio (DF-11, feito na F2-S8).
- Modo offline completo (escrita local com sincronização bidirecional). Há cache de leitura e fila simples.
- CAPTCHA e serviços externos de terceiros no front (impacto em UX, peso e LGPD).
- Bibliotecas de mapeamento, CRUD genérico e padrões "enterprise" sem necessidade direta.
- Multiassociação.

---

## 8. Premissas Arquiteturais e Pontos em Aberto

> **Status: AR-1 a AR-10 estão APROVADAS** pelo patrocinador como **linha de base do MVP Fase 1**. Isso inclui AR-1 (Diretoria com e-mail e senha), AR-3 (pepper + BCrypt), AR-9 (uma instância em um host) e o **isolamento dos dados autenticados no IndexedDB com limpeza no logout** (seção 5.1, ADR-6). Mudar qualquer uma exige nova decisão registrada aqui.

Os itens abaixo continuam marcados como **[Premissa AR]** no texto das seções anteriores, como rastro de origem. Todos valem como decisão.

### Decisões do PO registradas (rodada de 2026-12-09)

| Decisão | Resultado | Onde está refletida |
|---|---|---|
| **D-1** Numeração das migrations | **Aprovada:** ordem incremental conforme cada fatia entra, mesmos conceitos | Seção 3.5 (nota D-1) |
| **D-2** Criação da banca | **Aprovada:** a banca é criada na **primeira abertura de "Minha banca"** pelo feirante, e não no cadastro do associado. A banca reúne os boxes vinculados ao associado (uma banca por associado). Sobre "respeitar o limite de boxes do associado": **não há limite numérico de boxes no MVP** (ver Q-7b abaixo), então nada foi criado a esse respeito | Seções 6.3 e 6.8 |
| **D-3** UX | **Aprovada:** tokens de alto contraste, alvos de toque ≥ 48 px e base mobile-first, em `docs/ux-tokens.md` | `docs/ux-tokens.md` |
| **Q-5** Entrega do PIN inicial | **Definida:** a Diretoria cadastra ou gera o PIN inicial e o informa diretamente ao associado (presencial ou envio manual pela Diretoria, por exemplo via WhatsApp). O feirante pode trocar o PIN depois, pelo painel autenticado. O sistema não envia o PIN | Seção 6.3 (PIN gerado uma única vez) |
| **Q-6** Troca do PIN no primeiro acesso | **Mantida obrigatória** (PRD US-04 e seção 4.2). `PUT /auth/pin` continua devolvendo **204** e o app faz **login silencioso** com o PIN novo | Seções 4.2 e 6.2 (sem mudança) |
| **Q-7a** Pacote raiz do backend | **`br.org.associacaofeirantes`**, oficial | Seção 2.2 |
| **Q-7b** Limite de boxes por associado | **Premissa registrada:** não há limite numérico fixo no MVP. O associado possui **um ou mais** boxes vinculados, sem trava numérica no modelo nem na validação. A modelagem já permite vários vínculos ativos por associado | Seção 3.2 (`box_vinculo`), `docs/prd.md` RN-BOX-06 |

| # | Premissa | Impacto se mudar |
|---|---|---|
| AR-1 | A **Diretoria entra com e-mail + senha** (≥ 10 caracteres), enquanto o PRD só diz "login administrativo próprio". | Se for por telefone e PIN, o PIN fraco passa a proteger o painel administrativo. Não recomendo. |
| AR-2 | A **primeira conta da Diretoria** é criada por comando de inicialização com variáveis de ambiente, sem senha em migration. **Fase 2:** as outras contas são criadas pela Diretoria no sistema (US-41), e a senha da variável deve ser trocada no primeiro acesso. | Define o procedimento de implantação. |
| AR-3 | PIN passa por **pepper (HMAC) + BCrypt custo 11**. | Troca de pepper invalida todos os PINs. O segredo precisa de backup separado. |
| AR-4 | JWT: **Feirante 30 dias, Diretoria 8 h**. | Tempo maior reduz o incômodo e aumenta a janela de uso de um aparelho perdido. A revogação por `versao_token` mitiga. |
| AR-5 | **Fuso único** `America/Sao_Paulo`. | Feira em outro fuso exigiria fuso por configuração. |
| AR-6 | **Sem CAPTCHA**, com rate limit, limite de negócio e campo isca. | Se houver abuso real no piloto, avaliar desafio leve. |
| AR-7 | Retenção de **backup** curta, alinhada aos 30 dias de anonimização. | Backups longos guardam dados de reservas já anonimizadas no banco principal. |
| AR-8 | **Sem biblioteca de componentes de UI**: estilos e componentes próprios. | Mais trabalho de UI inicial, em troca de peso e controle de contraste e toque. |
| AR-9 | **Uma instância** da API e do banco, em **um host** (Docker Compose). **Hospedagem e domínio ainda não definidos.** | Mais de uma instância pede ShedLock (ou similar) para os jobs e rate limit compartilhado. |
| AR-10 | **Teste de arquitetura** que bloqueia ciclos e acesso a pacotes internos de outro módulo. | Sem ele, a modularidade depende só de disciplina. |

### Pontos que seguem para as próximas etapas
- **Hospedagem, domínio e certificado** (impacta o proxy e o backup).
- **Número de WhatsApp da associação** e **chave Pix** são dados de configuração, não de código, e a Diretoria os cadastra.
- **Versões exatas** de Java, Spring Boot e Angular fixadas no scaffolding.
- **Contagem real de associados e feirantes com smartphone** (premissas P1 e P6 do Brief) para validar o dimensionamento.
- Detalhamento visual das telas de campo e da faixa de conexão fica com o **UX Designer**.
- Fatiamento em épicos e histórias técnicas fica com o **Product Owner**.

---

## 9. Rastreabilidade

| PRD | Onde está na arquitetura |
|---|---|
| RN-ASS, RN-STA | Seções 3.2, 3.3 (visibilidade), 4.2 |
| RN-BOX, RN-DIA | Seção 3.2 (`box_vinculo`, `feira_dia`) |
| RN-MEN | Seções 3.2 (`lancamento`, `configuracao_associacao`), 6.5 |
| RN-VIT | Seções 3.2 (`produto`, `nome_busca`), 6.7 |
| RN-RES | Seções 3.2 (`reserva`), 3.3, 3.4, 5.4, 6.9 |
| RNF-USA, RNF-CON | Seções 2.3, 5.6 |
| RNF-PWA, RNF-RES | Seção 5 |
| RNF-SEG | Seção 4 |
| RNF-CAP | Seções 1, 3.6, 7 |
| Fase 2: RN-ARQ, RNF-SEG-10 (E10) | Seções 1.1 (princípio 4), 1.3, 1.4, 3.2 (`arquivo`), 3.3, 4.6, ADR-16 |
| Fase 2: RN-ASS-10 (E09) | Seções 3.2 (`usuario.nome`), 4.2, AR-2 |
