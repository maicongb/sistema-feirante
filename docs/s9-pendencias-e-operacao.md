# Plano Detalhado da Fatia S9 — Fechamento operacional do MVP: pendências, 4G intermitente, instalação, deploy, backup com LGPD e verificações finais

| Campo | Valor |
|---|---|
| Versão | 1.1 (construída; plano aprovado em 2026-12-11) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seções 2.5, 3.3 S9, 3.6, 3.7), `docs/prd.md` v1.2 (US-37, US-38, US-39, RNF-USA, RNF-CON, RNF-PWA-01 a 04, RNF-RES-01 a 06, RNF-SEG-01, 06, 07 e 09, RNF-CAP-01), `docs/architecture.md` (3.3, 4.5, 4.6, 5.1 a 5.6, ADR-13, AR-3, AR-7, AR-9), `docs/roadmap-fases.md`, `docs/ux-tokens.md`, `docs/s5-expiracao-anonimizacao.md` (R-2, R-3, P-8), `docs/s7-cobranca-feirante-e-inadimplencia.md` (R-8), `docs/s8-comunicados.md` (seções 1.4, 11 e 14), `_bmad-output/.../story-diretoria-cadastra-associado-...md` (verificação 14, E01-REQ-21) |
| Código lido | Estado da `main` em `c9073c6` (S8 mergeada): `deploy/docker-compose.yml`, `deploy/.env.example`, `frontend/nginx.conf`, `frontend/ngsw-config.json`, `frontend/public/manifest.webmanifest`, `frontend/scripts/check-bundle.mjs`, `app.config.ts`, `app.routes.ts`, `FilaDeEnvio`, `ArmazenamentoLocal`, `FaixaConexao`, `FeiranteLayout`, `Carteirinha`, `RotinasDeReserva`, `RotinasDeCobranca`, `CatalogoPublicoJdbc`, `V1` a `V5`, `.github/workflows/ci.yml`, `e2e/` (config, ajudas, `vitrine.spec.ts`) |
| Decisões aplicadas | **D-1** (migrations por ordem de chegada; a próxima, se houver, é a `V6`), **D-3** (tokens de UX), **AR-7** (retenção de backup alinhada aos 30 dias), **AR-9** (uma instância em um host), padrão "cada fatia guarda o cache do que é seu", **Q-11 da S7 / Q-8 da S8** (barra do feirante continua com 4 itens) |
| Estado | **Construída em 2026-12-11, aguardando a sua validação final. Nada commitado.** Plano aprovado (Q-1 a Q-13), sem V6. Resultados na seção 15 e diferenças na seção 18 |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem, a confirmar no review · **Q-n** = decisão de produto, de escopo ou de entrega que precisa de você antes do código, com a minha recomendação · **[a confirmar no passo n]** = ponto que li no código mas que só uma execução prova |

> **Nome do arquivo.** O roadmap não fixa o nome do plano da S9. Usei `s9-pendencias-e-operacao.md`, no padrão `s<N>-<jornada>.md`.

> **Estado do repositório.** A S4 a S8 estão na `main` (merge `c9073c6`). A S9 é a **última fatia do MVP**: ao terminar, o que falta para o piloto não é código, é o **gate de piloto** (seção 1.4).

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante abre o app depois de **instalá-lo** na tela inicial (o convite aparece uma vez, discreto, e some quando ele recusa ou instala). Durante a feira o 4G cai e volta. Ele marca produtos como indisponíveis, responde reservas, avisa um pagamento e abre comunicados; **nada se perde e nada aparece como "salvo" sem o servidor confirmar**. Se alguma ação **falhou**, uma faixa no topo diz "1 ação falhou. Ver pendências"; na tela **Pendências** ele vê a fila inteira, cada item com seu estado em texto e ícone, e **tenta de novo ou descarta** o que falhou. A tela diz com franqueza que **o envio só acontece com o app aberto**. A **Carteirinha também abre sem rede**, com "Atualizado em dd/mm hh:mm", e qualquer tela nunca visitada mostra "Sem conexão. Tente novamente" em vez de erro técnico. Quando sai uma versão nova, o app avisa e atualiza **por vontade do feirante**.

Do lado de quem opera: o sistema **sobe em um host com HTTPS**, tem **backup diário** e um **procedimento de restauração testado** que, **ao restaurar, nunca devolve dado de cliente que já passou dos 30 dias**. Há um manual curto para a Diretoria e outro de operação.

### 1.2 Histórias e requisitos

| Item | Na S9 |
|---|---|
| US-37 Cache de leitura | **Fecha**: fatia que faltava é a **Carteirinha** (hoje sem cache, ver 6.2), mais a regra geral "Sem conexão. Tente novamente" verificada tela a tela |
| US-38 Fila e retentativa | **Fecha**: **tela de pendências** (Arquitetura 5.3, regra 7), verificação de **≥ 99%** sob rede intermitente simulada |
| US-39 Instalar como app | **Completa**: convite de instalação, aviso de versão nova |
| E01-REQ-21 (ticket da S1, verificação 14, **pendente desde a S1**) | **Fecha**: instalável e **nenhum dado pessoal no cache do service worker**. Atenção à redação do ticket, ver Q-6 |
| RNF-RES-05 | Medido (seção 6.4) |
| RNF-PWA-01 a 04 | Medidos (seções 6.6, 10, 12) |
| RNF-USA-01 a 05, RNF-CON-01 a 03 | Auditados no navegador real com `axe` (seção 10.2) |
| RNF-SEG-01 | HTTPS (seção 8) |
| RNF-SEG-06 | A anonimização continua verdadeira **depois de restaurar um backup** (seção 9) |
| RNF-SEG-09 | Backup diário e **teste de restauração** (seção 9) |
| RNF-CAP-01 | Verificação leve de capacidade, **se aprovada** (Q-12) |

### 1.3 Pronto quando (plano do PO, com o recorte detalhado na seção 12)
1. Com rede intermitente simulada, **≥ 99%** das ações em fila concluem após reconectar, **sem duplicar efeito**.
2. Cada ação mostra "pendente de envio", "enviado" ou "falhou" em texto e ícone; **4xx falha na hora** com o motivo em português simples.
3. O app **instala** e abre em tela cheia; conteúdo nunca visitado e sem rede mostra "Sem conexão. Tente novamente".
4. Metas de **desempenho e contraste** medidas e dentro do combinado.
5. Um **backup é restaurado em ambiente limpo** e o sistema sobe com os dados.

### 1.4 Fora da S9 (não construir agora)

**Gate de piloto (não é código, não é a S9)** (`po-execution-plan.md` 3.3 e F-10, F-11, F-15):
- Teste de usabilidade com feirantes reais (RNF-USA-06, **≥ 80%** concluem "marcar produto como indisponível").
- Carga inicial dos 100 a 200 associados (PO Q-1: um a um ou importação). **Não existe importação em nenhum documento**; a S9 **não** a cria.
- Insumos de fora do código: hospedagem e domínio, chave Pix e WhatsApp reais da associação, valor da mensalidade e dia de vencimento.
- A **implantação no host real** só acontece quando a hospedagem existir (Q-1). A S9 entrega e **verifica os artefatos** em ambiente limpo.

**Fase 2+ (nada disto entra)** (`roadmap-fases.md`, PRD seção 5, PM-11):
- **Background Sync / envio com o app fechado**, modo offline completo, aplicativo nativo, notificações de qualquer tipo (inclusive "a fila terminou").
- Upload de qualquer arquivo, relatórios financeiros, multiassociação, recuperação de PIN por SMS.
- Pilha de observabilidade (Prometheus, Grafana, tracing), Kubernetes, autoescala, alta disponibilidade, mais de uma instância (AR-9).
- QR Code da banca, mapa, selo de fila **por cartão** nos comunicados (S8 Q-10), promoção de aba para comunicados (S8 Q-8), qualquer evolução de reserva, cobrança, comunicados ou vitrine.
- Importação de associados, painel de leitura de comunicados, segmentação.

### 1.5 O que a S9 muda no que já existe

| Assunto | Como está (S8, lido no código) | Como fica (S9) |
|---|---|---|
| `db/migration` | `V1` a `V5` | **Sem migration** (recomendação, Q-3). Se aprovada a alternativa, `V6__execucao_rotina.sql` |
| Backend (módulos, API) | Sem actuator, `GET /public/saude` devolve 204 | **Sem módulo, endpoint ou regra de negócio nova.** Entram só testes de restauração e de invariantes das rotinas |
| `FilaDeEnvio` | 4 tipos, esperas de 5 s a 10 min, timeout de 10 s no interceptor. Selo por item, **sem tela de pendências** | Mesma lógica. Ganha leitura da lista inteira para a tela, descrição legível por tipo e o que o harness de 99% exigir |
| `FaixaConexao` | "Sem conexão" e "Enviando N ações" | Ganha "N ação(ões) falhou. Ver pendências" e o link nas duas situações (Q-4) |
| `Carteirinha` | **Sem cache offline** (só `Tentar de novo`) | Cache na chave nova `carteirinha`, com carimbo, apagado em `limparTudo` |
| Service worker | `registerWhenStable:30000`, grupo `vitrine-publica`; **nenhum aviso de versão nova** (a Arquitetura 5.1 o prevê, o código não tem) | Aviso "Há uma versão nova" com botão **Atualizar**; convite de instalação |
| `deploy/` | Compose com `db`, `backend`, `web` (nginx, **HTTP**, porta publicada), sem `restart`, sem healthcheck, sem scripts | Compose de produção com TLS, `restart`, healthchecks, logs com rotação, scripts de implantar, backup, restaurar e verificar |
| CI (`ci.yml`) | `mvn -B verify` **sem** `-Duser.timezone=UTC`; E2E com `retries: 1`; LCP informativo | `-Duser.timezone=UTC` explícito; `failOnFlakyTests`; job de operação (backup e restauração); eixo de acessibilidade no E2E |
| `check-bundle.mjs` | Só falha acima de 300 KB | Também falha acima da **linha de base + variação** (Q-11) |
| E2E | 20 arquivos, 2 projetos, `serviceWorkers: 'block'`, **sem axe** | Arquivos novos (seção 12), um deles com service worker ligado, e `axe` real |

---

## 2. Ordem interna de trabalho

Os passos 3 a 7 e 11 são **frontend/E2E**; os passos 8 a 10 são **operação** e não dependem deles (só o passo 9 depende da Q-1). Passos 1 e 2 vêm primeiro porque tudo depois precisa de uma suíte E2E confiável.

| # | Passo | Verificação |
|---|---|---|
| 1 | **Base e linha de base.** Confirmar `c9073c6` na história. Medir e anotar: testes (backend `mvn -B verify -Duser.timezone=UTC` no JDK 25, frontend, E2E), JS inicial (`npm run check:bundle`; esperado **84,0 KB** gzip pelo registro da S8, **medir de novo**) e tamanho de cada chunk sob demanda. Rodar o E2E **3 vezes seguidas** e listar tudo que oscilou. Montar a **matriz offline** da seção 6.2 lendo o código. Confirmar o que a seção 1.5 afirma | Números anotados na seção 15 deste plano; lista de oscilações com nome do teste; matriz preenchida com "tem cache / não tem" por tela |
| 2 | **Estabilizar o E2E** (seção 11): diagnosticar e corrigir o flake da busca da vitrine, sufixo de largura fixa nos nomes, marcar em série os specs de estado global, `failOnFlakyTests` | `npx playwright test vitrine --repeat-each=30` **sem nenhuma falha**; suíte inteira 3 vezes seguidas **sem teste "flaky"** |
| 3 | **Carteirinha offline e regra "Sem conexão. Tente novamente"** (US-37): chave `carteirinha` no armazenamento, carimbo, e um spec dirigido pela matriz que prova a mensagem em **cada** tela de leitura nunca visitada | `carteirinha-offline` e `offline-matriz` verdes; `sair-limpa` (E2E) prova que a Carteirinha guardada some no logout |
| 4 | **Tela de pendências** (T-F11) e a extensão da faixa (US-38, Arquitetura 5.3 regra 7) | Specs da tela, da faixa e de cada descrição; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` verdes |
| 5 | **Harness de rede intermitente, no frontend** (vitest, relógio falso, aleatório com semente): mede a taxa de conclusão e os efeitos duplicados. **Se ficar abaixo de 99%, a correção da fila entra neste passo**, antes do E2E | `fila-resiliencia.spec.ts` verde com **≥ 99% e 0 duplicados** em todas as sementes; resultado impresso |
| 6 | **Rede intermitente no navegador real** (E2E contra a stack): `setOffline`, falhas injetadas, resposta perdida, relógio do Playwright para vencer a escada de esperas | `resiliencia-intermitente.spec.ts` verde; relatório JSON anexado com taxa e duplicados |
| 7 | **PWA**: convite de instalação (captura antecipada do evento), aviso de versão nova, auditoria de instalabilidade e do cache do service worker (E01-REQ-21) | Specs do convite e do aviso; `pwa-instalavel.spec.ts` (E2E com service worker ligado e CDP) verde |
| 8 | **Backend: restauração e invariantes** sem código de produção novo: `RestauracaoDeBackupIT` e `InvariantesDeRotinasIT` (seção 9). **Só aqui** se decide a V6 (Q-3) | Os dois ITs verdes; `ArquiteturaTest` intacto |
| 9 | **Deploy**: compose de produção, TLS, `restart`, healthchecks, logs, `.env` de produção, `implantar.sh`, `verificar.sh` (seção 8) | `verificar.sh` verde contra a stack local de CI; checagem de IP real passa (R-2); **checklist no host real** quando a Q-1 for respondida |
| 10 | **Backup e restauração**: `backup.sh`, `restaurar.sh`, `verificar-lgpd.sql`, job de CI que faz o ciclo inteiro em ambiente limpo (seção 9) | Job `operacao` verde: dados iguais antes e depois, login da Diretoria funciona, nenhum dado de cliente com mais de 30 dias |
| 11 | **Auditoria `axe` no navegador real** em todas as rotas dos três perfis, em 360 px e 1280 px (seção 10.2), e correção do que for **sério ou crítico** | `acessibilidade-axe.spec.ts` verde, lista de exceções (se houver) vazia ou justificada linha a linha |
| 12 | **Orçamento e medidas**: bundle contra a linha de base, chunks novos, LCP, e (se Q-12) verificação leve de capacidade. Gate no `check-bundle` | `npm run build` falha se o JS inicial passar do limite da Q-11; números anotados |
| 13 | **Documentação**: manual de operação, manual da Diretoria, notas na Arquitetura (3.3, 4.6, 5.1, 5.3), README, `e2e/README.md`, roadmap, fechar a verificação 14 do ticket da S1, fechar este plano | Revisão por leitura; todo número e comando citado confere com o repositório |
| 14 | **Suítes completas**: backend (`-Duser.timezone=UTC`, JDK 25), frontend, `npm run build` com limite, E2E **3 vezes** sem oscilação, job de operação | Tudo verde, JS inicial dentro do orçamento, 0 testes "flaky" |

---

## 3. Banco de dados

### 3.1 Conclusão: **nenhuma migration** [Premissa P-1, ver Q-3]
O ponto que a S5 deixou para a S9 foi: *"um backup antigo restaurado traz de volta nomes e telefones já apagados"* (S5, R-2). A conferência mostra que **isso não pede tabela nova**:

- A anonimização decide pelo **instante de criação** da reserva e pelo **relógio atual** (`criado_em < agora − 30 dias`, S5 seção 4.2), em **qualquer estado**, a cada execução. O corte **não depende de memória** de cortes anteriores: ele só cresce com o tempo. Reexecutar depois de um restore cobre automaticamente tudo o que o backup trouxe de volta.
- A rotina roda **uma vez ao iniciar** (`RotinasDeReserva`, evento `ApplicationReadyEvent`) e é idempotente em lotes de 500.
- O que faltava não era registro, era **procedimento**: restaurar com o **tráfego público fechado**, esperar a anonimização terminar (a própria consulta de verificação é a condição de espera) e só então abrir.

Uma "trilha de cortes" (tabela com cada corte aplicado) daria evidência de auditoria, mas **não é necessária para a correção**. O que ela acrescentaria de fato é um **batimento** (a última execução de cada rotina), útil para detectar rotina que parou. Esse mesmo alerta sai das **invariantes** abaixo, sem migration.

### 3.2 Invariantes verificáveis nas colunas e índices que já existem (V3, V4)

| Invariante (deve valer sempre, com margem) | Consulta (sem escrever) | Índice existente |
|---|---|---|
| Nenhuma reserva com mais de **31 dias** continua com dado de cliente | `anonimizado_em IS NULL AND criado_em < agora − 31 dias` → **0 linhas** | `ix_reserva_anonimizacao` |
| Nenhuma reserva `PENDENTE` ou `CONFIRMADA` com fechamento vencido há mais de **1 hora** | `estado IN ('PENDENTE','CONFIRMADA') AND fechamento_em < agora − 1 hora` → **0 linhas** | `ix_reserva_expiracao` |
| `ck_reserva_anonimizacao` nunca violada | o banco já recusa | `CHECK` da V3 |

A margem (31 dias, 1 hora) existe porque a anonimização roda diariamente às 03:30 e a expiração a cada 5 minutos: a consulta só dispara quando uma rotina **realmente parou**, não por atraso normal. As consultas ficam em `deploy/` (`verificar-lgpd.sql`, seção 9) e são **provadas por teste** (critério 21).

### 3.3 Alternativa (só se a Q-3 for "sim"): `V6__execucao_rotina.sql` [Premissa P-2]
Se você quiser **prova de execução** (para uma eventual cobrança da ANPD ou de um associado) e batimento por rotina:

| Coluna | Tipo e regra |
|---|---|
| `id` | `bigint GENERATED ALWAYS AS IDENTITY`, chave primária |
| `rotina` | `varchar(30) NOT NULL`, `CHECK IN ('EXPIRACAO','ANONIMIZACAO','INADIMPLENCIA')` |
| `executada_em` | `timestamptz NOT NULL` (do `Clock` injetável) |
| `corte` | `timestamptz` (o instante usado como limite, ex.: `agora − 30 dias`), nulo na expiração |
| `afetadas` | `integer NOT NULL CHECK (afetadas >= 0)` |
| `origem` | `varchar(10) NOT NULL CHECK IN ('AGENDADA','PARTIDA')` |

Índice `(rotina, executada_em DESC)`. **Sem dado pessoal.** Custo: uma escrita por execução (a expiração roda a cada 5 minutos, então a de expiração gravaria só quando `afetadas > 0` ou uma vez por hora), mexer em três serviços e três testes. **Minha recomendação é não fazer** (seção 13.2, Q-3).

---

## 4. Módulos do backend [Premissa P-3]

**Nenhum módulo novo, nenhuma dependência nova entre módulos, nenhum endpoint novo.** O `ArquiteturaTest` não ganha regra. O que entra no backend são **testes** (seção 12, critérios 20 e 21) e, se a Q-3 for "sim", as escritas da V6 dentro dos módulos que já têm as rotinas (`reserva`, `cobranca`).

Dois pontos de código de produção que o plano **pede para conferir** (não para mudar de antemão):
1. **`/public/saude` e a `LimitePorIpFilter`**: a checagem de conexão já fica fora do limite. Conferir que o healthcheck do Compose não consome o limite de ninguém.
2. **Cadeia de IP real** quando houver um proxy TLS na frente do nginx (R-2): `FEIRA_PROXIES_CONFIAVEIS` hoje aceita **só** o IP fixo do nginx (`172.28.0.10`) e o nginx grava `X-Forwarded-For` com `$remote_addr`. Com mais um proxy na frente, `$remote_addr` passa a ser o do proxy e **todos os clientes dividiriam o mesmo limite por IP**. A correção é de configuração (nginx `real_ip`), não de código Java, e tem teste (critério 25).

---

## 5. Contratos de API (prefixo `/api/v1`)

**Nenhum endpoint novo e nenhuma mudança de formato.** A S9 só **consome** o que existe.

| Uso novo | Endpoint existente | Observação |
|---|---|---|
| Healthcheck do Compose e do monitor externo | `GET /public/saude` (204, sem corpo, fora do limite por IP) | Sem actuator (não há no `pom.xml`) e a S9 **não adiciona**: anti-bloat |
| Medições da seção 6.4 (efeito final no servidor) | `GET /public/produtos`, `GET /feirante/reservas`, `GET /feirante/lancamentos`, `GET /feirante/comunicados` | Leitura apenas |
| Se Q-2 (b) for aprovada, contadores da Diretoria | listas de `/admin/lancamentos` (filtro `pagamentoInformado`) e de associados | **[a confirmar no passo 1]** se as listas já trazem o total sem pedir todas as páginas. Se não trouxerem, a opção (b) deixa de ser "sem backend" e eu a **retiro** em vez de criar endpoint |

---

## 6. Comportamento

### 6.1 Pendências (US-38, Arquitetura 5.3 regra 7)

**O que é uma "pendência":** toda ação do feirante que está na fila do aparelho (`FilaDeEnvio.acoes()`) e ainda **não** foi confirmada pelo servidor. Existem quatro tipos hoje: `disponibilidade`, `reserva` (confirmar, recusar, concluir), `pagamento` (informar) e `leitura` (comunicado lido). O "Enviado" aparece por 5 s no item de origem e **sai da fila**; a tela de pendências lista só o que **falta** ou **falhou**.

| Regra | Comportamento |
|---|---|
| Ordem | **FIFO**, a mais antiga primeiro (é a ordem de envio) |
| Estados | **Pendente de envio** (relógio) e **Falhou** (alerta), em texto e ícone, como o `selo-fila` já faz. O **motivo** da falha (português simples, vindo do 4xx) aparece no item |
| Pendente | Mostra "Nova tentativa em N min" calculado de `proximaTentativa`, e **"Tentar agora"** só quando há conexão (reaproveita o `processar(true)`) |
| Falhou | Botões **"Tentar de novo"** e **"Descartar"** (≥ 48 px, texto ≥ 18 px) |
| Descartar | Pede confirmação com a **consequência** em frase curta, por tipo (tabela 6.1.1). Cancelar não faz nada |
| Texto fixo no topo | **"O envio só acontece com o app aberto. Se você fechar o app, as ações esperam aqui até você abrir de novo."** (Arquitetura 5.3 regra 6: sem Background Sync) |
| Vazia | "Nenhuma pendência. Tudo foi enviado." |
| 401 (sessão acabou) | A fila está **pausada sem perder nada** (regra existente). A tela diz "Entre de novo para enviar as ações." com o link de entrada |
| Outro feirante no aparelho | Só aparecem as ações do **dono** atual (já filtrado em `iniciar`); trocar de feirante apaga tudo (`limparTudo`, regra existente) |

**6.1.1 Descrição legível e consequência do descarte** (a ação guarda só ids; o texto usa o cache do aparelho e, sem ele, uma frase genérica):

| Tipo | Descrição | Ao descartar, o servidor continua assim | Frase no diálogo |
|---|---|---|---|
| `disponibilidade` | "Marcar «Tomate» como indisponível" (nome do cache de produtos; sem cache: "Mudar a disponibilidade de um produto") | Produto como estava | "O produto continua como está no servidor." |
| `reserva` | "Confirmar a reserva R-… " (código da reserva do cache; sem: "Responder uma reserva") | Reserva como estava; **o cliente não foi avisado** | "A reserva continua como estava e o cliente não é avisado por aqui." |
| `pagamento` | "Avisar o pagamento da mensalidade de 11/2026" | Lançamento sem aviso | "A Diretoria não fica sabendo por aqui. Se já pagou, avise pelo WhatsApp." |
| `leitura` | "Marcar o comunicado «…» como lido" | Comunicado não lido | "O comunicado continua como não lido." |

Texto de reserva **nunca** inclui nome nem telefone do cliente (LGPD, S4 seção 8).

### 6.2 Cache de leitura e "Sem conexão. Tente novamente" (US-37, RNF-PWA-02)

**Matriz por tela** (preenchida no passo 1 lendo o código; as linhas "hoje" são o que li):

| Tela | Mecanismo | Hoje | S9 |
|---|---|---|---|
| Vitrine, banca pública, avisos | Service worker, grupo `vitrine-publica` (rede primeiro, 3 s, até 1 dia) | Tem (S3, S8) | **Verificar com service worker ligado**, incluindo os avisos |
| **Carteirinha** | IndexedDB | **Não tem.** `carregar()` só mostra "Sem conexão. Tente novamente." sem dado | **Passa a ter**: chave `carteirinha`, carimbo "Atualizado em", apagada no logout e na troca de feirante |
| Minha banca, Produtos | IndexedDB | Tem (S3) | Verificar |
| Reservas (lista e detalhe) | IndexedDB, poda de 30 dias | Tem (S4, S5) | Verificar |
| Mensalidades | IndexedDB | Tem (S7) | Verificar |
| Comunicados | IndexedDB | Tem (S8) | Verificar |
| Reservar (cliente anônimo) | **Sem cache, de propósito** (5.4) | "Sem conexão. Toque para tentar de novo", formulário preservado | Verificar |
| Entrar, Trocar PIN | Online | Mensagem de falta de rede | Verificar |
| Telas da Diretoria | **Só online** (Arquitetura 5.3) | A confirmar | Verificar a mesma mensagem padrão |

**Regra geral (RNF-RES-06, RNF-USA-05):** conteúdo **nunca carregado** e sem conexão mostra **"Sem conexão. Tente novamente."** com botão "Tentar de novo", sem código nem stack. O spec do passo 3 é **dirigido pela matriz**: para cada linha, abre a tela sem cache e sem rede e confere a mensagem. Uma tela nova no futuro que não entrar na matriz **quebra o spec** (ele compara a lista de rotas do `app.routes.ts` com a matriz).

**Atualização com conexão (RNF-PWA-03):** o grupo `vitrine-publica` já é "rede primeiro" e as respostas públicas trazem `max-age=60`; o dado nunca fica mais velho que ~60 s com conexão (limite do PRD: 5 min). O E2E prova com uma mudança no servidor (critério 18).

### 6.3 Instalação, versão nova e service worker (US-39, E01-REQ-21)

**O que já está certo (conferido):** `manifest.webmanifest` com `display: standalone`, `start_url` e `scope`, ícones 192 e 512 e **maskable 512**; `provideServiceWorker` ligado fora do modo de desenvolvimento; `ngsw-config.json` sem nenhum grupo de dados para `/api/v1/auth`, `/admin` ou `/feirante`; `/api/**` fora das navegações; cabeçalhos do nginx com `no-cache` em `index.html`, `manifest` e `ngsw*.js`.

**O que falta:**

| Peça | Comportamento |
|---|---|
| **Convite de instalação** | O navegador dispara `beforeinstallprompt` **cedo, antes** das telas carregarem. Por isso um serviço mínimo em `core` registra o ouvinte **na inicialização** (alguns bytes no JS inicial, contados na seção 10.1) e guarda o evento. O convite aparece como **faixa dispensável**: "Instale o app para abrir mais rápido. **Instalar** · Agora não". Some ao instalar (`appinstalled`) ou ao dispensar; a escolha fica em `localStorage` (**dado do aparelho, sem dado pessoal**; ver P-9). **Não aparece na Carteirinha** (cabe em 360 × 640 sem rolagem, requisito da S8; mesmo padrão `semFaixa` já usado) |
| **iPhone / Safari** | Não existe `beforeinstallprompt`. **Sem interface específica** nesta fatia; o manual diz "Compartilhar → Adicionar à Tela de Início" (Q-5) |
| **Aviso de versão nova** | Já previsto na Arquitetura 5.1 ("Nova versão avisa o usuário e atualiza ao recarregar"), mas **não existe no código**. Usa o `SwUpdate` (`VERSION_READY` e `unrecoverable`): faixa "Há uma versão nova do app. **Atualizar**". Recarrega **só quando o feirante toca** (nunca no meio de um formulário). A fila é persistente (IndexedDB), então recarregar não perde ação pendente |
| **Sem dado pessoal no cache (E01-REQ-21)** | Teste de navegador real: depois de entrar como feirante e visitar todas as telas, o Cache Storage **não contém** nenhuma URL `/api/v1/auth`, `/api/v1/admin` ou `/api/v1/feirante`. Só `/api/v1/public/...` (Q-6) |
| **Instalabilidade** | Medida pelo próprio Chrome via CDP (`Page.getInstallabilityErrors` e `Page.getAppManifest`), **sem Lighthouse e sem dependência nova**, em página em `localhost` (exceção de HTTPS do Chrome) com service worker ligado |

### 6.4 Medição sob rede intermitente (RNF-RES-02, 05, 06; Arquitetura 5.3)

**Definição objetiva** [Premissa P-6, Q-9]:
- **Ação elegível:** toda ação enfileirada cuja falha seja **retentável** (rede, tempo esgotado, 5xx, **resposta perdida depois de o servidor aplicar**). Ação que o servidor **rejeita com 4xx legítimo** (ex.: reserva expirada) **não conta** no denominador: ela deve falhar **na hora**, com o motivo.
- **Concluída:** chegou ao estado "enviado" **sem intervenção humana** (sem "Tentar de novo"), depois de a conexão voltar, dentro da escada de esperas (5 s, 30 s, 2 min, 5 min, 10 min).
- **Taxa** = concluídas ÷ elegíveis. **Meta ≥ 99%.**
- **Efeito duplicado** = qualquer divergência entre o estado final do servidor e o esperado para **uma** aplicação de cada ação. **Meta: 0.** (É o que a idempotência de 5.4 promete.)

**Camada 1 — harness no frontend (passo 5), determinístico e rápido.**
- vitest com relógio falso (a escada de 17,5 min corre em milissegundos) e um **servidor simulado** em memória que implementa a **semântica real** de cada tipo: `PUT` com valor absoluto (disponibilidade), máquina de estados com `200` idempotente e `409` (reserva), informe com data do primeiro aviso (pagamento), leitura idempotente por chave (comunicado).
- Gerador pseudoaleatório **com semente** (função de 10 linhas no próprio teste, sem biblioteca). Cenário: blocos alternados de "sem conexão" (10 s a 3 min) e "com conexão" (20 s a 2 min); com conexão, 10% das requisições falham (rede, 503, tempo esgotado) e **5% têm a resposta perdida depois de o servidor aplicar a ação**; 3% das ações são 4xx legítimas.
- Massa: **500 ações por semente, 20 sementes**, misturando os quatro tipos e várias ações no mesmo recurso (ex.: "indisponível" e depois "disponível" no mesmo produto, para provar a ordem FIFO). **A semente de cada execução é impressa** para reproduzir qualquer falha.
- Verifica a taxa, os duplicados, a **ordem final** (o último valor de cada produto é o último pedido) e que **4xx não é retentado**.

**Camada 2 — navegador real, contra a stack (passo 6).**
- `page.context().setOffline(...)`, `page.route` para injetar 503, aborto e **"resposta perdida"** (deixar a requisição chegar ao servidor e abortar a resposta), e **`page.clock`** do Playwright para atravessar as esperas sem esperar 17 minutos.
- Massa pequena e real: ~40 ações (disponibilidade de 10 produtos, 5 reservas confirmadas ou recusadas, 3 informes de pagamento, 5 comunicados lidos), semente fixa e impressa.
- Ao final: **estado do servidor lido pela API** comparado ao esperado e relatório JSON (taxa, duplicados, semente) anexado ao resultado do teste.
- Roda **só no projeto `celular`**, em série. [a confirmar no passo 6] se o `page.clock` controla os temporizadores da fila; se não controlar, a camada 1 continua sendo a prova da escada e a camada 2 prova só a **reconexão** (evento `online` e `visibilitychange` forçam o envio, já implementado).

**Se a camada 1 reprovar:** o passo 5 inclui consertar a fila. Pontos que o plano já suspeita e que o harness confirma ou descarta: (a) se uma rodada forçada pela reconexão **consome** uma tentativa da escada; (b) se uma resposta perdida seguida de `409` (porque a primeira aplicação já valeu) é tratada como sucesso ou como "Falhou" sem sentido (a máquina de estados devolve `200` ao repetir a mesma ação, então não deveria); (c) se o `timeout` de 10 s do interceptor derruba uma requisição que o servidor ainda vai aplicar (cai no caso da resposta perdida, coberto por idempotência).

**Fora da automação (gate de piloto):** repetir no celular real com o Chrome em "Slow 4G" intermitente e anotar. Vai no manual como roteiro de 10 minutos.

### 6.5 Rotinas e alerta [Premissa P-7, Q-8]
A S5 (P-8, R-3) deixou "alerta e monitoramento" para a S9. **Escopo mínimo:**
1. **Saúde:** `GET /public/saude` por um monitor externo (frequência de 5 minutos). Se cair, avisa.
2. **Invariantes:** `verificar-lgpd.sql` (3.2) rodado **diariamente** pelo agendador do host, depois das 04:30, com **saída diferente de zero** se alguma consulta devolver linha. Quem recebe o aviso e por qual canal é a Q-8.
3. **Log:** as rotinas já registram só contagens (S5 4.3). A S9 confere em produção que o log **não traz telefone** (RNF-SEG, Arquitetura 4.6), com rotação (`max-size`, `max-file`).

Nada de painel, métricas nem pilha de observabilidade.

---

## 7. Interface

Tokens e componentes da S1 valem: toque ≥ 48 px, texto ≥ 16 px (ação ≥ 18 px), contraste ≥ 7:1, estado em texto **e** ícone, ação principal na metade inferior, **nenhum componente de biblioteca**. Telas numeradas na sequência (a última foi a T-F10 e a T-A10).

| Rota | Tela | Perfil |
|---|---|---|
| `/pendencias` | **T-F11 Pendências** (rota sob demanda dentro do layout do feirante) | Feirante |
| (componente existente) | **Faixa de conexão** estendida | Feirante |
| (componente novo, no layout) | **Faixa de instalação** | Feirante |
| (componente novo, na raiz) | **Aviso de versão nova** | Todos |
| `/carteirinha` (existente) | Carteirinha com cache e "Atualizado em" | Feirante |
| `/diretoria/pendencias` | **T-A11 Pendências da Diretoria**, **só se Q-2 (b)** | Diretoria |

### 7.1 T-F11 Pendências
Lista de cartões (um por ação, FIFO), com: **descrição** (6.1.1), **selo** (`selo-fila`: "Pendente de envio" ou "Falhou"), **motivo** (só na falha), "Nova tentativa em N min" (só pendente), e os botões do estado. Texto fixo no topo (6.1). Rodapé: "Ações da Diretoria não passam por aqui; ela trabalha com conexão." (esclarece o limite, Arquitetura 5.3). Cabe em **360 px sem rolagem horizontal**; texto longo quebra linha.

### 7.2 Faixa de conexão estendida (Q-4)
Região `status` (já é). Três situações, **uma só faixa**, nenhuma faixa nova na pilha:
- Sem conexão: "Sem conexão. Você vê dados salvos." e, se houver ação pendente, **"N aguardando · Ver pendências"**.
- Voltou e enviando: "Conexão restabelecida. Enviando N ações." (como hoje).
- Com conexão e **alguma falha**: **"1 ação falhou. Ver pendências"** / **"N ações falharam. Ver pendências"**, em cor de alerta com ícone. Persiste **até a falha ser resolvida** (tentar de novo ou descartar).

A S8 já deixou o layout com **3 faixas** possíveis (conexão, cobrança, comunicados). Estender a existente evita a quarta; a pilha cheia a 360 px é medida no E2E (critério 8).

### 7.3 Faixa de instalação e aviso de versão
**Instalação:** uma linha, "Instale o app para abrir mais rápido", botões **Instalar** e **Agora não** (≥ 48 px), região `status`, só em telas que não sejam a Carteirinha. **Versão nova:** "Há uma versão nova do app." com **Atualizar**; fica no alto, sobre a faixa de conexão, em qualquer perfil, e **não rouba o foco**.

### 7.4 T-A11 Pendências da Diretoria (**só se Q-2 (b)**)
Dois cartões de contagem com link direto para a lista já filtrada que existe desde a S6/S7: **"Pagamentos informados esperando baixa"** e **"Associados inadimplentes"**. Sem backend novo (5). Sem fila (a Diretoria só trabalha online).

---

## 8. Deploy (RNF-SEG-01, ADR-13, AR-9)

### 8.1 Estado de partida (lido)
O `deploy/docker-compose.yml` sobe `db` (PostgreSQL 17, sem porta publicada, com healthcheck), `backend` (perfil `prod`, `FEIRA_PROXIES_CONFIAVEIS=172.28.0.10`) e `web` (nginx com os cabeçalhos de segurança e proxy de `/api/`), em **HTTP**. Faltam: **TLS**, `restart`, healthcheck do `backend` e do `web`, rotação de logs, scripts e procedimento. A imagem do backend usa `eclipse-temurin:25-jre`, **que pode não ter `curl` nem `wget`** [a confirmar no passo 9]; se não tiver, o healthcheck usa o próprio `web` (`wget` do Alpine) passando por `/api/v1/public/saude`, em vez de instalar pacote.

### 8.2 Entregáveis de `deploy/` (arquivos nascem no passo 9)

| Arquivo | Para quê |
|---|---|
| `docker-compose.yml` (ajustes) | `restart: unless-stopped`; healthchecks; `logging` com `json-file`, `max-size: 10m`, `max-file: 5`; imagens com versão fixada (sem `latest`); nenhum porto além do proxy |
| `docker-compose.prod.yml` (novo, sobreposição) | O que só existe em produção: o proxy TLS e a publicação das portas 80 e 443. O desenvolvimento e o E2E continuam usando o arquivo base |
| `.env.example` (seção de produção) | Variáveis de produção comentadas: `FEIRA_HSTS=true`, domínio, `FEIRA_PROXIES_CONFIAVEIS`, destino e retenção do backup. **Valores reais nunca entram no repositório** |
| `scripts/implantar.sh` | Backup antes de atualizar → `compose build/pull` → `up -d` → espera de saúde → `verificar.sh`. Aborta e **não derruba** o que está no ar se o build falhar |
| `scripts/verificar.sh` | Fumaça pós-implantação (8.4) |
| `scripts/backup.sh`, `scripts/restaurar.sh`, `scripts/verificar-lgpd.sql` | Seção 9 |
| `testes/` | Scripts de teste que a CI roda (seção 12, critérios 22 a 25) |

Scripts em **shell POSIX** para um host Linux (a CI roda em `ubuntu-latest`). A máquina de desenvolvimento é Windows; os scripts são para o **servidor** e são testados na CI [Premissa P-8].

### 8.3 TLS e IP real (Q-1, R-2)
- **Opção recomendada (a):** um proxy com certificado automático (**Caddy**, uma imagem e ~15 linhas) na frente do `web`, em host com IP público e domínio apontado. **(b)** nginx com `certbot`: mais peças móveis. **(c)** o provedor termina o TLS (borda do provedor) e fala HTTP com o host: nenhum proxy extra, mas depende de qual hospedagem for escolhida.
- **Qualquer proxy na frente do nginx quebra o limite por IP**, a menos que o nginx aceite o IP real vindo dele (`set_real_ip_from` + `real_ip_header X-Forwarded-For`) e o backend continue confiando **só** no nginx. Isso tem **teste de fumaça com cabeçalho forjado** (critério 25): quem manda `X-Forwarded-For` de fora **não** consegue escapar do limite nem fazer outro cliente herdar o seu.
- HSTS ligado (`FEIRA_HSTS=true`) **só depois** de o HTTPS estar funcionando no domínio.

### 8.4 Fumaça pós-implantação (`verificar.sh`)
1. `https://<domínio>/` responde 200 e `http://` redireciona para `https://`.
2. Cabeçalho `Strict-Transport-Security` presente; CSP e demais cabeçalhos do 4.5.
3. `GET /api/v1/public/saude` responde 204.
4. `GET /api/v1/feirante/carteirinha` sem token responde 401 (a API existe e protege).
5. `index.html`, `manifest.webmanifest` e `ngsw.json` com `Cache-Control: no-cache`; `*.js` com `immutable`.
6. **Porta do PostgreSQL não está publicada** no host.
7. Teste do IP real (8.3).
8. Relógio do host e do banco diferem em **menos de 5 minutos** (JWT e rotinas dependem disso).
9. Amostra do log do backend **sem telefone nem PIN**.

### 8.5 Atualização, reversão e primeira implantação
- **Primeira vez:** `.env` com `chmod 600`, segredos longos e aleatórios (`FEIRA_JWT_SEGREDO` ≥ 32 bytes, `FEIRA_PEPPER_PIN` diferente), conta inicial da Diretoria pelas variáveis (AR-2). [a confirmar no passo 9] o comportamento do `DiretoriaInicializador` com a conta já criada, para o manual dizer se a senha inicial pode sair do `.env`.
- **Atualizar:** `implantar.sh` faz **backup antes**. O Flyway só **avança** (não há `undo`).
- **Reverter:** se a migration já rodou, voltar a imagem **não basta**: o procedimento é **restaurar o backup feito antes da atualização** (seção 9) com a imagem anterior. O manual diz isso em uma linha, porque é o erro mais caro de operação.
- **Segredos:** `FEIRA_PEPPER_PIN` perdido invalida **todos os PINs** (AR-3). Guardar uma cópia do `.env` **separada** dos backups do banco.

### 8.6 Capacidade e desempenho [Q-12]
Dimensionamento do host **não** é decidido por este plano. Se a Q-12 for aprovada, um script em Node **sem dependência** dispara 100 leituras simultâneas de `GET /public/feira`, `/public/bancas` e `/public/produtos` contra a stack e **imprime o p95** (meta RNF-CAP-01: ≤ 1 s). Resultado **informativo**, anotado na seção 15. O LCP (≤ 3 s, Slow 4G) já tem teste (`desempenho/lcp-vitrine.spec.ts`, informativo na CI); a S9 anota o valor medido e decide na Q-12 se passa a bloquear.

---

## 9. Backup e restauração compatíveis com a LGPD (RNF-SEG-06, 09; AR-7)

### 9.1 O problema, em uma frase
Um backup do dia **D** contém nome e telefone de reservas criadas de **D−30** a **D**. Restaurar esse backup no dia **D+k** traria de volta dado que, naquele dia, já deveria estar apagado; e **o backup em si guarda esse dado enquanto existir** (R-3).

### 9.2 Política de backup [Premissa P-4, Q-7]

| Item | Proposta |
|---|---|
| Formato | `pg_dump -Fc` (formato custom, restaurável por `pg_restore`), pelo contêiner do banco |
| Horário | **04:30** (America/Sao_Paulo), **depois** da anonimização das 03:30: o backup do dia já nasce sem os dados que venceram naquela noite |
| Integridade | Verificação de `pg_restore --list` e soma `sha256` gravada ao lado |
| Permissão | Arquivo `600`, pasta `700`, dono sem privilégio de login |
| Local | Pasta no host **e uma cópia fora do host** (um backup só no mesmo disco não é backup). Destino da cópia é da Q-7 |
| Criptografia | A cópia fora do host **criptografada** (contém telefone de feirante e, por até 30 dias, de cliente). Ferramenta a escolher na Q-7 (`age` ou `gpg`); **chave guardada separada** |
| **Retenção** | **14 dias** de backups diários (recomendação, Q-7). Com 30 dias a idade máxima de um dado de cliente guardado seria **60 dias** (30 até anonimizar + 30 de retenção do arquivo); com 14, **44**; com 7, **37**. A AR-7 pede retenção "alinhada aos 30 dias" e "não deve exceder em muito" |
| Segredos | `.env` (inclui o pepper) **fora** deste ciclo, em cópia separada (8.5) |
| Agendamento | Cron ou timer do sistema do host chama `backup.sh`; **saída diferente de zero** é o sinal de falha (Q-8) |

### 9.3 Procedimento de restauração (`restaurar.sh <arquivo>`)
Ordem **obrigatória** (o script a impõe, o manual a explica):

1. **Fechar o tráfego público:** parar `web` (e o proxy TLS). A API **não** fica acessível de fora enquanto o banco tem dado possivelmente vencido.
2. **Conferir o relógio** (diferença host × banco < 5 min). Relógio errado quebra o corte dos 30 dias; o script aborta.
3. Parar `backend`. Em um **banco limpo** (recriar o banco, não restaurar por cima do corrente em produção sem o backup de segurança do estado atual feito antes).
4. `pg_restore --clean --if-exists --no-owner` do arquivo.
5. **Subir só o `backend`.** O Flyway valida o histórico; a anonimização e a expiração rodam **na partida** (S5).
6. **Esperar a verificação passar**: repetir `verificar-lgpd.sql` até devolver **0 linhas** (com tempo máximo). A consulta **é a condição de espera**, então não depende de ler log nem de tabela nova. Se estourar o tempo, o script **mantém o tráfego fechado** e sai com erro.
7. Só então subir `web` (e o proxy).
8. Imprimir o resumo: versão do Flyway, contagens por tabela e resultado das invariantes.

**Restaurar em máquina de desenvolvimento ou de teste** passa **pelo mesmo script** (a regra do manual: backup de produção não é aberto fora dele, porque abrir o `.dump` direto traz o dado vencido).

### 9.4 Por que isso é suficiente (e quando deixaria de ser)
A anonimização é função do instante de criação e do relógio. Depois do passo 5, **todo corte anterior está reaplicado**, qualquer que seja a idade do backup, porque o corte atual é maior ou igual a todos os anteriores. O `hash_requisicao` também volta a zeros (S5 Q-1). **Deixaria de ser suficiente** se: o relógio do host andasse **para trás** (coberto pelo passo 2); se o tráfego abrisse antes do passo 6 (coberto pelo passo 1); ou se a regra de retenção deixasse de ser por `criado_em` (aí a invariante da 3.2 muda junto, e o teste acusa).

### 9.5 Provas
- **`RestauracaoDeBackupIT`** (backend, Testcontainers): cria reservas pela API; `pg_dump` pelo contêiner; **avança o relógio de teste 31 dias** e roda a anonimização (dados somem); **`pg_restore` do dump antigo** (o dado de cliente **volta**: o teste prova que o ressurgimento é real); dispara a partida das rotinas; confere que nome, telefone, observação e `hash_requisicao` **voltaram a ser apagados**, itens e datas intactos.
- **`InvariantesDeRotinasIT`**: com as rotinas desligadas (padrão dos testes) e o relógio adiantado, as consultas de 3.2 **devolvem linhas** (provam que detectam rotina parada); depois de rodar as rotinas, **devolvem 0**.
- **Job `operacao` na CI** (ciclo completo em ambiente limpo, com o `deploy/` real): sobe a stack de teste, cria dados pela API, **envelhece uma reserva** (`UPDATE ... criado_em = agora − 40 dias`, em banco **descartável de teste**, antes do backup, para simular "backup tirado quando ela ainda tinha dado"), roda `backup.sh`, derruba tudo com volumes, sobe do zero, roda `restaurar.sh` e confere: contagens iguais, login da Diretoria funciona, a reserva envelhecida está **anonimizada**, `verificar-lgpd.sql` devolve 0. Esse `UPDATE` é a **única** escrita por SQL e fica no script de teste; o produto não ganha mecanismo de teste (mesma regra da S5 Q-6).

---

## 10. Orçamento de bundle e acessibilidade

### 10.1 Bundle (RNF-PWA-04) [Premissa P-10, Q-11]
- **Teto absoluto:** JS inicial ≤ **300 KB** gzip (já falha o build). Linha de base: **84,0 KB** (S8; **medir de novo no passo 1**).
- **Variação permitida na S9:** **≤ +2,0 KB** sobre a linha de base (≤ 86,0 KB), como na S8. Estimativa: **+0,3 a +0,8 KB**, de três peças que **não** podem ser sob demanda: o ouvinte antecipado do convite de instalação, o aviso de versão nova (na raiz) e as duas entradas de rota. O que passar disso **para e pergunta**.
- **Tudo o mais é sob demanda:** T-F11, T-A11 (se existir), faixa de instalação (carregada com o layout do feirante), cache da Carteirinha (dentro do chunk da Carteirinha). **Nenhum chunk novo no carregamento inicial.**
- **Chunks novos sob demanda:** registrar o tamanho de cada um; proposta de limite **≤ 6 KB gzip** por chunk novo (a T-F10 ficou em 2,9 KB e a T-A10 em 4,1 KB). Informativo.
- **Gate:** `check-bundle.mjs` passa a ler uma **linha de base versionada** (arquivo pequeno em `frontend/scripts/`) e falha acima de **base + 2,0 KB**. Mudar a linha de base de propósito é uma linha no PR e fica visível na revisão. **Sem dependência nova.**
- Nenhum `anyComponentStyle` acima de 4 kB (aviso existente).

### 10.2 Acessibilidade com `axe` no navegador real (RNF-USA, RNF-CON) [Premissa P-11, Q-10]
**Por que:** o `acessibilidade.spec.ts` roda `axe-core` no **jsdom**, que **não calcula cor renderizada**. O contraste é garantido por aritmética dos tokens (`tokens-ux.spec.ts`), mas **nenhum teste olha a tela renderizada de verdade**. O próprio plano da S8 registra: *"o E2E atual não usa axe"*.

**O que entra:**
- `acessibilidade-axe.spec.ts` no E2E, rodando `axe-core` **dentro do navegador**, nos projetos `celular` (360 px) e `computador` (1280 px).
- **Rotas cobertas** (lista conferida contra `app.routes.ts` pelo próprio teste, como na matriz offline): públicas (`/`, `/bancas/:id`, `/bancas/:id/reservar`, `/entrar`, `/diretoria/entrar`), do feirante (`/trocar-pin`, `/carteirinha`, `/comunicados`, `/mensalidades`, `/minha-banca`, `/reservas`, `/reservas/:id`, `/produtos`, `/produtos/novo`, `/produtos/:id`, **`/pendencias`**) e da Diretoria (associados em lista, novo, ficha e PIN gerado, `setores`, `feira`, `cobranca`, `cobranca/configuracao`, `comunicados`, `categorias`). Cada rota é aberta **com dado** (estado cheio) e, onde houver, também em **erro de validação**, diálogo aberto e estado vazio.
- **Regras:** conjunto `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `best-practice`. **Falham o teste:** impacto **crítico** e **sério**. Impacto moderado e menor entram no relatório, **sem** bloquear.
- **Contraste reforçado (7:1, RNF-CON-01):** a regra `color-contrast-enhanced` roda **em modo informativo** (lista as ocorrências) porque o PRD pede 7:1 só para o texto principal e a regra se aplica a tudo. O bloqueio de 7:1 continua no `tokens-ux.spec.ts`.
- **Exceções:** um arquivo `acessibilidade-excecoes.json` **vazio por padrão**; cada exceção exige regra, rota, motivo e data. Revisadas no fechamento.
- **Dependência:** `axe-core` (a mesma versão que o frontend já usa) como `devDependency` do **pacote `e2e`**, que **não** vai para o bundle nem para a imagem (Q-10).
- O `acessibilidade.spec.ts` do jsdom **continua** (rápido, roda em todo `npm test`); ganha os estados da T-F11, da faixa estendida, da faixa de instalação e do aviso de versão.

**Regras específicas desta fatia:** lista de pendências como lista semântica; botões com nome acessível que **inclui a ação** ("Descartar: marcar «Tomate» como indisponível"); faixa estendida como `status`; diálogo de descarte com foco preso e retorno do foco; alvos ≥ 48 px; 360 px sem rolagem horizontal; estado nunca só por cor.

---

## 11. Estabilização da suíte E2E [Premissa P-12]

**Estado (lido):** 20 arquivos, 2 projetos (`celular`, `computador`), `fullyParallel: true`, `retries: 1` na CI, `workers: 2` na CI e **todos os núcleos** no local, `serviceWorkers: 'block'`. A S8 registrou 115 verdes e **1 intermitente** (`vitrine.spec.ts`, busca por `maca e2e NNNN`, falhou 2 de ~30 execuções).

**Hipótese principal do flake** (a confirmar no passo 2, **não** dada como certa): o nome do produto é `Maçã E2E <sufixo>` e o sufixo é `randomInt(0, 1_000_000)` **sem preenchimento**. A busca é `nome_busca LIKE %termo%` (confirmado em `CatalogoPublicoJdbc`). Um sufixo curto, como `1234`, **é prefixo** de outro como `12345` criado por outro teste; a busca devolve os dois e o `getByText(maca)` (que casa por **subtexto**) encontra **dois elementos**, o que o Playwright recusa por "strict mode". Hipótese alternativa: o produto esperado cai fora da primeira página quando há muitos "Maçã E2E". O passo 2 **reproduz primeiro** (`--repeat-each` com semente de sufixo curta forçada), depois corrige.

**Medidas:**
1. **Diagnóstico por reprodução:** `vitrine --repeat-each=30` e, depois da correção, `--repeat-each=30` de novo **sem falha**.
2. **Sufixo de largura fixa** em `novoNome` e demais geradores de texto único (por exemplo 8 caracteres hexadecimais de um UUID): um sufixo de largura fixa **não pode ser prefixo** de outro.
3. **Casamento exato** (`exact: true`) onde o teste procura o nome que ele mesmo criou.
4. **Inventário de estado global** (dias de feira, configuração de cobrança, comunicados, categorias, setores/boxes) e **marcação em série** de todo spec que grava nele, em vez de depender de "rodar só no `computador`" caso a caso. Uma lista no `e2e/README.md` diz quais são.
5. **`failOnFlakyTests: true`** na configuração: um teste que só passa na repetição **reprova a execução**, e a repetição vira só diagnóstico (traço). O `retries: 1` fica porque o traço da segunda tentativa é o que explica o problema.
6. **Portão de estabilidade do fechamento:** a suíte inteira **3 vezes seguidas** sem nenhum "flaky" (passo 14). Não vira etapa fixa da CI (tempo); é checagem da entrega.
7. **Tempo:** a CI tem `timeout-minutes: 30`. Os E2E novos (resiliência, `axe`, instalação, pendências) **somam** tempo; o passo 14 mede e, se passar de ~20 minutos, divide em dois jobs paralelos em vez de aumentar o limite.
8. **CI:** `-Duser.timezone=UTC` explícito no `mvn -B verify` do backend (hoje **não está** nem no workflow nem no `pom.xml`; a regra "testes rodam em UTC" só vale na máquina de quem lembra).

---

## 12. Critérios de aceite e onde são provados

Testes de integração: Testcontainers com PostgreSQL, **`mvn -B verify -Duser.timezone=UTC` no JDK 25**, `RelogioDeTeste`, `feira.rotinas.habilitadas=false` por padrão.

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | **Carteirinha offline:** a leitura é gravada com carimbo; sem rede vem do aparelho com "Atualizado em dd/mm hh:mm"; sem rede e sem cópia mostra "Sem conexão. Tente novamente."; a cópia **é apagada no logout e na troca de feirante** | `feirante.spec.ts` (novo caso), `retencao.spec.ts`; E2E `carteirinha-offline.spec.ts`, `sair-limpa.spec.ts` |
| 2 | **Matriz offline:** toda rota de leitura sem cache e sem rede mostra "Sem conexão. Tente novamente." (sem código nem erro técnico), e o spec **falha se uma rota nova não estiver na matriz** | `offline-matriz.spec.ts` |
| 3 | **Pendências, conteúdo:** lista a fila do feirante em ordem FIFO; cada item com descrição legível, selo em **texto e ícone**, motivo na falha, "Nova tentativa em N min" no pendente; vazia mostra "Nenhuma pendência. Tudo foi enviado."; mostra o aviso fixo "só acontece com o app aberto" | `pendencias.spec.ts` |
| 4 | **Pendências, ações:** "Tentar de novo" volta a ação a pendente e envia; "Descartar" pede confirmação com a consequência do tipo e **remove só depois de confirmar**; cancelar não remove; 401 mostra "Entre de novo" e **não perde** a fila | `pendencias.spec.ts`, `offline.spec.ts` |
| 5 | **Pendências, privacidade:** nenhum nome nem telefone de cliente aparece na descrição de uma ação de reserva; outro feirante no aparelho não vê as ações do anterior | `pendencias.spec.ts`, `retencao.spec.ts` |
| 6 | **4xx falha na hora:** reserva expirada e comunicado retirado em ação de fila: reserva vira "Falhou" com "Esta reserva expirou." e a leitura de comunicado é **descartada em silêncio** (S8); 5xx e rede retentam com as esperas da Arquitetura | `fila-resiliencia.spec.ts`, `offline.spec.ts` |
| 7 | **Faixa estendida:** mostra "N ações falharam. Ver pendências" com conexão e falha, some ao resolver; mostra o link offline com pendência; é região `status`; **não** cria faixa nova | `faixa-conexao.spec.ts` (novo) |
| 8 | **360 × 640:** com as três faixas possíveis ativas (conexão, cobrança, comunicados) mais a de instalação, **o conteúdo continua acessível** (rolagem vertical aceita; **horizontal nunca**) e a **Carteirinha continua sem rolagem** (a faixa de instalação não aparece nela) | E2E `pendencias.spec.ts`, `carteirinha.spec.ts` |
| 9 | **Harness (camada 1):** em **20 sementes × 500 ações**, taxa de conclusão **≥ 99%** das elegíveis, **0** efeitos duplicados, ordem FIFO respeitada, 4xx não retentado. A semente de cada execução é impressa | `fila-resiliencia.spec.ts` |
| 10 | **Resposta perdida:** o servidor aplica a ação, a resposta se perde, a fila repete, o estado final **é igual** ao de uma aplicação só (para os quatro tipos) | `fila-resiliencia.spec.ts`; E2E `resiliencia-intermitente.spec.ts` |
| 11 | **Rede intermitente no navegador real:** ~40 ações com falhas injetadas e relógio do Playwright: ≥ 99% elegíveis concluídas, 0 duplicadas, estado final do servidor igual ao esperado; relatório JSON anexado | E2E `resiliencia-intermitente.spec.ts` |
| 12 | **Timeout amigável (RNF-RES-06):** requisição que não responde em 10 s vira a mensagem de falta de conexão, **sem tela travada** | `core.spec.ts` (interceptor), E2E `resiliencia-intermitente.spec.ts` |
| 13 | **Instalável (RNF-PWA-01):** o Chrome não aponta **nenhum erro de instalabilidade**; o manifesto tem `display` `standalone`, ícones 192 e 512 e `maskable`; há service worker ativo | E2E `pwa-instalavel.spec.ts` (CDP) |
| 14 | **Sem dado pessoal no cache (E01-REQ-21):** depois de entrar como feirante e abrir todas as telas, o Cache Storage **não tem** URL de `/api/v1/auth`, `/admin` nem `/feirante`; as respostas autenticadas trazem `Cache-Control: no-store` | E2E `pwa-instalavel.spec.ts`; `SegurancaIT` (cabeçalho, já existente, estendido) |
| 15 | **Convite de instalação:** aparece quando o evento é disparado; **Instalar** chama o `prompt`; **Agora não** esconde e **lembra**; some em `appinstalled`; **não aparece na Carteirinha**; sem evento, nada aparece | `instalacao.spec.ts` |
| 16 | **Versão nova:** com `VERSION_READY` aparece "Há uma versão nova do app" com **Atualizar**; só recarrega ao tocar; com `unrecoverable` oferece recarregar; a fila pendente sobrevive ao recarregar | `atualizacao-do-app.spec.ts`, `offline.spec.ts` |
| 17 | **Abrir sem rede (service worker ligado):** vitrine, banca e **avisos** visitados abrem sem rede com "Atualizado em"; banca nunca visitada pede conexão | E2E `vitrine-offline.spec.ts` (estendido) |
| 18 | **Atualização com conexão (RNF-PWA-03):** uma mudança no servidor (disponibilidade de produto) aparece na vitrine em **≤ 60 s** sem recarregar o cache à mão | E2E `vitrine-offline.spec.ts` |
| 19 | **Arquitetura:** nenhum módulo novo; as regras antigas seguem verdes | `ArquiteturaTest` |
| 20 | **Restauração sem ressuscitar dado:** dump antigo restaurado + partida das rotinas → nome, telefone, observação e `hash_requisicao` apagados de novo; itens e datas intactos; antes da partida o dado **estava** de volta (prova de que o risco é real) | `RestauracaoDeBackupIT` |
| 21 | **Invariantes:** com rotinas paradas e relógio adiantado, as consultas de 3.2 **devolvem linhas**; depois de rodar as rotinas, **0** | `InvariantesDeRotinasIT` |
| 22 | **Backup e restauração em ambiente limpo:** ciclo `backup.sh` → derrubar tudo com volumes → subir do zero → `restaurar.sh`; contagens iguais; Flyway na versão esperada; login da Diretoria; reserva envelhecida **anonimizada**; `verificar-lgpd.sql` → 0 | Job `operacao` (`deploy/testes/backup-restore.sh`) |
| 23 | **Restauração segura por construção:** `restaurar.sh` **aborta** com relógio descalibrado, **não abre o tráfego** enquanto a verificação não passar e **sai com erro** se estourar o tempo | `deploy/testes/backup-restore.sh` |
| 24 | **Backup:** arquivo `600`, `pg_restore --list` válido, soma gravada, **retenção apaga os mais velhos** que o limite e preserva os demais | `deploy/testes/backup-restore.sh` |
| 25 | **Fumaça de implantação:** HTTPS e redirecionamento, HSTS, cabeçalhos, `saude` 204, API protegida 401, `no-cache` nos arquivos certos, **banco sem porta publicada**, **IP real preservado** (cabeçalho forjado de fora não escapa do limite) | `deploy/testes/smoke.sh` na CI; **repetido no host real** (gate, Q-1) |
| 26 | **Auditoria `axe`:** todas as rotas da lista de 10.2, nos dois viewports e nos estados indicados, **sem impacto crítico nem sério**; a lista de rotas do teste bate com `app.routes.ts` | E2E `acessibilidade-axe.spec.ts` |
| 27 | **Acessibilidade e contraste (jsdom):** T-F11, faixa estendida, faixa de instalação e aviso de versão passam no `axe` do jsdom e nos pares de contraste; alvo ≥ 48 px | `acessibilidade.spec.ts`, `tokens-ux.spec.ts` |
| 28 | **JS inicial:** ≤ 300 KB gzip **e** ≤ linha de base + 2,0 KB; nenhum chunk novo no carregamento inicial; chunks novos registrados | `npm run build` (com `check-bundle`) |
| 29 | **LCP e capacidade:** LCP da vitrine ≤ 3 s em Slow 4G (valor anotado); se Q-12: p95 de leitura ≤ 1 s com 100 simultâneos (valor anotado) | `npm run desempenho` (E2E), script de capacidade |
| 30 | **Estabilidade do E2E:** suíte inteira **3 vezes seguidas** sem teste "flaky"; `vitrine --repeat-each=30` sem falha | E2E, `failOnFlakyTests` |
| 31 | **Regressão:** as suítes das S1 a S8 (contagens do passo 1) seguem verdes | Suítes completas |

**E2E [Premissa P-12]:** os arquivos novos que gravam em estado global rodam **em série**, usam nomes únicos de largura fixa, conferem por **presença** e limpam o que criaram. Instalação e service worker rodam em arquivo próprio com `serviceWorkers: 'allow'` (o padrão da suíte é `'block'`).

---

## 13. Premissas e decisões abertas

### 13.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | **Sem migration** na S9; o corte da anonimização é função de `criado_em` e do relógio, então reexecutar depois de um restore já cobre qualquer backup | `V6__execucao_rotina.sql` (3.3, Q-3) |
| P-2 | Se houver V6: tabela mínima sem dado pessoal, numeração por ordem de chegada (D-1) | Colunas a mais |
| P-3 | **Sem módulo, endpoint ou regra de negócio novos** no backend; só testes | Endpoint de saúde detalhada (descartado: anti-bloat) |
| P-4 | `pg_dump -Fc` às **04:30**, depois da anonimização das 03:30; retenção de **14 dias** | Horário fixo antes das rotinas; retenção de 7 ou 30 dias (Q-7) |
| P-5 | A fila **só envia com o app aberto** (Arquitetura 5.3 regra 6); a tela de pendências diz isso | Background Sync (Fase 2) |
| P-6 | "≥ 99%" mede as ações **elegíveis** (falha retentável), e 4xx legítimo fica **fora** do denominador | Contar tudo |
| P-7 | Monitoramento mínimo: monitor externo em `/public/saude` + invariantes SQL diárias | Pilha de observabilidade (Fase 2) |
| P-8 | Scripts de operação em **shell POSIX** para host Linux, testados na CI (`ubuntu-latest`) | Scripts PowerShell |
| P-9 | A escolha "dispensar convite de instalação" fica em `localStorage`, **sem dado pessoal**, **não** apagada no logout (é do aparelho, não do feirante) | Guardar no IndexedDB do feirante (somaria um passo ao `limparTudo` e reapareceria a cada troca) |
| P-10 | Orçamento de bundle com **linha de base versionada** e variação ≤ 2,0 KB | Só o teto de 300 KB |
| P-11 | `axe-core` como `devDependency` só do pacote `e2e`; bloqueia **crítico e sério** | `@axe-core/playwright` (um pacote a mais) |
| P-12 | E2E: sufixo de largura fixa, estado global em série, `failOnFlakyTests` | Mais `retries` (esconde o problema) |
| P-13 | **Dois manuais em Markdown** (operação e Diretoria), em `docs/`; o da Diretoria em português simples, uma ou duas páginas | PDF ou site |
| P-14 | **Sem E2E para a expiração por tempo** (mesma razão da S5 Q-6: a stack não avança o relógio) | n/a |

### 13.2 Decisões (Q-1 a Q-13 **aprovadas em 2026-12-11, conforme as recomendações**)

> **Aprovação:** todas as recomendações da coluna da direita foram aceitas, sem migration nova. Em **Q-1 e Q-8**, como host, domínio, TLS e o operador responsável pelos alertas só serão definidos no gate de abertura do piloto, **tudo é parametrizado por variáveis de ambiente e runbook em `deploy/`**, e os artefatos de deploy, backup/restore e alerta são validados na CI e no Docker local. **Q-2:** sem tela de pendências da Diretoria. **Q-3:** sem V6; reexecução idempotente da anonimização pós-restore com tráfego fechado e consultas SQL de verificação. **Q-6:** `E01-REQ-21` lida como "nenhum dado pessoal autenticado no cache do service worker". **Q-7:** `pg_dump` às 04:30, retenção de 14 dias.

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | **Hospedagem, domínio e TLS.** O PO (F-10) e a Arquitetura deixam "hospedagem, domínio e certificado" em aberto, e isso decide o proxy. **(a)** VPS Linux com Docker Compose e **Caddy** com certificado automático; **(b)** nginx com `certbot`; **(c)** o provedor termina o TLS. **Sem resposta**, a S9 entrega e **verifica os artefatos na CI** e deixa a **implantação no host real** como item do gate de piloto | **(a)**, por ser uma imagem e ~15 linhas, sem renovação manual. Se a hospedagem já tiver TLS de borda, (c) é o menor caminho. **Isso é o que mais depende de você**: o passo 9 só fecha 100% com um host de verdade |
| **Q-2** | **"Pendências consolidadas da Diretoria".** O PO descreve a tela de pendências como a da **fila do feirante**; a Diretoria **não tem fila** (só online, Arquitetura 5.3). Quer **(a)** nenhuma tela de pendências para a Diretoria (ela já tem os filtros "pagamento informado" e "inadimplente" desde a S6/S7), ou **(b)** uma T-A11 enxuta com **dois contadores e links** para essas listas, sem backend novo (7.4) | **(a)**. Não há decisão de produto pedindo (b), e `AGENTS.md` pede para não antecipar. Se escolher (b), eu confirmo no passo 1 que as listas trazem o total; se não trouxerem, **retiro a opção** em vez de criar endpoint |
| **Q-3** | **Trilha de anonimização / V6.** **(a)** sem migration, com invariantes SQL como alerta e prova (3.1 e 3.2); **(b)** `V6__execucao_rotina.sql` (3.3), com batimento por rotina e prova de execução para auditoria | **(a)**. Não é necessária para a correção (o corte se reaplica sozinho) e o alerta de rotina parada sai das invariantes. **(b)** vale se a Diretoria precisar **provar por escrito** quando cada rotina rodou |
| **Q-4** | **Entrada e descarte das pendências.** **(a)** estender a **faixa de conexão** com o link (nenhuma faixa nova) e confirmar o descarte com a consequência por tipo (6.1.1); **(b)** um cartão na Carteirinha (já no limite de 360 × 640); **(c)** uma 5ª aba (inviável a 16 px, S7 Q-11) | **(a)**. A falha é exatamente o que a faixa precisa mostrar; evita aumentar o espaço que as faixas tomam |
| **Q-5** | **Instalação e versão nova.** **(a)** faixa dispensável do convite (fora da Carteirinha), sem interface para iPhone (o manual explica) e aviso de versão nova com **Atualizar** por toque; **(b)** sem aviso de versão nova (o app só atualiza no próximo uso) | **(a)**. O aviso de versão já está na Arquitetura 5.1 e **sem ele**, depois de um deploy, o feirante pode ficar dias com o app antigo conversando com uma API nova. O iPhone fica no manual para não carregar interface de um navegador que representa poucos usuários (**a confirmar com a Diretoria** o perfil dos celulares) |
| **Q-6** | **Redação da E01-REQ-21.** O ticket da S1 diz *"o service worker não deve guardar respostas de `/api` no cache"*. A **S3 decidiu** (e a Arquitetura 5.1 registra) guardar **leituras públicas** (`/api/v1/public/*`) no service worker, e o grupo `vitrine-publica` faz isso. Leio a intenção do requisito como **"nenhum dado pessoal ou autenticado no cache do service worker"** e verifico exatamente isso (critério 14). Confirma? | **Sim**, e fechar a verificação 14 do ticket com essa redação. A alternativa (nenhum `/api` no cache) **desliga a vitrine offline**, que é o requisito US-37 |
| **Q-7** | **Backup: retenção, cópia fora do host e criptografia.** Retenção **7**, **14** ou **30** dias (idade máxima de um dado de cliente em arquivo: **37**, **44** ou **60** dias, 9.2). Destino da cópia fora do host (provedor, disco externo, outro servidor) e ferramenta de criptografia (`age` ou `gpg`) | **14 dias**, cópia fora do host **criptografada**, `.env` guardado separado. O destino depende da Q-1 |
| **Q-8** | **Quem é avisado e como.** Rotina parada, backup que falhou e site fora do ar precisam de um destinatário. Sistema não envia e-mail (**Fase 2**: notificação). Opções: **(a)** monitor externo gratuito de disponibilidade + cron do host que, em falha de backup ou invariante, **envia aviso pelo e-mail do próprio host** ou grava em arquivo que alguém confere; **(b)** só registro em arquivo, conferido na rotina semanal da Diretoria | **(a)**, com um responsável **nomeado** (alguém da Diretoria ou do suporte). **Sem pessoa responsável, nenhum alerta serve**; essa é a decisão que o código não resolve |
| **Q-9** | **Definição de "≥ 99%".** Confirma P-6 (ações **elegíveis**, 4xx legítimo fora) e o tamanho do ensaio (**20 sementes × 500 ações** no frontend, ~40 no navegador real)? E se o harness reprovar, **consertar a fila na S9** (é o que o passo 5 prevê) | **Sim a tudo.** Contar 4xx legítimo como falha tornaria a meta impossível por definição |
| **Q-10** | **`axe` no E2E.** Aceita adicionar `axe-core` como `devDependency` do pacote `e2e` (sem efeito no produto), bloquear **crítico e sério** e deixar o `color-contrast-enhanced` (7:1) **informativo**? | **Sim.** É a única forma de ver o contraste **renderizado**. O 7:1 do texto principal já é bloqueado pelo `tokens-ux.spec.ts` |
| **Q-11** | **Orçamento de bundle.** Variação do JS inicial **≤ +2,0 KB** sobre os 84,0 KB (≤ 86,0 KB), novo chunk sob demanda **≤ 6 KB** gzip, e o gate no `check-bundle`. Aceita? | **Sim.** É o critério da S8 e a estimativa da S9 é +0,3 a +0,8 KB |
| **Q-12** | **Capacidade e LCP.** **(a)** incluir a verificação leve de capacidade (100 simultâneos, p95 ≤ 1 s, sem dependência, informativa) e manter o LCP **informativo** com o valor anotado; **(b)** deixar os dois só como estão (LCP informativo, capacidade fora) | **(a)**. A capacidade não está na lista do PO para a S9, mas informa o tamanho do host que a Q-1 vai escolher; o LCP em CI oscila, então bloqueá-lo geraria nova oscilação |
| **Q-13** | **O que "fechar a S9" significa.** **(a)** S9 fechada quando os artefatos estão **prontos e provados em ambiente limpo** (CI, job `operacao`, E2E, medidas), e a implantação no host real, o teste de usabilidade com feirantes (RNF-USA-06), a carga inicial dos associados e os insumos de F-10 são o **gate de piloto**, separado; **(b)** a S9 só fecha com o sistema **no ar no host real** | **(a)**. O código e os scripts não dependem de pessoas e de contratos externos para ficarem verificados; (b) amarra o fim do desenvolvimento a uma hospedagem que ainda não existe |

---

## 14. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-1 | **Sem hospedagem definida** o passo 9 não fecha no host real | Q-1 e Q-13: os artefatos são provados na CI; a checagem no host real é o `smoke.sh` repetido, 1 comando, no gate |
| R-2 | **Proxy TLS na frente do nginx faz todos os clientes dividirem o mesmo limite por IP** (o nginx enxerga o IP do proxy). Ou, no outro erro, o cabeçalho forjado de fora fura o limite | `real_ip` no nginx confiando só no proxy; backend continua confiando só no nginx (4); **teste com cabeçalho forjado** (critério 25) |
| R-3 | **Retenção do arquivo de backup estende a vida do dado de cliente** (30 dias na tabela mais N dias no arquivo) | Retenção curta (Q-7), backup depois da anonimização (04:30), cópia criptografada, permissão `600`; **a política é dita à Diretoria**, que decide o prazo |
| R-4 | **Restaurar e abrir o tráfego antes da anonimização** expõe dado vencido | Ordem imposta pelo `restaurar.sh`: tráfego fechado até a verificação passar (9.3); **teste** do script (critério 23) |
| R-5 | **Relógio do host errado** quebra o corte dos 30 dias, a expiração e o JWT | Verificação no `restaurar.sh` e no `verificar.sh`; sincronização de horário do sistema operacional no manual |
| R-6 | **O harness pode revelar um defeito real na fila** (<99%) | O passo 5 já inclui consertar a fila antes do E2E; é para isso que existe a medição. Dá risco de prazo, não de escopo |
| R-7 | **A fila só envia com o app aberto.** Feirante fecha o app com ação pendente e acha que foi enviada | Texto fixo na tela de pendências, faixa visível, manual (P-5); medir no piloto. Background Sync fica para a Fase 2 |
| R-8 | **Descartar uma ação de reserva** deixa o cliente sem resposta e o feirante achando que respondeu | Diálogo com a consequência ("o cliente não é avisado"), 6.1.1; critério 4 |
| R-9 | **Recarregar para atualizar** no meio de uma ação | Só recarrega quando o feirante toca; a fila é persistente (critério 16) |
| R-10 | **Convite de instalação não aparece** (iOS, navegador sem suporte, evento já consumido) | Sem o evento, nada aparece e nada quebra; iPhone no manual; critério 15 cobre os dois caminhos |
| R-11 | **`axe` no navegador real acusa muitas violações** que o jsdom não via | Triar no passo 11: corrigir crítico e sério; moderados viram lista. Se o volume estourar o prazo, **a regra de exceção justificada** evita esconder |
| R-12 | **Tempo de E2E** estoura os 30 minutos da CI | Medir no passo 14; dividir em dois jobs em paralelo antes de aumentar o limite |
| R-13 | **`page.clock` não controla os temporizadores da fila** | Camada 1 (frontend) já prova a escada; a camada 2 prova a reconexão (6.4) |
| R-14 | **Imagem do backend sem `curl`/`wget`** para o healthcheck | Healthcheck pelo `web` via `/api/v1/public/saude`, sem instalar pacote (8.1) |
| R-15 | **`FEIRA_PEPPER_PIN` perdido** invalida todos os PINs | Cópia do `.env` separada dos backups (8.5); manual |
| R-16 | **Backup de produção aberto em máquina de teste** traz dado vencido para fora de produção | Regra do manual: só pelo `restaurar.sh`; banco de teste descartável |
| R-17 | **Aviso de comunicado público retirado** continua em cache de aparelho offline (S8 R-1) | Sem solução técnica no MVP; **registrado no manual da Diretoria** (retirar vale no servidor na hora, mas uma cópia já guardada em aparelho sem conexão só some quando ele reconectar) |
| R-18 | **Chave Pix pessoal** (CPF ou telefone) fica no aparelho do feirante pelo cache de mensalidades (S7 R-8) | **Recomendação no manual:** usar chave de associação (CNPJ ou aleatória) |

---

## 15. Linha de base e resultado final (preenchido na construção, 2026-12-11)

| Medida | Registro da S8 | Passo 1 (antes) | Passo 14 (depois) |
|---|---|---|---|
| Testes do backend | 349 | 349 verdes (`mvn -B verify -Duser.timezone=UTC`, JDK 25) | **351 verdes** (+`RestauracaoDeBackupIT`, +`InvariantesDeRotinasIT`) |
| Testes do frontend | 307 | 307 verdes | **352 verdes** (+matriz offline 20, +pendências e faixa 8, +Carteirinha offline 3, +PWA 6, +axe jsdom 4, +resiliência 2, +2 de ajuste) |
| E2E | 115 verdes + 1 intermitente | oscilação reproduzida (vitrine) | **127 verdes, 9 ignorados por projeto, 3 execuções completas seguidas sem oscilação** (`failOnFlakyTests` ligado) |
| JS inicial (gzip) | 84,0 KB | 84,0 KB | **85,0 KB (+1,0 KB, teto da S9 +2,0 KB)**, gate no `check-bundle` |
| Maior chunk sob demanda novo (gzip) | n/a | n/a | `faixa-pwa` abaixo de 6 KB; o aviso do gate (6,1 KB) é de chunk que já existia |
| LCP da vitrine (Slow 4G, CPU 4x) | informativo | não medido | **2,9 a 3,1 s em 4 execuções locais, oscilando em torno da meta de 3 s** (informativo, não bloqueia; seguir como na Q-12) |
| p95 de leitura com 100 simultâneos | n/a | n/a | **68 a 244 ms** nas três rotas (meta 1 s), nenhuma resposta fora de 200 |
| Taxa de conclusão sob rede intermitente | n/a | n/a | **100% (9.680 de 9.680 ações elegíveis, 20 sementes)**; no navegador real, 12 de 12 |
| Efeitos duplicados | n/a | n/a | **0** |
| Violações `axe` crítico/sério (navegador real) | n/a | n/a | **0** em todas as rotas, nos dois projetos; exceções: nenhuma |

---

## 16. Documentos a atualizar quando a S9 estiver construída (passo 13)
- **Este plano:** estado, decisões Q-1 a Q-13 fechadas, seção 15 preenchida e diferenças para o que foi construído.
- **Novos:** `docs/operacao.md` (implantar, atualizar, reverter, backup, restaurar, monitorar, segredos) e `docs/manual-diretoria.md` (instalar o app, o que é "pendência" e por que o app precisa estar aberto, retirar comunicado e a latência de cópia offline, chave Pix de associação, PIN inicial).
- **`docs/architecture.md`:** 3.3 (alerta das rotinas por invariantes), 4.6 (backup às 04:30, retenção escolhida, restauração com tráfego fechado), 5.1 (cache da Carteirinha, aviso de versão, convite), 5.3 (tela de pendências construída), e o registro de que `E01-REQ-21` se lê como "sem dado pessoal no cache".
- **`README.md`:** seção da S9, contagem de testes, como rodar o E2E, como implantar e restaurar.
- **`e2e/README.md`:** a tabela hoje para na S6 (faltam os arquivos de cobrança do feirante e os de comunicados); entram os da S7 a S9 e a lista de specs em série.
- **`docs/roadmap-fases.md`:** situação da S9.
- **`_bmad-output/.../story-diretoria-cadastra-associado-...md`:** fechar a verificação 14 (E01-REQ-21) com o resultado do `pwa-instalavel.spec.ts`.
- **`docs/s8-comunicados.md`:** o campo "Estado" ainda diz "aguardando validação final, sem commit"; a S8 já está na `main` (`c9073c6`). Ajuste editorial de uma linha, **a fazer só com a sua autorização** (este plano não toca em planos de fatias anteriores).
- Os docs `prd.md`, `po-execution-plan.md` e `project-brief.md` **não** mudam.

## 17. O que este plano não faz
- Não escreve código de produção, testes, scripts nem migration SQL (as seções 3.3, 8 e 9 descrevem estrutura e comportamento; os arquivos só nascem nos passos indicados).
- Não altera `docs/prd.md`, `docs/architecture.md`, `docs/po-execution-plan.md` nem os planos das fatias anteriores agora.
- Não antecipa a Fase 2 (Background Sync, notificações, upload, importação de associados, observabilidade, alta disponibilidade, QR Code).
- Não faz `git commit`. Para no plano, à espera da revisão das decisões Q-1 a Q-13.

## 18. Diferenças entre o plano e o que foi construído

1. **Defeito real achado pela medição e corrigido:** depois de uma falha de rede, o `ConexaoService` só conferia a saúde da conexão 30 s depois, e a fila (que para no primeiro erro de rede) ficava parada nesse tempo em vez dos 5 s da escada de espera. Visto no E2E com quedas encadeadas (uma ação por 30 s). Agora a primeira conferência acontece 5 s depois da falha e depois a cada 30 s. A suspeita do plano de que uma rodada forçada consome tentativa da escada **não se confirmou** como defeito: a camada unitária não mostrou ação perdida.
2. **Cor própria da faixa de falha:** `--feira-faixa-falha` (#8b1a1a) com par de contraste no `tokens-ux.spec.ts`, em vez de reutilizar a do alerta.
3. **Aviso de versão e convite fora do JS inicial:** a interface (`FaixaPwa`) é carregada sob demanda, só quando há o que avisar; o ouvinte do convite e o `SwUpdate` ficam no serviço. Primeira versão (carregamento fixo) custava +3,0 KB, acima do teto; esta custa +1,0 KB.
4. **Aviso de versão nova no E2E:** não há teste de navegador real que publique uma versão nova e espere o aviso (exigiria dois builds). Fica provado em `pwa.spec.ts` (eventos `VERSION_READY` e `unrecoverable`) e na instalabilidade real; a atualização em até 60 s entra no roteiro do celular real (manual, seção 5).
5. **Proxy TLS:** o nginx confia só no proxy de endereço fixo `172.28.0.20` (e não na sub-rede), porque o gateway do Docker fica na mesma sub-rede e deixaria forjar o IP em desenvolvimento. O teste do IP real usa o limite de login (10 por minuto) e por isso roda por último.
6. **Verificação LGPD parada pelo banco:** o job `operacao` não força "rotina parada" por SQL (a constraint `ck_reserva_anonimizacao` impede). Esse caso é provado por `InvariantesDeRotinasIT`, com as mesmas consultas do `verificar-lgpd.sql`, que o teste lê do arquivo.
7. **`FEIRA_AGORA_EPOCH`:** variável só para teste do `restaurar.sh` (simula relógio errado). Documentada no script, sem efeito em produção quando ausente.
8. **Local do SQL:** o `verificar-lgpd.sql` ficou em `deploy/` (não em `deploy/scripts/`) por ser lido também pelo teste do backend.
9. **Itens que seguem no gate de piloto:** servidor e domínio reais, operador dos alertas e destino da cópia externa (variáveis do `.env`), carga inicial dos associados, teste de usabilidade com feirantes e o roteiro no celular real.
