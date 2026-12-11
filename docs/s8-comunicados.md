# Plano Detalhado da Fatia S8 — A Diretoria publica comunicados, o feirante e o público os leem

| Campo | Valor |
|---|---|
| Versão | 1.0 (**para revisão, antes do código**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seções 2.5, 3.3 S8, 3.4, 3.6, 3.8), `docs/prd.md` v1.2 (E04: US-20, US-21, US-22; RN-STA seção 2.2; RN-VIT-07; RNF-USA, RNF-CON, RNF-PWA-02 a 04, RNF-RES-01 a 06, RNF-SEG-07; US-37 e US-38), `docs/architecture.md` (2, 3.2, 3.5 com a nota D-1, 5.1 a 5.4, 6.6, AR-5, AR-9, AR-10), `docs/roadmap-fases.md` (frente 3: "Mural de avisos e documentos"), `docs/ux-tokens.md`, `docs/s7-cobranca-feirante-e-inadimplencia.md` (incluindo as seções 10, 14.1 e 14.2) |
| Código lido | Estado do commit `d44d7ea` (S7), **lido por `git show` na branch `origin/claude/new-session-868c42`**: `V4__cobranca.sql`, `V1` (tabela `auditoria`), `AuditoriaService`, `SegurancaConfig`, `CabecalhosPublicosConfig`, `TratadorDeErros`, `FilaDeEnvio`, `ArmazenamentoLocal`, `CobrancaFeirante`, `FeiranteLayout`, `DiretoriaLayout`, `Carteirinha`, `Vitrine`, `app.routes.ts`, `ngsw-config.json`, `check-bundle.mjs` |
| Decisões aplicadas | **D-1** (migrations por ordem de chegada: a dos comunicados é a **5**, `V5__comunicados.sql`), **D-3** (tokens de UX), padrão "cada fatia guarda o cache do que é seu" (S3, S4, S7), **Q-11 da S7** (a navegação do feirante não ganha 5ª aba) |
| Estado | **Concluída, commitada (`74e3a90`) e mergeada na `main` em 2026-12-11 (merge `c9073c6`).** Q-1 a Q-11 aprovadas conforme as recomendações (seção 10.2). S4 a S7 já estão na `main` (merge direto, `b9ff09e`). Resultados na seção 14 |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem, a confirmar no review · **Q-n** = decisão de produto, de escopo ou de entrega que precisa de você antes do código, com a minha recomendação |

> **Estado do repositório (atualizado em 2026-12-11).** O aviso original dizia que a S4 a S7 estavam só na branch `claude/new-session-868c42`. Elas foram **mergeadas direto na `main`** (`b9ff09e`, sem PR) e a branch da S8 foi atualizada por fast-forward. A **Q-1 está resolvida** e a S8 parte da `main` com a `V4` como última migration.

> **Nome do arquivo.** O roadmap não fixa o nome do plano da S8. Usei `s8-comunicados.md`, no padrão `s<N>-<jornada>.md`.

---

## 1. Objetivo e escopo

### 1.1 Jornada
A Diretoria abre **"Comunicados"**, toca em **"Novo comunicado"**, escreve título e texto, escolhe o público (**"Só associados"** ou **"Todo mundo, inclusive sem login"**), opcionalmente informa até que dia ele vale, e publica. Pode editar e **retirar**; as duas coisas valem **na hora** no servidor.

O feirante vê, no topo do app, a faixa **"Você tem N comunicado(s) novo(s)"** (e um cartão "Comunicados" na Carteirinha), abre **Comunicados**, e lê os internos e os públicos do mais recente ao mais antigo, com os **não lidos em destaque**. Ao abrir um comunicado ele passa a constar como lido; **sem rede, a abertura entra na fila** e sai quando a conexão volta. A lista também abre sem rede, com "Atualizado em dd/mm hh:mm".

O visitante, sem login, abre a vitrine e vê o bloco **"Avisos da feira"** com os comunicados **públicos** vigentes. Comunicado **interno** nunca aparece para ele. Comunicado com validade vencida ou retirado some.

### 1.2 Histórias

| História | Na S8 |
|---|---|
| US-20 Publicar comunicado | Completa: título, texto, público, validade opcional, editar e retirar com efeito imediato |
| US-21 Ler comunicados (feirante) | Completa: internos e públicos, do mais recente ao mais antigo, não lidos em destaque, abrir marca como lido, interno invisível ao visitante |
| US-22 Comunicados públicos na vitrine | Completa: bloco em destaque na vitrine (RN-VIT-07) |
| US-38 (núcleo da fila) | **Mais um tipo de ação na fila**: "marcar como lido" (Arquitetura 5.3 já a prevê). A tela de pendências e a verificação sob rede intermitente seguem na S9 |
| US-37 (cache de leitura) | **Só a parte dos comunicados** (lista do feirante no aparelho; lista pública no Service Worker), no padrão das fatias anteriores. Ver Q-10 |

### 1.3 Pronto quando (plano do PO, com o recorte detalhado na seção 9)
1. Comunicado **interno não aparece para visitante**, em nenhuma tela nem endpoint público.
2. Comunicado com **validade vencida some**, para visitante e para feirante.
3. **Abrir** um comunicado o marca como lido, e repetir não duplica.
4. **Retirar** um comunicado vale **na hora** no servidor.
5. A Diretoria publica, edita e retira; o feirante lê (com e sem rede) e o visitante vê os públicos na vitrine.

### 1.4 Fora da S8 (não construir agora)

**Fronteira com a S9** (`po-execution-plan.md` 3.3 S9):
- Tela de **pendências** da fila (tentar de novo e descartar em lista única), convite de instalação do app, verificação de ≥ 99% das ações em fila sob **rede intermitente simulada**, mensagem "Sem conexão. Tente novamente" como regra geral para conteúdo nunca visitado, metas de desempenho e contraste medidas no conjunto, **deploy, backup e restauração**, manual de operação.
- A S8 só entrega, **para os comunicados**, o que as S3, S4 e S7 entregaram para o que é delas: cache de leitura e o tipo de ação na fila. A decisão de manter isso na S8 (e não na S9, como o texto do PO sugere) é a **Q-10**.

**Fase 2+ (nada disto entra)** (`roadmap-fases.md`, frente 3; PRD seção 5):
- **Documentos e anexos** (atas, regulamento, boletos): dependem de upload (Fase 2, D7).
- **Notificação** de comunicado novo por push, e-mail, SMS ou WhatsApp automático.
- **Segmentação** (por setor, box, status ou associado), **agendamento** de publicação futura, rascunho, histórico de versões, comunicado fixado ou urgente, confirmação de ciência obrigatória, comentários e reações.
- Texto formatado (negrito, imagem, link clicável), enquete.
- Painel ou relatório de leitura por associado (a **Q-7** só trata de uma contagem agregada).
- Qualquer mudança em reserva, cobrança, vitrine de bancas ou catálogo.

### 1.5 Fronteira S7 × S8 (o que muda no que já existe)

| Assunto | Como está (S7) | Como fica (S8) |
|---|---|---|
| `db/migration` | `V1` a `V4` | **`V5__comunicados.sql`** (única migration nova; a última prevista pelo plano do PO) |
| `SegurancaConfig` | `GET /public/**` liberado por lista explícita de caminhos | Entra `GET /public/comunicados` |
| `CabecalhosPublicosConfig` | ETag e `max-age=60` em `/api/v1/public/*` | **Sem mudança**: o padrão já cobre o caminho novo |
| `FeiranteLayout` | `FaixaConexao` + `FaixaCobranca`, 4 itens na barra | Ganha a faixa de comunicados novos; **a barra continua com 4 itens** (Q-7) |
| `Carteirinha` | Botão "Mensalidades" | Ganha o cartão "Comunicados" com a contagem de novos |
| `FilaDeEnvio` e `ArmazenamentoLocal` | Tipos `disponibilidade`, `reserva` e `pagamento`; chaves de cache `banca`, `produtos`, `reservas`, `cobranca` | Tipo **`leitura`** e chave **`comunicados`**; `limparTudo` já apaga todo o cache e toda a fila, então o logout e a troca de feirante cobrem o novo dado |
| `Vitrine` (T-C1) | Mostra dias e horários da feira, busca e bancas | Ganha o bloco "Avisos da feira" |
| `DiretoriaLayout` | 5 itens no menu | Ganha "Comunicados" (o menu quebra linha, então cabe) |
| `ngsw-config.json` | Grupo de dados `vitrine-publica` com 5 URLs | Entra `/api/v1/public/comunicados*` no mesmo grupo |
| `ArquiteturaTest` | Regras de `cobranca` e `associacao` | Regras do módulo `comunicado` (seção 4) |
| `reserva`, `cobranca`, `feirante` (backend), `vitrine` (backend) | n/a | **Não mudam** |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Base e linha de base.** Confirmar que a branch da S8 parte da S7 (Q-1). Medir e anotar no PR a contagem de testes (backend, frontend, E2E) e o JS inicial (`npm run check:bundle`; esperado 84,0 KB gzip pelo registro da S7, **medir de novo**). Confirmar que `db/migration` termina na `V4` | `git log` mostra `d44d7ea` na história; números anotados; `MigracaoIT` lista V1 a V4 |
| 2 | **Migration 5** (`V5__comunicados.sql`): `comunicado` e `comunicado_leitura` como na seção 3 | `MigracaoIT` estendido passa em banco vazio (tabelas, CHECKs, índice parcial, PK composta); nenhum outro arquivo de migration muda |
| 3 | **Regra pura de vigência** (`comunicado.domain`): dado `ativo`, `validoAte` e "agora", devolve a situação (`VIGENTE`, `VENCIDO`, `RETIRADO`). Sem banco | `VigenciaDoComunicadoTest` (unitário, sem Spring), incluindo a virada do dia em Brasília |
| 4 | **Diretoria, backend:** publicar, listar (paginado, com filtro de situação), editar, retirar, com auditoria | `ComunicadoAdminIT`, `AuditoriaComunicadoIT` |
| 5 | **Leitura pública:** `GET /public/comunicados`, liberação na segurança, cabeçalhos | `ComunicadosPublicosIT` (inclui "interno nunca aparece") |
| 6 | **Feirante, backend:** lista com `lido` e `POST .../leitura` idempotente | `ComunicadosFeiranteIT`, `LeituraConcorrenteIT` |
| 7 | **Arquitetura:** regras do módulo `comunicado` | `ArquiteturaTest` verde, com as regras antigas intactas |
| 8 | **Frontend, base:** tipos e métodos no `ApiService`, tipo `leitura` na fila, chave `comunicados` no armazenamento, serviço `ComunicadosFeirante` (leitura com cache e carimbo) | Specs da fila, do serviço e de `retencao`/`offline` |
| 9 | **Frontend do feirante:** T-F10 Comunicados, faixa de novos, cartão na Carteirinha | Specs de cada peça; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` verdes |
| 10 | **Frontend da vitrine:** bloco "Avisos da feira" (T-C1) e URL no `ngsw-config.json` | `vitrine.spec.ts`; `ng build` com o `ngsw-config` válido |
| 11 | **Frontend da Diretoria:** T-A10 Comunicados (lista, formulário, retirar) | Spec da tela, de validação e dos diálogos |
| 12 | **E2E** da Diretoria, do feirante e do visitante (seção 9) | Verde contra a stack real, em modo serial |
| 13 | **Documentação:** fechar este plano (estado e diferenças), notas na Arquitetura (3.5, 6.6), README e roadmap | Revisão por leitura; links e números conferem com o código |
| 14 | **Suítes completas** (backend com `-Duser.timezone=UTC` no JDK 25, frontend, build com limite de bundle, E2E) | Tudo verde, JS inicial dentro do orçamento (seção 8) |

---

## 3. Banco de dados: migration 5 (`V5__comunicados.sql`) [Premissa P-1]

### 3.1 Conclusão: **uma migration nova, e só uma**
Ao contrário da S5 e da S7, a S8 **precisa** de tabelas novas. A conferência contra a V1 e a V4 mostra que nada do que ela precisa já existe, exceto `usuario` (autor) e `associado` (leitor) como chaves estrangeiras e a tabela `auditoria` (V1), que a S8 só **usa**. O conteúdo é o da Arquitetura 3.5 (tabelas `comunicado` e `comunicado_leitura`), **sem coluna, tabela ou índice a mais**, que é o que a D-1 e o plano do PO 3.4 pedem. O que se acrescenta são só as restrições de integridade, no estilo da V4.

### 3.2 `comunicado`

| Coluna | Tipo e regra | Observação |
|---|---|---|
| `id` | `bigint GENERATED ALWAYS AS IDENTITY`, chave primária | Mesmo padrão da V1 e da V4 |
| `titulo` | `varchar(120) NOT NULL` | Limite em Q-2 |
| `texto` | `varchar(2000) NOT NULL` | Limite em Q-2 |
| `visibilidade` | `varchar(7) NOT NULL`, `CHECK IN ('INTERNO','PUBLICO')` | Arquitetura 3.5 |
| `publicado_em` | `timestamptz NOT NULL` | Do `Clock` injetável, nunca `now()` do banco |
| `valido_ate` | `timestamptz` (nulo = sem validade), `CHECK (valido_ate IS NULL OR valido_ate > publicado_em)` | Guardado como o **início do dia seguinte em Brasília** (limite exclusivo), ver P-5 e Q-4 |
| `ativo` | `boolean NOT NULL DEFAULT true` | "Retirar" grava `false`. Não há exclusão física |
| `autor_usuario_id` | `bigint NOT NULL`, chave estrangeira para `usuario`, `ON DELETE RESTRICT` | Quem publicou (RNF-SEG-07) |

Índice: **`(visibilidade, publicado_em DESC) WHERE ativo`**, exatamente como a Arquitetura 3.5.

### 3.3 `comunicado_leitura`

| Coluna | Tipo e regra |
|---|---|
| `comunicado_id` | `bigint NOT NULL`, chave estrangeira para `comunicado`, `ON DELETE RESTRICT` |
| `associado_id` | `bigint NOT NULL`, chave estrangeira para `associado`, `ON DELETE RESTRICT` |
| `lido_em` | `timestamptz NOT NULL` |
| Chave primária | **Composta `(comunicado_id, associado_id)`**: marcar como lido é idempotente por construção (Arquitetura 5.4) |

Sem índice extra: a consulta "do associado" sempre parte de um `comunicado_id` e usa a chave composta; a contagem por comunicado usa o prefixo dela.

### 3.4 O que **não** entra [Premissa P-2]
- `atualizado_em`, `versao`, `editado_em`, `criado_em`: a Arquitetura não os lista e nenhuma história os pede. Consequência: **duas pessoas da Diretoria editando o mesmo comunicado ao mesmo tempo → a última gravação vence** (R-6). Alternativa: `versao` com `@Version`, e o 409 `CONFLITO_DE_VERSAO` que a S7 já mapeou no `TratadorDeErros`.
- Nenhuma rotina de expurgo: o volume é de dezenas de comunicados por ano (R-7).
- Nenhum dado de cliente: `comunicado_leitura` liga **associado** a comunicado. A retenção de 30 dias (RNF-SEG-06) é dos dados de cliente da reserva e não se aplica aqui.

### 3.5 Escritas novas
`comunicado` (insert, update de campos editáveis, update de `ativo`), `comunicado_leitura` (insert com `ON CONFLICT DO NOTHING`) e `auditoria` (uma linha por publicar, editar e retirar, seção 6.6). Nenhuma escrita em tabelas de outras fatias.

---

## 4. Módulos do backend [Premissa P-3]

Pacote novo **`br.org.associacaofeirantes.comunicado`** (`domain`, `repository`, `service`, `web`), como já desenhado na Arquitetura (seção 2). Regras de partida: AR-10 e o padrão das S6 e S7.

- **Dependências permitidas:** `shared` e `auth.api`. A Arquitetura desenha `comunicado → associacao`; ela só será necessária se a **Q-7** (contagem de leituras) for aprovada, e então por **uma interface em `associacao.api`** com o total de associados com acesso, no mesmo estilo de `ResumoFinanceiroDoAssociado`. Sem a Q-7, o módulo não depende da `associacao` (o feirante vem do claim `associadoId` do token).
- **Quem depende dele:** ninguém. `associacao`, `cobranca`, `reserva`, `feirante` e `vitrine` **não** conhecem `comunicado`. Os três endpoints de leitura moram nele (`ComunicadoAdminController`, `ComunicadoFeiranteController`, `ComunicadoPublicoController`), não na `vitrine`, porque a Arquitetura 6.6 os trata como parte do épico E04.
- **Sem rotina agendada.** A vigência é calculada **na consulta**, com o `Clock` injetável (P-4); retirar e expirar valem sem esperar job algum, e os testes usam o `RelogioDeTeste` como nas S4 a S7.
- **Persistência:** entidade e repositório para escrever; `JdbcClient` para as listas com `lido` e paginação, como `ResumoFinanceiroJdbc` e `CatalogoPublicoJdbc` já fazem. Sem biblioteca nova.
- **Associado do token:** `AssociadoDoToken` já existe em duas cópias de 10 linhas (`feirante.web` e `reserva.web`). A S8 acrescentaria uma terceira. **Decisão de mecânica (P-3):** copiar de novo e manter o refactor fora desta fatia. Se você preferir extrair para `auth.api` agora, é um passo de refactor puro antes do passo 6, sem mudar comportamento.

Regras novas em `ArquiteturaTest` (sem biblioteca nova): `comunicado` só usa `shared`, `auth.api` (e `associacao.api` se a Q-7 passar); nenhum outro módulo de negócio depende de `comunicado`; não há ciclo de pacotes.

---

## 5. Contratos de API (prefixo `/api/v1`)

Erros em `application/problem+json` com o campo `codigo`, como em todo o sistema. Sem token: 401. Perfil errado: 403. Validação: 400 `VALIDACAO` (o código que o `TratadorDeErros` já usa).

### 5.1 Diretoria (perfil `DIRETORIA`, `/admin/**`)

| Método | Endpoint | Corpo e resposta | Erros |
|---|---|---|---|
| POST | `/admin/comunicados` | `{titulo, texto, visibilidade, validoAte}` com `validoAte` como data `aaaa-mm-dd` ou nulo. **201** com o comunicado criado | 400 |
| GET | `/admin/comunicados` | Filtros `situacao` (`VIGENTE`, `VENCIDO`, `RETIRADO`; sem filtro devolve todos), `pagina`, `tamanho` (padrão 20, máximo 50, Arquitetura 5.2). Item: `{id, titulo, texto, visibilidade, publicadoEm, validoAte, situacao}` e, se a Q-7 passar, `leituras`. Ordem: `publicadoEm` decrescente | 400 |
| PUT | `/admin/comunicados/{id}` | Mesmo corpo do POST. **200** com o comunicado. Não altera `publicadoEm`, autor nem leituras | 400 · 404 `COMUNICADO_NAO_ENCONTRADO` · 409 `COMUNICADO_RETIRADO` (Q-3) |
| DELETE | `/admin/comunicados/{id}` | **204**. Grava `ativo = false`. **Idempotente** (retirar de novo devolve 204) | 404 `COMUNICADO_NAO_ENCONTRADO` |

`situacao` é **calculada**, não gravada: `RETIRADO` se `ativo = false`; senão `VENCIDO` se `validoAte` já passou; senão `VIGENTE`. `validoAte` na resposta é a **data** que a Diretoria digitou (o último dia de validade), não o instante interno (P-5).

### 5.2 Feirante (perfil `FEIRANTE`; **funciona em qualquer status**: `ativo`, `inadimplente` e `suspenso`, PRD 2.2)

| Método | Endpoint | Resposta | Erros |
|---|---|---|---|
| GET | `/feirante/comunicados` | Lista **vigente**, internos e públicos, `publicadoEm` decrescente. Item: `{id, titulo, texto, visibilidade, publicadoEm, validoAte, lido}`. **Sem autor** | 401 |
| POST | `/feirante/comunicados/{id}/leitura` | **204**. Marca como lido para o **associado do token**. **Idempotente**; repetir mantém a data da primeira leitura | 404 `COMUNICADO_NAO_ENCONTRADO` |

- **Lista sem paginação** [Premissa P-6]: no máximo os **30** vigentes mais recentes. É uma lista curta, cabe inteira no cache do aparelho (Q-10) e evita complicar o "não lido" com páginas.
- **404 na leitura** vale para comunicado inexistente, **retirado** ou **vencido**. A leitura de um comunicado vigente nunca falha por status do associado.
- **Cache de navegador:** o padrão do Spring Security já envia `Cache-Control: no-store` nas respostas autenticadas (confirmado na S7, seção 14.2, item 9). O teste da S8 **afirma** isso para a lista, sem código novo.
- **Sem endpoint de contador** [Premissa P-7]: a faixa de "novos" usa a própria lista (ao abrir o layout, como `CobrancaFeirante.carregar()` já faz).

### 5.3 Público (sem token)

| Método | Endpoint | Resposta |
|---|---|---|
| GET | `/public/comunicados` | Só **`PUBLICO`** e vigentes, `publicadoEm` decrescente, no máximo 20. Item: `{id, titulo, texto, publicadoEm, validoAte}`. **Sem** `visibilidade`, autor ou contagem |

- Libera-se `GET /api/v1/public/comunicados` em `SegurancaConfig` (a lista de caminhos públicos é explícita). `CabecalhosPublicosConfig` já aplica **ETag** (304 sem corpo quando nada mudou) e **`Cache-Control: public, max-age=60`** a `/api/v1/public/*`.
- **Latência de retirada (RNF-PWA-03):** retirar vale **no servidor na hora**. Um visitante com a resposta em cache pode ver o aviso por até **60 segundos** com conexão (cabeçalho), e **sem conexão** o Service Worker devolve a última cópia guardada (até 1 dia). Fica documentado e aceito (R-1).
- O endpoint é **independente** de `/public/feira` [Premissa P-11]: se um falhar, o outro continua (a vitrine não quebra por causa dos avisos).

### 5.4 Códigos de erro novos
`COMUNICADO_NAO_ENCONTRADO` (404, "Comunicado não encontrado.") e `COMUNICADO_RETIRADO` (409, "Este comunicado foi retirado e não pode ser editado.", só se a Q-3 for como recomendado). Os demais reaproveitam `VALIDACAO`, `NAO_ENCONTRADO` e os 401 e 403 existentes.

---

## 6. Regras de comunicados

### 6.1 Vigência [Premissa P-4 e P-5]
Um comunicado é **vigente** quando `ativo = true` **e** (`valido_ate` é nulo **ou** `agora < valido_ate`), com `agora` do `Clock` injetável. Isso vale em **todas** as leituras (pública, do feirante e o filtro da Diretoria), então não há janela entre "venceu" e "uma rotina marcou".

`valido_ate` é guardado como **00:00 do dia seguinte em `America/Sao_Paulo`** (AR-5): quem digita "validade 20/12" quer dizer "vale **durante** o dia 20". Com o relógio em UTC (os testes rodam com `-Duser.timezone=UTC`):

| Instante (UTC) | Em Brasília | Comunicado com validade 20/12 |
|---|---|---|
| 21/12 02:59:59 | 20/12 23:59:59 | **vigente** |
| 21/12 03:00:00 | 21/12 00:00:00 | **vencido** |

A validade informada **não pode estar no passado** (400); "hoje" é aceito (vale até o fim de hoje). Sem validade, o comunicado vale até ser retirado.

### 6.2 Quem vê o quê

| Quem | Vê |
|---|---|
| Visitante (sem login) | `PUBLICO` vigentes |
| Feirante, **qualquer status** (`ativo`, `inadimplente`, `suspenso`) | `PUBLICO` e `INTERNO` vigentes (PRD 2.2: o suspenso consulta comunicados) |
| Diretoria | Todos, com a situação (vigente, vencido, retirado) |

`INTERNO` **nunca** sai por `/public/**`: a consulta pública filtra `visibilidade = 'PUBLICO'` no próprio SQL, não na tela.

### 6.3 "Lido"
- É **por associado** e vale para internos **e** públicos (US-21: "os não lidos destacados" sobre a lista completa).
- **Abrir** (expandir o cartão, seção 7.1) marca como lido. Ver a lista não marca.
- **Editar não zera** o "lido" (não há mecanismo de reaviso, Q-3). Retirar tira o comunicado das listas, mas **as leituras permanecem** no banco.
- A marca de leitura é **idempotente por chave primária** (`INSERT ... ON CONFLICT DO NOTHING`): dois toques, ou duas abas, ou a fila reenviando, gravam **uma** linha e o servidor responde 204 nas duas vezes.

### 6.4 Efeito imediato e sem rotina
Editar e retirar gravam na hora e a próxima leitura já vê o novo estado. Não há job, não há "recálculo": a vigência é uma condição da consulta (6.1).

### 6.5 Texto [Premissa P-8, ver Q-2]
Texto simples. O servidor aparda espaços das pontas e confere os limites; o aplicativo mostra o texto **com as quebras de linha** e **escapado** (interpolação do Angular, nunca `innerHTML`), então `<script>` aparece como texto e não executa. Não há link clicável, Markdown nem HTML.

### 6.6 Auditoria [Premissa P-9]
Publicar, editar e retirar gravam em `auditoria` (entidade `comunicado`, ação `COMUNICADO_PUBLICADO`, `COMUNICADO_EDITADO` ou `COMUNICADO_RETIRADO`, autor e data). O **detalhe leva só rótulos e identificadores** (por exemplo, a visibilidade), **nunca título nem texto** (regra do `AuditoriaService`). Leitura de comunicado não é auditada (não é mudança de status, valor, baixa nem estorno, RNF-SEG-07).

### 6.7 Marcar como lido pela fila [Premissa P-10]
Novo `tipo` **`leitura`** em `FilaDeEnvio`, com `comunicadoId`, rota do `POST`, FIFO, mesmas esperas (5 s, 30 s, 2 min, 5 min, 10 min), 401 pausa sem perder (Arquitetura 5.3). Uma diferença **deliberada** em relação aos outros tipos: **404 não vira "Falhou"**. Se o comunicado foi retirado ou venceu enquanto o aviso esperava na fila, não há nada a marcar, então a ação é **descartada em silêncio**. Mostrar "Falhou. Toque para tentar de novo" para uma marca de leitura que já não faz sentido seria ruído sem saída. Qualquer outro 4xx e os erros de rede seguem a regra geral. Se o comunicado já está lido localmente, tocar de novo **não** enfileira outra ação.

---

## 7. Interface

Tokens e componentes base da S1 valem: toque ≥ 48 px, texto ≥ 16 px (ação ≥ 18 px), contraste ≥ 7:1, estado sempre em texto **e** ícone, ação principal na metade inferior (RNF-USA-02). **Nenhum componente de biblioteca.** Telas numeradas na sequência das anteriores (a última foi a T-F9 e a T-A9).

| Rota | Tela | Perfil |
|---|---|---|
| `/comunicados` | **T-F10 Comunicados** (rota sob demanda dentro do layout do feirante) | Feirante |
| `/diretoria/comunicados` | **T-A10 Comunicados** (rota sob demanda dentro do layout da Diretoria) | Diretoria |
| `/` (existente) | **T-C1 Vitrine**, bloco "Avisos da feira" | Público |

### 7.1 Feirante

| Peça | Conteúdo |
|---|---|
| **Faixa de comunicados novos** (no layout, ao lado da faixa de cobrança) | "Você tem 1 comunicado novo." ou "Você tem N comunicados novos." com o link **"Ler comunicados"**. É uma região `status`. **Some** quando não há não lidos. Aparece também para o feirante `suspenso` (ele pode ler). Ver Q-8 |
| **Cartão "Comunicados" na Carteirinha** | Ao lado do botão "Mensalidades", com "N novos" ou "Nenhum novo" |
| **T-F10 Comunicados** | Lista em cartões, do mais recente ao mais antigo. Cada cartão: título, "Publicado em dd/mm", selo de público (**"SÓ ASSOCIADOS"** ou **"PÚBLICO"**, texto e ícone), "Válido até dd/mm" quando houver, e o selo **"NOVO"** (texto e ícone, não só cor) nos não lidos, que também ganham borda e fundo de destaque dos tokens. Um botão de **48 px** **"Ler"** / **"Fechar"** expande o texto no próprio cartão (`aria-expanded`); **expandir um não lido o marca como lido** e o selo "NOVO" some. Estado vazio: "Nenhum comunicado no momento." Sem rede, a lista vem do aparelho com **"Atualizado em dd/mm hh:mm"** |
| **Abrir offline** | Expandir sem rede mostra o texto do cache, marca como lido **provisoriamente** e enfileira a ação (6.7). Sem selo por cartão por padrão (Q-10): a faixa de conexão já conta "Enviando N ações" quando a rede volta |

**Por que expandir no cartão e não ter uma tela de detalhe** [Premissa P-8]: a lista já traz o texto completo (no máximo 2000 caracteres e 30 itens), o que dá leitura offline sem rota nova e sem segunda chamada, e abrir = tocar em "Ler" fica inequívoco para a regra do US-21.

### 7.2 Visitante: bloco "Avisos da feira" na vitrine [Premissa P-11, ver Q-9]
Acima de "Dias e horários", só quando houver avisos. Título da seção "Avisos da feira". Cada aviso é um cartão recolhido com título, "Publicado em dd/mm" e o botão "Ler" de 48 px que expande o texto (elemento nativo ou `aria-expanded`, sem biblioteca). Mostra até **5** avisos; havendo mais, o botão "Mostrar mais avisos (N)" expande a lista **no próprio lugar** (sem rota nova). Nunca mostra `INTERNO` (o servidor nem o envia). Se a chamada falhar ou não houver rede nem cópia, a seção **simplesmente não aparece** e o resto da vitrine funciona.

### 7.3 Diretoria: T-A10 Comunicados
Em PC e celular (mesmos tokens, mais espaço a partir de 1024 px). Uma única rota; o formulário abre **na própria tela**, sem rota nova.

| Peça | Conteúdo |
|---|---|
| **Lista** | Filtro **Todos / Vigentes / Vencidos / Retirados**. Cada item: título, selo de público, **selo de situação** (`VIGENTE`, `VENCIDO`, `RETIRADO`, texto e ícone), "Publicado em dd/mm", "Válido até dd/mm" (ou "Sem validade"), e, se a Q-7 passar, "Lido por N de M associados". Ações **"Editar"** e **"Retirar"** (esta some nos retirados) |
| **Formulário** ("Novo comunicado" / "Editar") | Título (com contador), texto (com contador), público em duas opções de rádio ("Só associados" e "Todo mundo, inclusive sem login"), validade opcional (campo de data nativo, com a dica "Vale durante esse dia."), botão **"Publicar"** (ou "Salvar"). Com "Todo mundo" marcado, aviso fixo: **"Qualquer pessoa vai poder ler. Não escreva telefone, endereço ou outro dado pessoal."** |
| **Diálogos** | **Retirar:** "Retirar o comunicado “[título]”? Ele some agora para todos." com "Retirar" e "Cancelar". **Mudar de "Só associados" para "Todo mundo" ao editar:** "Este comunicado vai passar a aparecer na vitrine, para qualquer pessoa. Continuar?" (Q-5) |
| **Erros** | Em português simples, junto do campo: "Escreva um título.", "O título passa de 120 letras.", "A data de validade já passou." |
| **Menu** | Novo item "Comunicados" em `DiretoriaLayout` |

### 7.4 Offline do feirante [Premissa P-12, ver Q-10]
A leitura de `/feirante/comunicados` é gravada no IndexedDB (`CHAVE_COMUNICADOS`) **com o carimbo "Atualizado em dd/mm hh:mm"**, no mesmo molde de `CobrancaFeirante`, e é apagada no logout e na troca de feirante (`limparTudo` já limpa dados e fila). O Service Worker guarda a lista **pública** pelo grupo de dados já existente (estratégia de rede primeiro, 3 s de espera, até 1 dia), com a URL nova no `ngsw-config.json`. A Diretoria é só online (Arquitetura 5.3). O restante da US-37 e a tela de pendências continuam na S9.

---

## 8. Orçamento de bundle e acessibilidade (RNF-PWA-04, ux-tokens seção 9) [Premissa P-13]

### 8.1 Bundle
- **Meta:** JS inicial ≤ 300 KB gzip (`frontend/scripts/check-bundle.mjs` falha o build). Medida da S7: **84,0 KB**.
- **Estimativa:** T-F10, a faixa, o cartão da Carteirinha, o bloco da vitrine e a T-A10 ficam em **rotas e componentes sob demanda** (a vitrine, o layout do feirante e o da Diretoria já são carregados sob demanda). O que pode tocar o JS inicial: **duas entradas de rota** em `app.routes.ts` e os **métodos e tipos novos do `ApiService`** (a S6 somou +0,15 kB e a S7 somou 0 kB fazendo algo equivalente). O tipo novo da fila e a chave do armazenamento ficam nos chunks do feirante.
- **Critério:** variação do JS inicial **≤ 2 KB gzip** em relação ao número do passo 1 e **nenhum chunk novo no carregamento inicial**. Se passar, o plano **para e pergunta** antes de seguir. O passo 1 mede antes e o passo 14 mede depois, com `npm run check:bundle` e a lista de chunks do `ng build`. Os chunks novos sob demanda são registrados no PR (a T-F10 da S7 ficou em 2,9 KB).
- **Sem dependência nova.** Expandir usa elemento nativo ou `aria-expanded`; validade usa `<input type="date">` nativo; datas usam `data.ts`.
- Estilo: componentes novos respeitam `anyComponentStyle` (aviso em 4 kB) e reaproveitam as classes dos tokens.

### 8.2 Acessibilidade (axe)
- Telas e estados novos entram em `acessibilidade.spec.ts` (axe-core no jsdom, **sem violações críticas**): T-F10 (com não lidos, tudo lido, vazia, cartão expandido), a faixa de novos (singular e plural), o bloco da vitrine (recolhido e expandido, com "mostrar mais"), a T-A10 (lista, formulário em branco, formulário com erro, formulário com aviso de público, os dois diálogos), o cartão da Carteirinha.
- Contraste e tamanho de texto seguem em `tokens-ux.spec.ts` (o jsdom não calcula cor renderizada). Os pares novos (selos "NOVO", "SÓ ASSOCIADOS", "PÚBLICO", `VIGENTE`, `VENCIDO`, `RETIRADO`, a faixa de novos) **usam só cores já validadas**; qualquer cor nova entra nesse teste.
- Regras específicas: botão "Ler" com `aria-expanded` e `aria-controls`; a faixa é região `status` (anunciada sem roubar o foco); campos com rótulo e erro ligado por `aria-describedby`; o foco vai para o título da lista depois de publicar ou retirar; alvos ≥ 48 px; telas cabem em **360 px sem rolagem horizontal**; estado nunca só por cor (revisão em escala de cinza); texto longo quebra linha (`overflow-wrap`).
- **Medição no navegador:** o E2E confere 360 px sem rolagem horizontal e alvo ≥ 48 px por caixa do elemento. **O E2E atual não usa axe** (conferi por busca no código); o axe fica no jsdom, e esta fatia não acrescenta dependência para isso.

---

## 9. Critérios de aceite e onde são provados

Testes de integração: Testcontainers com PostgreSQL, **`mvn -B verify -Duser.timezone=UTC` no JDK 25**, `RelogioDeTeste` (`avancar`, `zerar`), `feira.rotinas.habilitadas=false` por padrão (a S8 não cria rotina). Virada do dia em Brasília: com o relógio em UTC, 02:59:59 UTC ainda é o dia anterior e 03:00:00 UTC é o dia seguinte.

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | **Migration:** `V5__comunicados.sql` é o único arquivo novo; aplica em banco vazio; `visibilidade` fora de `INTERNO`/`PUBLICO` é recusada; `valido_ate` ≤ `publicado_em` é recusada; segunda linha de leitura do mesmo par `(comunicado, associado)` é recusada; o índice parcial existe | `MigracaoIT` (estendido) |
| 2 | **Vigência:** `ativo` sem validade é vigente; validade futura é vigente; no instante exato de `valido_ate` está vencido; `ativo = false` nunca é vigente; **validade 20/12 vale às 02:59:59 UTC de 21/12 e vence às 03:00:00** | `VigenciaDoComunicadoTest`, `ComunicadosPublicosIT` |
| 3 | **Publicar:** 201; `publicado_em` vem do relógio; autor é o usuário do token; título em branco, título e texto acima do limite, visibilidade inválida e validade passada dão 400; validade de **hoje** é aceita; feirante recebe 403 e sem token 401 | `ComunicadoAdminIT` |
| 4 | **Listar (Diretoria):** devolve vigentes, vencidos e retirados com a `situacao` certa; o filtro por situação funciona; ordem do mais recente; paginação padrão 20 e máximo 50; **sem N+1** (mesmo teste de contagem de comandos da S6) | `ComunicadoAdminIT` |
| 5 | **Editar:** altera título, texto, público e validade; **não** altera `publicado_em` nem o autor; **não zera leituras**; estender a validade de um vencido o torna vigente de novo; editar retirado dá 409 `COMUNICADO_RETIRADO`; id inexistente dá 404 | `ComunicadoAdminIT` |
| 6 | **Retirar vale na hora:** depois do `DELETE`, a **mesma sequência de chamadas** já não o devolve em `/public/comunicados` nem em `/feirante/comunicados`; repetir dá 204; inexistente dá 404; as leituras **permanecem** no banco | `ComunicadoAdminIT`, `ComunicadosPublicosIT` |
| 7 | **Auditoria:** publicar, editar e retirar gravam **uma** linha cada, com autor e data; o `detalhe` **não** contém título nem texto | `AuditoriaComunicadoIT` |
| 8 | **Público:** devolve **só `PUBLICO` vigentes**; um `INTERNO` vigente **nunca** aparece; vencido e retirado somem; ordem do mais recente; no máximo 20; **sem** autor, visibilidade nem contagem; funciona sem token; traz `ETag` e responde **304** com `If-None-Match`; `Cache-Control: public, max-age=60` | `ComunicadosPublicosIT` |
| 9 | **Feirante, lista:** traz internos e públicos vigentes do mais recente ao mais antigo; `lido` é **por associado** (dois feirantes veem valores independentes); funciona para `ativo`, `inadimplente` e `suspenso`; no máximo 30; 401 sem token e 403 para a Diretoria; resposta com `Cache-Control: no-store`; sem autor | `ComunicadosFeiranteIT` |
| 10 | **Feirante, leitura:** 204 e marca; repetir dá 204 **sem duplicar** e mantém a data da primeira; comunicado **retirado, vencido ou inexistente** dá 404 `COMUNICADO_NAO_ENCONTRADO`; a leitura de um feirante não aparece para outro; vale para `PUBLICO` e `INTERNO` | `ComunicadosFeiranteIT` |
| 11 | **Concorrência:** duas leituras **simultâneas** do mesmo par `(comunicado, associado)` gravam **uma** linha e ambas respondem 204 | `LeituraConcorrenteIT` |
| 12 | **Arquitetura:** `comunicado` sem ciclo e só com as dependências da seção 4; `associacao`, `cobranca`, `reserva`, `feirante` e `vitrine` não dependem de `comunicado`; as regras antigas seguem verdes | `ArquiteturaTest` |
| 13 | **Fila, tipo `leitura`:** sem rede entra como pendente e **sai ao voltar a conexão**; FIFO com os outros tipos; 5xx e rede retentam com as esperas da Arquitetura 5.3; **404 descarta em silêncio** (sem "Falhou"); 401 pausa **sem perder** a ação; tocar de novo em comunicado já lido **não** enfileira outra | `fila-de-envio.spec.ts`, `offline.spec.ts` |
| 14 | **Cache do feirante:** a lista é gravada com carimbo; sem rede vem do aparelho com "Atualizado em dd/mm hh:mm"; sem rede e sem cópia mostra "Sem conexão. Tente novamente."; a cópia **é apagada no logout e na troca de feirante** | `comunicados-feirante.spec.ts`, `retencao.spec.ts` |
| 15 | **T-F10:** ordem do mais recente; não lidos com selo "NOVO" em **texto e ícone**; expandir marca como lido (provisório) e some o selo; fechar não desmarca; estado vazio; selos de público; "Válido até" só quando há | `comunicados.spec.ts` |
| 16 | **Faixa e cartão:** "1 comunicado novo" e "N comunicados novos"; some em zero; atualiza ao ler; região `status`; convive com a faixa de cobrança; o cartão da Carteirinha mostra a contagem | `faixa-comunicados.spec.ts`, `carteirinha.spec.ts` |
| 17 | **Vitrine, bloco de avisos:** sem avisos a seção **não aparece**; com avisos aparecem em destaque; no máximo 5 e "Mostrar mais avisos (N)" expande no lugar; **texto com `<script>` aparece como texto**; falha da chamada **não quebra** a vitrine; nunca renderiza interno | `vitrine.spec.ts` |
| 18 | **T-A10:** validações do formulário (título, limites, validade passada) com mensagem em português; contadores; aviso de dado pessoal quando "Todo mundo"; **diálogo ao mudar para público**; diálogo de retirada; filtros; selos de situação; erros 400, 404 e 409 viram mensagem | `comunicados-diretoria.spec.ts` |
| 19 | **Render seguro:** o texto de um comunicado nunca é inserido como HTML | `comunicados.spec.ts`, `vitrine.spec.ts` |
| 20 | **Acessibilidade e contraste:** telas e estados novos passam no axe do jsdom, nos pares de contraste e no alvo de toque, e cabem em 360 px | `acessibilidade.spec.ts`, `tokens-ux.spec.ts` |
| 21 | **E2E, Diretoria publica e retira:** a Diretoria publica um `INTERNO` e um `PUBLICO` (títulos únicos), vê os dois na lista, edita um, e retira ao final | E2E `comunicados-diretoria.spec.ts` |
| 22 | **E2E, visitante:** na vitrine sem login aparece **só o público**; chamar `/api/v1/public/comunicados` **não** contém o título do interno; depois de retirado, o aviso some ao recarregar | E2E `comunicados-visitante.spec.ts` |
| 23 | **E2E, feirante (viewport de celular):** vê os dois com "NOVO" e a faixa com a contagem; abre um e o selo some e a contagem cai; **recarrega e continua lido**; com a rede desligada, abre outro e, ao religar, o servidor o registra como lido (confere recarregando); 360 px sem rolagem horizontal e alvos ≥ 48 px | E2E `comunicados-feirante.spec.ts` |
| 24 | **JS inicial** dentro de 300 KB gzip, variação ≤ 2 KB, nenhum chunk novo no carregamento inicial | `npm run build` (com `check-bundle`) |
| 25 | **Regressão:** as suítes das S2 a S7 (contagens do passo 1) e os E2E existentes seguem verdes | Suítes completas |

**E2E [Premissa P-14]:** os comunicados são **globais** (a lista pública mostra todos os vigentes), então os arquivos novos rodam em **modo serial**, usam **títulos únicos por teste**, conferem por **presença** (e não por contagem total) e **retiram o que criaram** no fim, para não sujar os E2E da vitrine. Como o E2E não avança o relógio (S5 P-10, S7 P-15), a **expiração por tempo** não é reproduzível ali: ela fica nos critérios 2, 8 e 10, com o `RelogioDeTeste`. O E2E prova a **retirada**, que é imediata.

---

## 10. Premissas e decisões abertas

### 10.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | **Uma migration** (`V5__comunicados.sql`) com as duas tabelas exatamente como a Arquitetura 3.5, mais restrições de integridade | Colunas extras (`atualizado_em`, `versao`) |
| P-2 | Sem `versao`: **a última gravação vence** na edição | `@Version` e o 409 `CONFLITO_DE_VERSAO` que a S7 já mapeou |
| P-3 | Módulo `comunicado` (`shared` e `auth.api`); `AssociadoDoToken` **copiado** pela terceira vez | Extrair `AssociadoDoToken` para `auth.api` antes do passo 6 (refactor puro) |
| P-4 | Vigência **calculada na consulta** com o `Clock`; **sem rotina agendada** | Job que marca vencidos (desnecessário e criaria janela de atraso) |
| P-5 | `valido_ate` = início do dia seguinte em Brasília (limite exclusivo); a API usa a data | Gravar 23:59:59 do último dia |
| P-6 | Lista do feirante sem paginação (até 30); pública até 20; da Diretoria paginada (20, máximo 50) | Paginar tudo |
| P-7 | Sem endpoint de contador: a faixa usa a lista | `GET /feirante/comunicados/nao-lidos` |
| P-8 | Texto simples; expandir **no cartão**, sem rota de detalhe | Rota `/comunicados/:id` (mais um chunk e uma segunda chamada) |
| P-9 | Auditoria de publicar, editar e retirar, **sem título nem texto** | Sem auditoria (a Arquitetura só a exige para status, valores, baixas e estornos) |
| P-10 | Na fila, **404 de leitura descarta em silêncio** | 404 vira "Falhou" como os outros 4xx |
| P-11 | `GET /public/comunicados` **independente** de `/public/feira`; URL no grupo de dados do Service Worker | Embutir os avisos em `/public/feira` |
| P-12 | Cache do feirante no IndexedDB com carimbo, no molde de `CobrancaFeirante` | Sem cache nesta fatia (Q-10) |
| P-13 | Telas novas em rotas sob demanda; sem dependência nova | n/a |
| P-14 | E2E serial, títulos únicos, cada teste retira o que criou | Só integração |

### 10.2 Decisões (Q-1 a Q-11 aprovadas em 2026-12-11, conforme as recomendações)

> Todas as perguntas abaixo foram respondidas como **aprovadas na recomendação** da coluna da direita. A coluna da esquerda fica como registro do que foi perguntado. Q-8 inclui a condição de que a Carteirinha continue cabendo em 360×640 sem rolagem.

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | **DECIDIDA em 2026-12-11: (a).** Mergear o PR da S4 a S7 na `main` e cortar a S8 da `main`. O passo 1 só começa depois do merge. **Base do código.** A S4 a S7 **não estão na `main`**: estão só na branch `claude/new-session-868c42`, sem PR (ver o aviso do topo). A S8 precisa delas (a `V5` só faz sentido depois da `V4`; o layout do feirante, a fila e a Carteirinha vêm da S7). Como seguimos? **(a)** abrir e mergear o PR da S4 a S7 na `main` e cortar a branch da S8 da `main`; **(b)** cortar a branch da S8 **da branch da S7** e abrir o PR da S8 empilhado nela | **(a)**, porque a S4 e a S5 são o par que libera o piloto e a S6 e a S7 já foram validadas, então a S8 nasce de uma `main` verdadeira e o PR dela fica pequeno. **(b)** é seguro se você quiser andar antes de revisar a S4 a S7, com o custo de um PR que mostra as quatro fatias juntas até elas serem mergeadas |
| **Q-2** | **Forma e limites do texto.** Texto simples (sem negrito, link, imagem ou Markdown), título até **120** caracteres e texto até **2000**, quebras de linha preservadas, links **não** clicáveis. Aceita? (A Arquitetura 3.5 não fixa tamanho.) | **Sim.** Cobre aviso de feira, sem abrir superfície de ataque (HTML) nem de upload. Se a associação quiser link clicável (por exemplo, para um formulário), é Fase 2 e passa por revisão de segurança |
| **Q-3** | **Ciclo de vida.** Confirma: **(a)** editar **não zera** o "lido" (não há aviso de novidade; quem leu a versão antiga não é reavisado); **(b)** **retirar é definitivo** (não existe "reativar"; para republicar, cria-se outro e editar um retirado dá 409); **(c)** estender a validade de um comunicado **vencido** o devolve a vigente | **Sim aos três.** (a) evita um mecanismo de reaviso que o PRD não pede, (b) mantém "retirar = vale na hora" sem estado intermediário, (c) é só efeito da regra de vigência. Alternativa a (b): botão "Republicar", pequeno de acrescentar |
| **Q-4** | **Validade só por data.** O campo é uma **data** (vale durante o dia inteiro, até 23:59 de Brasília) e não "data e hora". A data **passada** é recusada; sem data, vale até retirar. Aceita? | **Sim.** É o que a Diretoria costuma querer ("vale até 20/12") e dispensa fuso e hora no formulário. Se precisar de hora (por exemplo, "só até as 8h de sábado"), a mudança é só no campo e no limite, sem migration |
| **Q-5** | **Mudar o público na edição.** Pode a Diretoria passar um comunicado de "Só associados" para "Todo mundo"? Com o PRD silencioso, a opção é **(a)** permitir, com **diálogo de confirmação** ("vai aparecer na vitrine para qualquer pessoa") ou **(b)** travar o público depois de publicado (para mudar, retira e publica outro) | **(a)**, porque errar o público é o engano mais provável e refazer perde as leituras. O sentido contrário (público para interno) é livre, sem diálogo. A trava (b) é mais simples e segura, ao custo de perder as leituras |
| **Q-6** | **Quem lê comunicado interno.** Confirma que **todo feirante autenticado** lê os internos, **inclusive `inadimplente` e `suspenso`** (PRD 2.2 diz que o suspenso consulta comunicados), sem segmentação por setor ou box? | **Sim.** É literal no PRD 2.2 (o suspenso tem acesso a comunicados), e segmentar é Fase 2 |
| **Q-7** | **Medir a leitura.** O Brief tem a meta "≥ 70% dos associados visualizaram os comunicados" (seção de métricas), mas **nenhuma história pede ver isso**. Quer **(a)** uma contagem agregada por comunicado na lista da Diretoria ("Lido por N de M associados", sem nomes), com M = associados **não suspensos** no momento da consulta, ou **(b)** nada na tela, e a meta se mede por consulta ao banco no piloto? | **(a)**, porque a leitura já está gravada e é uma consulta agregada sem dado pessoal na tela; sem ela a meta do piloto não se mede sem acesso ao banco. Custa uma interface em `associacao.api` e um campo na lista. **(b)** se preferir não ampliar a história US-20 |
| **Q-8** | **Como o feirante chega em "Comunicados" sem 5ª aba** (a barra tem 4 itens e, a 16 px, cinco não cabem em 360 px, S7 Q-11). Opções: **(a)** faixa de "N novos" no topo **mais** cartão na Carteirinha, e link direto, sem aba nova; **(b)** juntar Carteirinha, Mensalidades e Comunicados numa aba "Associação"; **(c)** trocar uma aba existente. E quando houver **duas faixas** (cobrança e comunicados) ao mesmo tempo: mostrar as duas ou só a mais crítica? | **(a)**, com **as duas faixas visíveis** (a de comunicados é de uma linha, com alvo de 48 px). A faixa fica enquanto houver não lido, então a descoberta é ativa. Se o piloto mostrar que feirante em dia não acha os comunicados, promove-se a aba **(b)**. Risco de espaço a 360 px medido no E2E |
| **Q-9** | **Aviso público na vitrine.** O bloco "Avisos da feira" fica **acima de "Dias e horários"**, recolhido, mostra até **5** com "Mostrar mais" no lugar e **não** tem rota própria. Prefere **(a)** isso, ou **(b)** só um resumo curto e um link para uma página `/avisos`? | **(a)**. Mantém a vitrine focada em achar banca e produto (o objetivo do cliente) sem rota nova nem bundle extra; o aviso fica "em destaque" (US-22) sem empurrar a busca para baixo, porque nasce recolhido |
| **Q-10** | **Cache offline e fila nesta fatia, ou na S9?** O texto do PO põe o cache de comunicados na S9. As S3, S4 e S7 guardaram cada uma o cache do que é seu. Mantemos o padrão: **(a)** a S8 entrega a lista do feirante no aparelho, a lista pública no Service Worker e o tipo `leitura` na fila (a S9 só verifica e fecha), ou **(b)** deixa tudo isso para a S9? Junto: o selo de fila **por cartão** em "marcar como lido" fica **silencioso** (só o contador da faixa de conexão) ou aparece "Pendente de envio" em cada cartão? | **(a)** e **silencioso**. O uso real é 4G caindo, e a leitura de comunicado offline é o caso mais simples de entregar (o armazenamento já existe). Marca de leitura não é uma decisão do feirante que ele precise conferir; falha por comunicado retirado é descartada (P-10). O selo por cartão fica para a S9 se o piloto pedir |
| **Q-11** | **Parte "Fora": confirmar o que não entra.** Notificação (push, e-mail, WhatsApp), segmentação, agendamento, rascunho, fixar, anexo e documento, link clicável ficam **fora** (Fase 2), mesmo sendo pedidos comuns de uma associação. Confirma? | **Sim.** Todos dependem de plataforma que o MVP evitou de propósito (upload, notificação, conta) ou de regra de produto sem decisão (`roadmap-fases.md`, frente 3). O mural de **documentos** já está registrado como Fase 2+ |

---

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-1 | **Comunicado público publicado por engano** continua visível: até 60 s no cabeçalho de cache, até 1 dia no Service Worker de quem está sem conexão, e no aparelho do feirante até a próxima atualização | Retirar vale **no servidor na hora**; aviso fixo e confirmação ao tornar público (7.3, Q-5); a latência fica documentada. **Não há como recolher uma cópia já guardada em aparelho offline**, e isso fica claro para a Diretoria no manual da S9 |
| R-2 | **Dado pessoal de terceiro no texto** de um comunicado público | Aviso fixo no formulário quando o público é "Todo mundo" (7.3); o texto nunca é HTML; sem upload |
| R-3 | **Duas faixas empilhadas** (cobrança e comunicados) tomam a tela a 360 px | Faixa de comunicados de uma linha; medição no E2E (critério 23); Q-8 decide se mostra as duas |
| R-4 | **O feirante nunca acha "Comunicados"** e a meta de leitura (≥ 70%, Brief) falha | Faixa ativa enquanto houver não lido, cartão na Carteirinha, link direto; o piloto decide a promoção de aba (Q-8) |
| R-5 | **"Lido" mede abertura**, não compreensão | Registrado; a meta do Brief fala em "visualizaram". Sem confirmação de ciência (Fase 2) |
| R-6 | **Duas pessoas da Diretoria editam o mesmo comunicado** e uma sobrescreve a outra | Aceito na S8 (P-2); a alternativa `@Version` + 409 está pronta no sistema desde a S7 |
| R-7 | **Comunicados e leituras nunca são expurgados** | Volume pequeno (dezenas por ano); a lista do feirante e a pública têm teto; sem dado de cliente, então a retenção de 30 dias não se aplica. Se quiserem política de guarda, é pergunta de produto à parte |
| R-8 | **Raspagem de `/public/comunicados`** | Os dados são públicos por escolha da Diretoria; lista com teto de 20; ETag e cache de 60 s reduzem custo; o limite por IP vigente do sistema se mantém (a conferir no passo 5 se cobre `GET` público) |
| R-9 | **A S7 não está na `main`** e a S8 depende dela | **Q-1**; passo 1 confirma a base antes de qualquer código |
| R-10 | **O cache do Service Worker não cobre a URL nova** e a lista pública some offline | Passo 10 inclui a URL no `ngsw-config.json`; verificação do build; a verificação completa sob rede intermitente é da S9 |
| R-11 | **Corrida entre abrir offline e a retirada** vira "Falhou" sem sentido | 404 de leitura descarta em silêncio (P-10, critério 13) |

---

## 12. Documentos a atualizar quando a S8 estiver construída (passo 13)
- Este plano: estado, decisões Q-1 a Q-11 fechadas e diferenças para o que foi construído.
- `docs/architecture.md`: **3.5** (a V5 foi `V5__comunicados.sql`, como previsto pela D-1, com as restrições acrescentadas), **6.6** (paginação e filtro `situacao` da lista da Diretoria, `COMUNICADO_RETIRADO` 409, 404 de leitura para comunicado não vigente, campos dos itens, ausência de autor), **5.1** (a URL de comunicados no grupo de dados).
- `README.md`: seção da S8, contagem de testes, como rodar o E2E.
- `docs/roadmap-fases.md`: situação da S8.
- Os docs `prd.md`, `po-execution-plan.md` e `project-brief.md` **não** mudam.

## 14. Estado final e diferenças para o plano

**Verificação (2026-12-11):** `mvn -B verify -Duser.timezone=UTC` (JDK 25) verde, 349 testes; frontend `npm test` 307 testes verdes (inclui auditoria `axe` em jsdom das telas novas); bundle inicial 84,0 KB comprimido (variação 0 sobre os 84,0 KB da S7; a tela da Diretoria é um chunk preguiçoso de 4,1 KB); E2E da S8 (`comunicados-diretoria`, `comunicados-visitante`, `comunicados-feirante`) verdes nos dois projetos contra o Docker, e a suíte inteira com 115 verdes e 1 intermitente já existente (`vitrine.spec.ts`, busca por "maca e2e NNNN": falhou 2 de ~30 execuções; o sufixo curto pode casar com produtos de outros testes. Não toca em código da S8).

**Diferenças para o plano:**
- A paginação da lista da Diretoria usa os parâmetros `page` e `size` (padrão do projeto), não `pagina`/`tamanho`; o filtro é `situacao` (`TODOS`, `VIGENTE`, `VENCIDO`, `RETIRADO`).
- Q-7 exigiu um contrato novo entre módulos: `associacao.api.TotalDeAssociados` (implementado por `associacao.service.ContagemDeAssociados`). Cada item da lista da Diretoria traz `leituras` e `totalAssociados`.
- O teste de "sem N+1" não usa estatísticas do Hibernate, porque o módulo usa `JdbcClient`; a lista é uma consulta só (provada por contagem de linhas e pelo `ArquiteturaTest`).
- **Carteirinha 360 × 640:** o cartão "Comunicados" (com a contagem) entra na grade de ações e o botão "Sair" subiu para o cabeçalho, ao lado do título, para a tela continuar sem rolagem. Na Carteirinha a faixa "Você tem N comunicados novos" **não aparece** (o cartão já mostra a contagem); nas outras telas do feirante ela aparece. Os testes E2E de carteirinha da S1/S2 seguem verdes.
- O cache de 60 s das respostas públicas (R-1) significa que quem já abriu a vitrine pode ver um aviso retirado por até 1 minuto; o E2E prova a retirada com um visitante novo.

## 13. O que este plano não faz
- Não escreve código de produção, testes nem migration SQL (a seção 3 descreve a estrutura; o arquivo só nasce no passo 2).
- Não altera `docs/prd.md`, `docs/architecture.md`, `docs/po-execution-plan.md` nem os planos das fatias anteriores agora.
- Não antecipa a S9 (tela de pendências, instalação, medição sob rede intermitente, deploy, backup) nem a Fase 2 (anexos, notificação, segmentação, agendamento).
- Não faz `git commit` sem a validação final do usuário.
