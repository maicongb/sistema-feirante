# Plano Detalhado da Fatia S3 — Feirante publica, cliente descobre, feirante marca "indisponível" com 4G caindo

| Campo | Valor |
|---|---|
| Versão | 1.0 (**para revisão, antes do código**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seção 3.3, S3), `docs/prd.md` v1.2 (US-23 a 29, US-37 e 38, RN-VIT, RN-STA, RNF), `docs/architecture.md` (3.2, 3.5, 4.4, 4.6, 5, 6.7 e 6.8), `docs/ux-tokens.md` (seção 7), `docs/s2-estrutura-da-feira.md` |
| Decisões aplicadas | D-1 (migration 2), D-2 (banca criada na primeira abertura), D-3 (tokens de UX) |
| Estado | **Implementada no PR #6, aguardando revisão.** Épico em `_bmad-output/initiative-sistema-feirante/tickets/epic-banca-e-vitrine/`. Premissas de código registradas em P-13 a P-16 |
| Convenção | **[Premissa]** = escolha de mecânica feita onde o plano não decide, a confirmar no review · **Pergunta aberta** = decisão de produto, sem palpite |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante abre "Minha banca", confere o nome e a descrição e cadastra produtos com categoria e preço informativo. O cliente, sem login, abre a vitrine, vê os dias da feira, busca por produto ou banca, filtra por categoria e abre a página da banca. Na feira, o feirante marca um produto como "indisponível" com um toque. Sem conexão, o produto mostra "Pendente de envio" e, quando a rede volta, "Enviado", e a vitrine reflete a mudança.

### 1.2 Histórias

| História | Na S3 |
|---|---|
| US-23 Ver a vitrine | Completa, menos a tolerância de inadimplência (fecha na S7) |
| US-24 Buscar e filtrar | Completa |
| US-25 Ver a página da banca | Completa. "Sem opção de reservar" vale desde já, porque a reserva só chega na S4 |
| US-26 Editar o perfil da banca | Completa |
| US-27 Gerir produtos | Completa |
| US-28 Alternar disponibilidade em 1 toque | Completa, com a fila |
| US-29 Gerir categorias (Diretoria) | Completa |
| US-37 Cache de leitura | **Núcleo:** vitrine e página da banca já visitadas abrem sem rede. Carteirinha, reservas e comunicados offline ficam para a S9 |
| US-38 Fila e retentativa | **Núcleo:** a fila nasce com a primeira ação que a usa (alternar disponibilidade). A tela de pendências e as demais ações chegam nas fatias que as criam e fecham na S9 |

### 1.3 Pronto quando (plano do PO)

1. O feirante cria a banca e dois produtos; um cliente sem login busca "tomate" e encontra, ignorando acento e maiúsculas.
2. Marcar "indisponível" muda em um toque. Com a rede desligada, o produto mostra o selo "Pendente de envio"; ao religar, vira "Enviado" e a vitrine reflete.
3. Sem conexão, o cliente ainda vê a vitrine já visitada com "Atualizado em dd/mm hh:mm".
4. Suspender o associado (US-02) faz a banca sumir da lista e responde "Banca não encontrada" no link direto.
5. Sair do app apaga os dados do feirante guardados no aparelho.
6. Carga da vitrine e tamanho do JS medidos contra as metas (LCP ≤ 3 s em Slow 4G, JS inicial ≤ 300 KB comprimido).

A seção 9 detalha cada critério em passos verificáveis e diz onde cada um é provado.

### 1.4 Fora da S3 (não construir agora)
Reserva, botão "Reservar", limite anti-abuso da reserva e mensagem sugerida de WhatsApp (S4). Tolerância de inadimplência na visibilidade (S7). Comunicados públicos na vitrine (S8). Tela de pendências, cache offline da carteirinha, convite de instalação e verificação completa sob rede intermitente (S9). Fotos de produto ou banca (Fase 2, zero upload). QR Code da banca (roadmap, Fase 2+).

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Migration 2** (`V2__catalogo.sql`): `pg_trgm`, `banca`, `categoria`, `produto` e as seis categorias iniciais | A aplicação sobe do zero e o teste de integração vê as seis categorias |
| 2 | **Interface pública da `associacao`** (`associacao.api`) e regras novas no teste de arquitetura | `ArquiteturaTest` verde com os módulos `feirante` e `vitrine` |
| 3 | **Categorias da Diretoria** (backend e tela T-A7) | Criar, renomear e desativar; desativar categoria em uso dá `CATEGORIA_EM_USO` |
| 4 | **Banca e produtos do feirante** (backend e telas T-F4 a T-F6), online | Banca nasce na primeira abertura; produto de outra banca dá 404 |
| 5 | **Vitrine pública** (backend, telas T-C1 e T-C2, `/` passa a ser a vitrine) | Busca sem acento; banca suspensa some e dá 404 |
| 6 | **Cabeçalhos e limite das leituras públicas** (ETag, `Cache-Control`, 120 por minuto) e `GET /public/saude` | Segunda leitura igual devolve 304; 121ª leitura no minuto devolve 429 |
| 7 | **Faixa de conexão**, cache das leituras públicas no Service Worker e "Atualizado em" | Vitrine visitada abre com a rede desligada |
| 8 | **IndexedDB do feirante e fila de escrita** para a disponibilidade, com limpeza ao sair | "Pendente de envio" vira "Enviado" ao religar; sair apaga os dados |
| 9 | **Testes E2E** da S3, medição de desempenho e fechamento do documento | CI verde; números de LCP e JS registrados no PR |

---

## 3. Migration 2 (`V2__catalogo.sql`)

Conteúdo da Arquitetura 3.2 (catálogo), sem mudar tabela, coluna ou índice.

| Tabela | Colunas | Constraints e índices |
|---|---|---|
| `banca` | `id` · `associado_id` FK · `nome` · `nome_busca` · `descricao` null · `whatsapp_comercial` null · `atualizado_em` | `UNIQUE (associado_id)` · GIN trigram em `nome_busca` |
| `categoria` | `id` · `nome` · `ordem` · `ativa` default true | `UNIQUE (nome)` |
| `produto` | `id` · `banca_id` FK · `categoria_id` FK · `nome` · `nome_busca` · `descricao_curta` null · `preco_info` varchar(40) null · `disponivel` default true · `ativo` default true · `criado_em`, `atualizado_em` | `(banca_id) WHERE ativo` · `(categoria_id) WHERE ativo` · GIN trigram em `nome_busca` |

- `CREATE EXTENSION IF NOT EXISTS pg_trgm`. Se o banco de produção não permitir a extensão, vale o fallback da Arquitetura (ADR-11): mesma consulta com `LIKE`, sem o índice.
- **Categorias iniciais**, nesta ordem: Alimentos, Hortifrúti, Cosméticos, Roupas, Utilidades, Outros (RN-VIT-05).
- **[Premissa] Tamanhos máximos** (CHECK no banco e validação na API): nome da banca e do produto até 60 caracteres, descrição da banca até 300, descrição curta do produto até 140, preço informativo até 40 (Arquitetura), nome de categoria até 40.
- **[Premissa]** `whatsapp_comercial` tem o mesmo CHECK de formato do telefone do associado (`^\+55[0-9]{10,11}$`).
- `nome_busca` é o nome em minúsculas e sem acentos, calculado pela aplicação (Arquitetura 3.2). A mesma normalização vale para o termo buscado.

---

## 4. Módulos do backend

| Pacote | O que a S3 cria | Depende de |
|---|---|---|
| `associacao.api` (novo) | `DadosDoAssociado` (nome e status de um associado, para criar a banca e avisar o suspenso) e `DiretorioPublico` (associados com `visivel_vitrine` e os boxes vigentes de cada um, com setor) | n/a |
| `feirante` (novo) | Banca, produtos, categorias e disponibilidade. `feirante.api.CatalogoPublico` para leituras da vitrine | `associacao.api` |
| `vitrine` (novo) | Controladores `/public/bancas`, `/public/produtos`, `/public/categorias` e `/public/saude`. Só leitura | `feirante.api`, `associacao.api` |

- **[Premissa] Visibilidade sem atravessar tabelas de outro módulo:** a `vitrine` pede à `associacao` o conjunto de associados visíveis (até ~200) e passa esses ids ao `feirante`, que filtra as bancas com `associado_id = ANY(:ids)`. É simples no volume do MVP e mantém cada módulo dono das suas tabelas.
- `GET /public/feira` **continua** na `associacao`, onde nasceu na S2. A vitrine o consome como está.
- Regras novas no `ArquiteturaTest`: `feirante` só usa `associacao.api`; `vitrine` só usa `feirante.api` e `associacao.api`; ninguém depende de `vitrine`; `associacao` não depende de `feirante`.

---

## 5. Contratos de API (prefixo `/api/v1`)

Erros no RFC 7807 com `codigo`, como na S1 e na S2. Rotas `/feirante` pegam o associado **sempre do token** (Arquitetura 4.1).

### 5.1 Feirante (perfil `FEIRANTE`)

| Método e rota | Corpo | Resposta | Erros |
|---|---|---|---|
| `GET /feirante/banca` | | 200 `{id, nome, descricao, whatsappComercial, visivelNaVitrine, motivoOculta?}`. **Cria a banca na primeira chamada**, de forma idempotente, com nome = nome do associado | |
| `PUT /feirante/banca` | `{nome, descricao?, whatsappComercial?}` | 200 banca | 400 `VALIDACAO` (nome em branco, telefone inválido) |
| `GET /feirante/produtos` | | 200 lista dos produtos ativos da banca, sem paginação | |
| `POST /feirante/produtos` | `{nome, categoriaId, descricaoCurta?, precoInfo?}` | 201 produto `disponível` | 400 `VALIDACAO` (inclui categoria inexistente ou desativada), 409 `PRODUTO_JA_CADASTRADO` |
| `PUT /feirante/produtos/{id}` | mesmo corpo | 200 produto | 400, 404, 409 `PRODUTO_JA_CADASTRADO` |
| `DELETE /feirante/produtos/{id}` | | 204. Desativa, não apaga | 404 |
| `PUT /feirante/produtos/{id}/disponibilidade` | `{disponivel: true\|false}` | 200 produto. Valor **absoluto**, repetir dá o mesmo resultado | 404 |

- Produto de outra banca responde **404**, como se não existisse (Arquitetura 4.1 e 6.1).
- **[Premissa] `visivelNaVitrine` e `motivoOculta`:** dizem ao feirante se a banca aparece para o público e por quê (`SUSPENSO` ou `SEM_PRODUTOS`). Servem para o aviso da tela T-F4. Não expõem nada novo, é o próprio dono lendo.
- **[Premissa] Produto repetido:** nome igual a outro produto **ativo** da mesma banca, sem diferença de acento e maiúscula, é recusado (`PRODUTO_JA_CADASTRADO`). Evita duplicar por toque duplo no 4G lento.
- **[Premissa] Banca garantida em qualquer rota de produto:** a lista e o cadastro de produtos também criam a banca, se ela ainda não existir. O feirante nunca vê erro por ter aberto "Produtos" antes de "Minha banca".

### 5.2 Diretoria (perfil `DIRETORIA`)

| Método e rota | Corpo | Resposta | Erros |
|---|---|---|---|
| `GET /admin/categorias` | | 200 todas, com `ativa` e `produtosAtivos` | |
| `POST /admin/categorias` | `{nome}` | 201 categoria (entra no fim da ordem) | 400, 409 `CATEGORIA_JA_CADASTRADA` |
| `PUT /admin/categorias/{id}` | `{nome}` | 200 categoria | 400, 404, 409 `CATEGORIA_JA_CADASTRADA` |
| `DELETE /admin/categorias/{id}` | | 204. **Desativa** (`ativa = false`) | 404, 422 `CATEGORIA_EM_USO` com a orientação de mover os produtos |

- **[Premissa] Remover é desativar:** as tabelas de negócio não apagam linhas (Arquitetura 3) e produtos já removidos continuam apontando para a categoria. "Em uso" conta só produtos **ativos**.
- **[Premissa] Recriar uma categoria desativada** com o mesmo nome a reativa, em vez de dar conflito.
- **[Premissa] Ordem:** a categoria nova vai para o fim. Reordenar não entra na S3.
- Auditoria: `CATEGORIA_CRIADA`, `CATEGORIA_ALTERADA`, `CATEGORIA_DESATIVADA`. **[Premissa]** As escritas do feirante em banca e produtos não são auditadas, porque não são status, valores nem baixas (RNF-SEG-07).

### 5.3 Público (sem login)

| Método e rota | Parâmetros | Resposta | Erros |
|---|---|---|---|
| `GET /public/bancas` | `q?`, `categoriaId?`, `page`, `size` (padrão 20, máximo 50) | 200 página de `{id, nome, descricao, boxes[{numero, setor}]}` | 400 (`q` fora do tamanho) |
| `GET /public/bancas/{id}` | | 200 `{id, nome, descricao, boxes[{numero, setor}], whatsappComercial?, produtos[{id, nome, categoria, descricaoCurta, precoInfo, disponivel}]}` | **404 `BANCA_NAO_ENCONTRADA`** |
| `GET /public/produtos` | `q?`, `categoriaId?`, `page`, `size` | 200 página de `{id, nome, categoria, precoInfo, disponivel, banca{id, nome}}` | 400 |
| `GET /public/categorias` | | 200 categorias ativas, na ordem | |
| `GET /public/saude` | | **204** sem corpo | |

**Quem aparece na vitrine**
- Uma banca aparece quando o associado tem `visivel_vitrine = true` **e** a banca tem pelo menos um produto ativo (D-2: banca sem produto nem aparece). Fora disso, a lista não a mostra e o link direto responde **404** "Banca não encontrada", sem revelar que existe (RN-STA-05). Produtos de banca oculta também não aparecem na busca.
- **[Premissa] Associado sem box vinculado:** a banca aparece, sem a linha de box e setor.
- **Nunca** aparecem nome nem telefone **do associado**: só os campos da banca (Arquitetura 4.6).

**Busca e filtro**
- `q` com 2 a 60 caracteres, normalizado como `nome_busca`. **[Premissa]** A busca é "contém" (`LIKE '%termo%'`, servida pelo índice trigram), sem tolerância a erro de digitação. Encontra "tomate" em "Tomate italiano" e "TOMATE", e "maca" encontra "Maçã".
- `q` procura no **nome do produto** (em `/public/produtos`) e no **nome da banca** (em `/public/bancas`). A categoria é filtrada por `categoriaId`. **[Premissa]** Descrições não entram na busca.
- `categoriaId` em `/public/bancas` devolve as bancas que têm produto ativo daquela categoria.
- **Ordem:** bancas por nome; produtos com os disponíveis primeiro e depois por nome; na página da banca, disponíveis primeiro e depois por nome.

**Cabeçalhos e limite**
- Leituras `/public/**`: `ETag` (304 quando nada mudou) e `Cache-Control: public, max-age=60` (Arquitetura 5.2).
- Limite de **120 por minuto por IP** em `GET /public/**`, com 429 e `Retry-After` (Arquitetura 4.4). O filtro de limite da S1 passa a servir as duas regras (login e leituras públicas), com a mesma limpeza e o mesmo teto de IPs.
- `GET /public/saude` fica **fora** do limite e do cache, porque a faixa de conexão o chama repetidamente.

---

## 6. Resiliência no aparelho (E08, núcleo)

### 6.1 Leituras públicas: Service Worker
- Grupo de dados em `ngsw-config.json` para `/api/v1/public/**` (menos `/public/saude`): estratégia **rede primeiro** (`freshness`), espera de **3 s**, idade máxima de **1 dia**, até 100 respostas guardadas (Arquitetura 5.1).
- **[Premissa] "Atualizado em":** a tela usa o cabeçalho `Date` da resposta, que vem junto quando o Service Worker serve do cache. A vitrine mostra "Atualizado em dd/mm hh:mm" quando está sem conexão ou quando o dado tem mais de 5 minutos. O teste E2E offline confirma que o carimbo é o da última visita.
- Conteúdo nunca visitado e sem rede: "Sem conexão. Tente novamente." com botão de tentar de novo (US-37).

### 6.2 Dados do feirante: IndexedDB
- Guarda a banca e a lista de produtos do feirante, gravadas a cada carga com conexão, para ele ver e alternar produtos sem rede.
- **[Premissa]** Usa a API nativa do IndexedDB, sem biblioteca (regra anti-bloat).
- Os registros guardam o `associadoId`. Entrar com outro feirante no mesmo aparelho apaga os dados e a fila do anterior.

### 6.3 Fila de escrita
Segue a Arquitetura 5.3 e os tokens 7.4. Na S3, **só alternar disponibilidade entra na fila**. Banca, cadastro e edição de produto e tudo da Diretoria são online: sem rede, o botão de salvar mostra "Sem conexão. Para salvar é preciso internet." e o formulário fica preenchido.

| Regra | Como fica na S3 |
|---|---|
| Registro | id local, tipo, método e rota, corpo, estado, tentativas, próxima tentativa, último erro, `associadoId` |
| Ordem | FIFO por aparelho. Para no primeiro erro de rede |
| Quando envia | Ao abrir o app, ao voltar a conexão, ao voltar ao primeiro plano e pela espera crescente **5 s, 30 s, 2 min, 5 min, 10 min**. Depois, "Falhou" |
| Erro | Rede, tempo esgotado e 5xx tentam de novo. **4xx falha na hora** com motivo em português (ex.: 404 vira "Este produto foi removido") |
| 401 | Pausa a fila, pede novo login e **mantém** as ações |
| Tela | O produto mostra o valor novo como **provisório**, junto do selo "Pendente de envio". Nunca "Salvo" antes do servidor |
| Falhou | No próprio produto: "Falhou. Toque para tentar de novo" e "Descartar" (tokens 7.4). A tela de pendências é da S9 |
| Enviado | **[Premissa]** O selo "Enviado" fica 5 segundos e some |
| Tempo limite | **[Premissa]** 10 s por requisição, com mensagem amigável (RNF-RES-06) |

- **[Premissa] Dois toques seguidos sem rede** (indisponível, depois disponível) geram duas ações, enviadas em ordem. Como o `PUT` é absoluto, o resultado final é o último toque.

### 6.4 Faixa de conexão
- Faixa fixa no topo, com os textos dos tokens 7.2: "Sem conexão. Você vê dados salvos." e "Conexão restabelecida. Enviando N ações."
- Detecta pelos eventos do navegador e por `GET /public/saude` (o aparelho pode dizer "online" sem rede útil). **[Premissa]** Sem conexão, confere a saúde a cada 30 s; com conexão, só quando uma requisição falha por rede ou tempo.
- Aparece na vitrine e nas telas do feirante. Nas telas da Diretoria, só o aviso de salvar sem internet.

### 6.5 Sair do app
- "Sair" apaga do IndexedDB a banca, os produtos e a fila do feirante, além do token (já feito na S1).
- **[Premissa]** Com ações pendentes, "Sair" pergunta antes: "Você tem N alterações pendentes de envio. Se sair agora, elas serão descartadas." com "Sair mesmo assim" e "Ficar".
- O cache público do Service Worker **não** é apagado, porque não tem dado pessoal (Arquitetura 5.1, ADR-6).

---

## 7. Telas

Todas seguem `docs/ux-tokens.md` (toque ≥ 48 px, texto ≥ 16 px, contraste ≥ 7:1, estado com texto e ícone) e cabem em 360 px sem rolagem lateral, como a S1 e a S2.

### 7.1 Rotas

| Rota | Quem | Tela |
|---|---|---|
| `/` | Qualquer pessoa | **Vitrine** (T-C1). Antes levava a `/entrar` |
| `/bancas/:id` | Qualquer pessoa | Página da banca (T-C2) |
| `/minha-banca` | Feirante | Minha banca (T-F4) |
| `/produtos` | Feirante | Meus produtos (T-F5) |
| `/produtos/novo`, `/produtos/:id` | Feirante | Produto (T-F6) |
| `/diretoria/categorias` | Diretoria | Categorias (T-A7) |

- **[Premissa]** O feirante continua entrando pela carteirinha, como na S1. As telas do feirante ganham uma barra inferior com "Produtos", "Minha banca" e "Carteirinha", ao alcance do polegar (RNF-USA-02).
- A vitrine tem o link "Sou feirante" para `/entrar`. A Diretoria ganha "Categorias" no menu.

### 7.2 Telas

| Tela | Conteúdo e comportamento |
|---|---|
| **T-C1 Vitrine** | Dias e horários da feira (de `GET /public/feira`, com a próxima feira em destaque). Campo de busca e categorias em botões de filtro. Sem filtro: lista de bancas (nome, "Box N · Setor"). Com busca ou filtro: seção "Produtos" (nome, categoria, preço informativo, selo de disponibilidade e nome da banca) e seção "Bancas". "Ver mais" carrega a próxima página. Sem resultado: "Nada encontrado" com o botão "Limpar busca" (US-24). Sem rede: "Atualizado em dd/mm hh:mm" |
| **T-C2 Página da banca** | Nome, descrição, boxes e setor, botão "Falar no WhatsApp" só quando houver número (link `wa.me`), e a lista de produtos com categoria, preço informativo e selo "Disponível" ou "Indisponível" (texto e ícone). Produto indisponível fica marcado e sem ação. Banca oculta ou inexistente: "Banca não encontrada" com link para a vitrine |
| **T-F4 Minha banca** | Nome, descrição e WhatsApp comercial, com "Salvar". Na primeira abertura, avisa: "Este nome aparece na vitrine. Troque se quiser." Mostra se a banca está na vitrine; se não, diz por quê: "Sua banca não aparece na vitrine enquanto o cadastro estiver suspenso." ou "Cadastre um produto para sua banca aparecer na vitrine." |
| **T-F5 Meus produtos** | Lista com nome, categoria, preço informativo e, à direita, o controle de disponibilidade de **um toque** (≥ 48 px, texto "Disponível" ou "Indisponível" e ícone). Selo da fila em cada produto. Botão "Novo produto" na metade inferior. Estado vazio: "Nenhum produto cadastrado" com o botão de novo. Sem rede, a lista vem do aparelho e continua alternável |
| **T-F6 Produto** | Nome, categoria (lista das ativas), descrição curta, preço informativo (ex.: "R$ 15,00/kg"), "Salvar". Na edição, "Remover produto" com confirmação |
| **T-A7 Categorias** | Lista na ordem com o número de produtos ativos. Criar, renomear e remover. Remover categoria em uso mostra: "Esta categoria tem N produtos. Peça aos feirantes para trocar a categoria desses produtos antes de remover." |

**[Premissa]** O botão "Falar no WhatsApp" entra na S3 porque a US-25 o pede na página da banca. A mensagem inicial com o nome da banca (US-35) e o restante do contato chegam na S4.

### 7.3 Componentes novos em `shared/ui`
Selo de disponibilidade, selo da fila (pendente, enviado, falhou), controle de alternância de um toque, faixa de conexão e carimbo "Atualizado em".

---

## 8. Segurança e LGPD

- `SegurancaConfig` libera, uma a uma, as quatro leituras públicas novas e `GET /public/saude`. O resto segue negado por padrão.
- A vitrine só expõe campos da banca e dos produtos. Nome e telefone do associado não aparecem em rota pública.
- **Ponto de atenção:** pela D-2, a banca nasce com o **nome do associado**, e esse nome fica público quando a banca ganha o primeiro produto. Por isso a T-F4 avisa na primeira abertura.
- O WhatsApp comercial só é público porque o feirante o preencheu.
- Logs não registram o termo buscado junto do IP nem o WhatsApp comercial completo.

---

## 9. Critérios de aceite e onde são provados

| # | Critério (passos verificáveis) | Backend | Frontend e E2E |
|---|---|---|---|
| 1 | O feirante abre "Minha banca" (a banca nasce com o nome dele), troca o nome, cadastra "Tomate italiano" e "Maçã" (Hortifrúti). Sem login, buscar "tomate" e "TOMATE" encontra o tomate, buscar "maca" encontra a maçã, e buscar pelo nome da banca a encontra | `BancaIT`, `ProdutoIT`, `BuscaPublicaIT`, teste de normalização | `banca-e-produtos.spec.ts`, `vitrine.spec.ts` |
| 2 | Um toque em "Disponível" vira "Indisponível". Com a rede desligada, o selo "Pendente de envio" aparece; ao religar, vira "Enviado" e a página pública mostra "Indisponível" | `DisponibilidadeIT` (repetir o mesmo valor não muda nada) | spec da fila (espera crescente, FIFO, 4xx, 401), `disponibilidade-offline.spec.ts` |
| 3 | Visitar a vitrine e uma banca, desligar a rede e recarregar: as duas abrem com "Atualizado em dd/mm hh:mm". Uma banca nunca visitada mostra "Sem conexão. Tente novamente." | `VitrineCacheIT` (ETag, 304, `Cache-Control`) | `vitrine-offline.spec.ts` |
| 4 | A Diretoria suspende o associado: a banca some da lista e da busca, e `/bancas/{id}` mostra "Banca não encontrada". Reativar a traz de volta | `VisibilidadeVitrineIT` | `suspensao-vitrine.spec.ts` |
| 5 | Com uma ação pendente, "Sair" pergunta antes; ao confirmar, o IndexedDB do app fica sem banca, produtos e fila | | spec do armazenamento, `sair-limpa.spec.ts` |
| 6 | LCP da vitrine com 20 bancas em Slow 4G ≤ 3 s; JS inicial ≤ 300 KB comprimido | | Checagem de JS já existente na CI; medição da seção 10 |
| 7 | Categoria: criar, renomear e remover; remover em uso dá a mensagem de mover os produtos; categoria desativada some do cadastro de produto e da vitrine | `CategoriaAdminIT` | `categorias.spec.ts` |
| 8 | Feirante não altera produto de outra banca (404). Produto repetido na mesma banca é recusado | `ProdutoIT` | |
| 9 | 121ª leitura pública no mesmo minuto devolve 429; `/public/saude` não conta | `LimitePublicoIT` | |
| 10 | Todas as telas novas cabem em 360 px e passam no teste de contraste e de alvo de toque | | `semRolagemLateral` nos E2E, `tokens-ux.spec.ts` e `acessibilidade.spec.ts` |

---

## 10. Medição de desempenho

- **JS inicial:** a CI já falha acima de 300 KB comprimido (S1). A S3 mantém a vitrine em rota sob demanda e registra o tamanho no PR.
- **[Premissa] LCP:** um script Playwright na pasta `e2e/` abre a vitrine com 20 bancas cadastradas, em celular emulado, com a rede limitada ao perfil Slow 4G do Lighthouse (150 ms de latência, 1,6 Mbps de download, 750 Kbps de upload) e CPU 4 vezes mais lenta, e lê o LCP do navegador. Roda na CI como **etapa informativa**, que não bloqueia o merge, porque o tempo de máquina da CI varia. O número entra no PR e no fechamento deste documento.

---

## 11. Escolhas e perguntas

### 11.1 Onde o plano não decidia (todas marcadas como [Premissa] acima)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Banca só aparece com pelo menos um produto ativo; sem isso, 404 também no link direto | Mostrar banca vazia |
| P-2 | Banca de associado sem box aparece, sem a linha de box | Esconder até ter box |
| P-3 | Feirante **suspenso** continua editando banca e produtos, com o aviso de que a banca está oculta. **Confirmada pelo usuário em 11/12** | Bloquear a edição (RN-STA fala em "consultar") |
| P-4 | Busca "contém", sem tolerância a erro de digitação, só nos nomes | Busca por semelhança (trigram) ou também nas descrições |
| P-5 | Só alternar disponibilidade vai para a fila; banca e produto exigem internet para salvar | Pôr cadastro de produto na fila (exigiria chave de idempotência, ADR-5) |
| P-6 | Remover categoria é desativar; recriar com o mesmo nome reativa | Apagar de fato quando nenhum produto, nem removido, a usa |
| P-7 | Produto com nome repetido na mesma banca é recusado | Permitir repetido |
| P-8 | Botão "Falar no WhatsApp" já na S3, sem mensagem inicial | Deixar o botão todo para a S4 |
| P-9 | Feirante continua entrando pela carteirinha, com barra inferior para Produtos e Minha banca | Entrar direto em "Meus produtos" |
| P-10 | Carimbo "Atualizado em" pelo cabeçalho `Date` da resposta | Campo `geradoEm` no corpo |
| P-11 | LCP medido em etapa informativa da CI | Etapa que bloqueia o merge |
| P-12 | Sair com ações pendentes pergunta antes e descarta | Bloquear a saída até enviar |
| P-13 | Escolhas de código: a fila não gasta tentativa enquanto o app sabe que está sem rede, e espera a rede voltar | Contar tentativa mesmo sem rede |
| P-14 | Escolhas de código: resposta 504 conta como "sem conexão", porque é o que o Service Worker devolve quando a rede cai e não há cópia | Tratar 504 como erro do servidor |
| P-15 | Escolhas de código: a dica do nome na primeira abertura vem da coluna `banca.revisada` (falsa até o primeiro salvamento) | Comparar o nome da banca com o do associado |
| P-16 | Escolhas de código: o feirante inadimplente vê "Sua banca não aparece na vitrine enquanto houver pendência com a associação. Fale com a Diretoria." A inadimplência automática só chega na S7 | Mesma mensagem da suspensão |

### 11.2 Pergunta aberta que a S3 toca
- **Q-2 (WhatsApp comercial vazio ou com o telefone do associado):** a S3 é onde a banca nasce, então é aqui que o padrão começa a valer. **A S3 cria a banca com o WhatsApp vazio**, que é o padrão da Arquitetura (nulo) e não publica o telefone pessoal sem o feirante escolher. Se a resposta for "preenchido com o telefone do associado", a mudança é uma linha na criação da banca, e as bancas já criadas ficam como estão. A pergunta continua aberta e trava a S4.

### 11.3 Riscos
- **Cache do Service Worker e "Atualizado em":** o comportamento do cabeçalho `Date` com o Service Worker do Angular será confirmado no primeiro teste offline. Se não servir, troca-se para o campo no corpo (P-10), sem mudar telas.
- **Fila sem Background Sync:** a fila só envia com o app aberto (Arquitetura 5.3, regra 6). A faixa e o selo deixam claro o que está pendente.
- **E2E com rede desligada:** usa o modo offline do Playwright, que corta a rede do navegador sem desligar o servidor.
