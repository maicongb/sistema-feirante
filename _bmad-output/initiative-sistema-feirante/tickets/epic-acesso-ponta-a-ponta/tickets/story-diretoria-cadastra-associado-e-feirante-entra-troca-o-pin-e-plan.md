---
title: 'S1 — Diretoria cadastra associado e feirante entra, troca o PIN e vê a carteirinha'
type: feature
ticket: 'story-diretoria-cadastra-associado-e-feirante-entra-troca-o-pin-e'
created: '2026-12-09'
status: in-progress
baseline_revision: 'e9d3d6b57469f1bed55ed04b4c88cda550882d93'
route: full
route_source: auto
risk: high
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: [docs/s1-acesso-ponta-a-ponta.md, docs/architecture.md, docs/ux-tokens.md, docs/prd.md, docs/po-execution-plan.md, AGENTS.md]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-19, E01-REQ-20, E01-REQ-21, E01-REQ-22, E01-REQ-23, INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9

**Problem:** O repositório não tem código. Sem o esqueleto, a migration 1 e a jornada de acesso, nenhuma fatia seguinte pode começar.

**Approach:** Seguir `docs/s1-acesso-ponta-a-ponta.md` seção 3 em incrementos verificáveis: backend (Spring Boot, Flyway, testes com banco real), depois frontend Angular (telas T-F1 a T-A3), depois PWA, Compose e CI. Contratos da seção 6 e telas da seção 8 valem como estão.

## Boundaries & Constraints

**Always:** `INV-1` negar por padrão (só `/auth`, `/admin`, `/feirante`). `INV-2` PIN com HMAC-SHA-256 (pepper) + BCrypt custo 11. `INV-3` sem PIN, senha ou telefone completo em log, auditoria ou erro. `INV-4` associado sempre pelo token. `INV-5` sem CPF e sem upload. `INV-6` estado com texto e ícone. `INV-7` toque ≥ 48 px, texto ≥ 16 px. `INV-8` contraste ≥ 7:1. `INV-9` mensagens em português simples. Pacote raiz `br.org.associacaofeirantes`. Relógio sempre injetável. Entidades JPA não saem do módulo; `associacao` → `auth`, nunca o inverso.

**Never:** `configuracao_associacao`, banca, categoria, produto, reservas, lançamentos, comunicados, fila de escrita offline, cache de dados autenticados, limite numérico de boxes. Endpoints de edição ou mudança de status (S2). Biblioteca de UI ou de ícones, MapStruct, Quartz, Redis, CORS. Envio do PIN por qualquer canal. Segredo real no repositório. Editar PRD, Arquitetura ou tokens de UX (contradição vira `Source conflict:` nas Notes da iniciativa). `git commit` sem validação do usuário.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-01 | Cadastro válido | Diretoria, nome + telefone | 201, status `ativo`, usuário `FEIRANTE` com troca pendente, sem banca (REQ-06) | n/a |
| E01-REQ-02 | PIN gerado | Sem `pinInicial` | `pinGerado` de 6 dígitos só na 1ª resposta | Lista e 2ª chamada não o trazem |
| E01-REQ-03 | Telefone repetido | Mesmo telefone, com ou sem máscara | n/a | 409 `TELEFONE_JA_CADASTRADO`, nada criado |
| E01-REQ-04 | PIN fraco | 123456, 654321, 111111, 121212 | n/a | 422 `PIN_FRACO` |
| E01-REQ-05 | Sem perfil | Token de feirante / sem token | n/a | 403 / 401 |
| E01-REQ-07 | Login feirante | Telefone mascarado + PIN certo | 200, token 30 dias, `deveTrocarPin` | n/a |
| E01-REQ-08 | Credencial errada | Telefone inexistente ou PIN errado | n/a | 401 idêntico nos dois casos |
| E01-REQ-09 | Bloqueio | 5 falhas, depois +15 min | 423 com `bloqueadoAte` e `Retry-After`, depois 200 | Contador zera no sucesso |
| E01-REQ-10 | Suspenso | Status `suspenso`, credenciais certas | 200, carteirinha SUSPENSO | n/a |
| E01-REQ-11/12 | Troca de PIN | Primeiro login; `PUT /auth/pin` | Tela de troca antes de tudo; 204, `versao_token`+1, app entra sem tela de login | 401 pin atual errado (conta falha); 422 fraco |
| E01-REQ-13 | Redefinir PIN | Diretoria, feirante logado | 200 com `pinGerado` ou 204; sessão antiga 401; troca exigida; bloqueio zerado | 404 inexistente; 422 fraco |
| E01-REQ-14 | Sem envio | Cadastro/redefinição | Nenhuma saída a e-mail, SMS ou WhatsApp | Teste de arquitetura |
| E01-REQ-15 | Login Diretoria | E-mail e senha da conta inicial | 200, token 8 h | 401, 423, 429 |
| E01-REQ-16 | Perfis separados | Feirante em `/admin/*` e `/diretoria/*` | n/a | 403 e redirecionamento |
| E01-REQ-17 | Carteirinha | Feirante `ativo`, 360×640 | Nome, telefone, badge ATIVO com ícone, `boxes` vazio, sem rolagem | n/a |
| E01-REQ-18 | Conta inicial | Duas subidas em banco limpo | Um único `DIRETORIA` | n/a |
| E01-REQ-19 | Auditoria | Cadastro e redefinição | `ASSOCIADO_CRIADO`, `PIN_REDEFINIDO` com autor e data, sem PIN | n/a |
| E01-REQ-20 | Limite por IP | 11 logins/min do mesmo IP | n/a | 11º: 429 com `Retry-After` |
| E01-REQ-21 | PWA | Build de produção | Instalável; `/api` fora do cache do service worker | n/a |
| E01-REQ-22 | Sem rede | Login em modo avião | "Sem conexão. Para entrar é preciso internet." | Sem travar |
| E01-REQ-23 | Peso | JS inicial > 300 KB comprimido | n/a | Build falha |

</frozen-after-approval>

## Code Map

Repositório sem código de aplicação. Tudo é criado. Referências: `docs/s1-acesso-ponta-a-ponta.md` (4.2 e 4.3 estruturas, 5 migration, 6 contratos, 8 telas), `docs/architecture.md` (3.2 esquema, 4 segurança, 6 contratos), `docs/ux-tokens.md` (tokens e componentes).

- `backend/` -- Maven, Spring Boot, módulos `shared`, `auth`, `associacao`; testes com Testcontainers.
- `backend/src/main/resources/db/migration/V1__identidade_e_associacao.sql` -- `usuario`, `associado`, `associado_status_hist`, `setor`, `box`, `box_vinculo`, `feira_dia`, `auditoria`.
- `frontend/` -- Angular standalone, rotas sob demanda, tokens em `src/styles/`, `shared/ui`, `core/auth`, `core/http`, features `feirante` e `admin`.
- `deploy/` -- `docker-compose.yml`, `.env.example` sem valores reais.
- `.github/workflows/ci.yml` -- CI (GitHub; `origin` é github.com).

## Tasks & Acceptance

**Execution:** (cada grupo termina verificável; parar e reportar ao fim do backend e do frontend)
- [ ] `backend/pom.xml`, `FeiraApplication`, `README.md` -- esqueleto Maven com Java 21 e versões estáveis registradas -- passo 1
- [ ] `V1__identidade_e_associacao.sql` + teste de migration -- esquema da seção 5, sem tabela de banca, JPA em `validate` -- passo 2, E01-REQ-06
- [ ] `shared/` -- Clock, ProblemDetail com `codigo`, telefone E.164, política e gerador de PIN, auditoria, máscara de log, limite por IP (filtro próprio em memória) -- passo 3, REQ-04, REQ-20
- [ ] `auth/` -- usuário, pepper+BCrypt, JWT HS256 com `ver`, bloqueio por conta, dois logins, `PUT /auth/pin`, `GET /auth/me` -- passo 4, REQ-07 a 09, 12, 15
- [ ] inicializador da Diretoria -- cria conta se não houver `DIRETORIA` -- passo 5, REQ-18
- [ ] `associacao/` -- cadastro, lista paginada, redefinir PIN, carteirinha -- passo 6, REQ-01 a 03, 05, 10, 13, 17, 19
- [ ] `SecurityConfig` + cabeçalhos + teste de arquitetura (AR-10) + teste de rota negada e de log limpo -- passo 7, INV-1, INV-3, REQ-14, REQ-16
- [ ] `frontend/` -- scaffolding, tokens, componentes base, interceptors, guards, telas T-F1 a T-A3, tela de PIN gerado -- passo 8, REQ-02, 11, 12, 16, 17, 22
- [ ] `ngsw-config.json`, `manifest.webmanifest` -- service worker só do app, `/api` fora -- passo 9, REQ-21
- [ ] `deploy/`, `.github/workflows/ci.yml`, orçamento de bundle -- um comando sobe tudo; CI roda tudo -- passo 10, REQ-23

**Acceptance Criteria:**
- E01-REQ-02: WHEN o app sai da tela de PIN gerado, the app shall descartar o PIN da memória.
- E01-REQ-17: WHEN a tela mede 360 × 640 px, the carteirinha shall caber sem rolagem vertical.
- INV-7/8: WHEN a CI roda, the build shall falhar se um par de cores cair abaixo de 7:1, um alvo abaixo de 48 px ou um texto abaixo de 16 px.
- INV-6/9: WHEN a CI roda a auditoria de acessibilidade, the telas da fatia shall ter zero violações críticas.

## Implementation Notes

**Trilha de backend (2026-12-09), `mvn verify` com JDK 25.0.4: 88 testes verdes.** Implementado direto, sem subagente. Trabalho feito no worktree `claude/ticket-1-1-s1-0d5556` (mesmo commit `e9d3d6b` da `main`).
- JDK 25 por pedido do usuário (o plano citava 21). Spring Boot 4.2.0. Surefire roda `*Test` e `*IT` na mesma fase.
- `auth` não depende de `associacao`: o SPI `auth.api.IdentidadeFeirante` (implementado em `associacao`) devolve `associadoId` para o token e o nome para `/auth/me`.
- Teste de arquitetura usa ArchUnit (só escopo de teste), cobre AR-10 e REQ-14.
- Atenção: troca de PIN aceita repetir o PIN atual (o contrato não proíbe). Sem `actuator` (não pedido na S1). PINs informados no cadastro têm de ter 6 dígitos (400 se não).
- Pendente: frontend, PWA, `deploy/`, CI e `Dockerfile` do backend.

**Frontend, PWA, deploy e CI (2026-12-09):** Angular 22 (zoneless, standalone, signals) em `frontend/`. 99 testes vitest verdes (utils, guards, sessão, interceptor, 6 telas, tokens de UX, axe). `npm run build` passa; JS inicial = 80,5 KB gzip (limite 300 KB, `scripts/check-bundle.mjs`). Compose (db+backend+nginx) sobe e o fluxo Diretoria cadastra -> feirante entra (`deveTrocarPin=true`) foi conferido por HTTP.
Desvios e pontos de atenção: teclado numérico nativo no PIN (sem teclado próprio de 64 px); CSP do nginx com `style-src 'unsafe-inline'` (estilos de componente do Angular); `inlineCritical` desligado para manter `script-src 'self'`; service worker NÃO verificado em navegador real (o navegador embutido não registra SW); `proxies-confiaveis` fica vazio no Compose, então o limite de login enxerga o IP do nginx; `deploy/.env` local usa só valores de desenvolvimento (ignorado pelo git); verificação em Android real sob sol segue pendente.

## Plan Change Log

## Review Triage Log

## Design Notes

- Java 21 (JDK em `C:\Program Files\Java\jdk-21`; `JAVA_HOME` padrão da máquina é 17, então os comandos usam `JAVA_HOME` do 21). Spring Boot e Angular na versão estável vigente.
- Limite por IP: filtro próprio com janela por minuto (ADR-10), sem biblioteca. IP via `X-Forwarded-For` só do proxy confiável.
- Login silencioso: o app guarda o PIN novo só na memória durante a troca, chama `/auth/feirante/login` e descarta.
- Testes de integração usam Testcontainers, que exigem o Docker Desktop ligado.

## Verification

**Commands:**
- `JAVA_HOME="C:/Program Files/Java/jdk-21" mvn -f backend/pom.xml verify` -- expected: testes de unidade, integração, arquitetura e migration verdes
- `npm --prefix frontend test -- --watch=false` -- expected: testes de unidade e componente verdes
- `npm --prefix frontend run build` -- expected: build de produção passa e respeita o orçamento de 300 KB
- `docker compose -f deploy/docker-compose.yml up --build` -- expected: roteiro da seção 10 passa

**Manual checks (if no CLI):**
- Login e carteirinha em um Android modesto sob luz forte; registrar o resultado nas Notes da história (risco alto).
- Roteiro 1 a 14 da seção 10 em ambiente limpo.
