# Plano Detalhado da Fatia F2-S2 — O feirante imprime o cartaz da banca com QR Code

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode começar, pode ir direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S2, DF-6), `docs/prd.md` v2.0 (US-42, RN-STA-05, RNF-PWA-04), `docs/architecture.md` v2.0 (AR-10), `docs/ux-tokens.md`, `docs/s3-banca-e-vitrine.md` (página `/bancas/:id`) |
| Código lido | `main` em `1ab2199`: `BancaService`, `BancaController`, `BancaRepository`, `ProdutoRepository`, `DadosDoAssociado`, `DiretorioPublico`, `DiretorioDosAssociados`, `BoxVinculoRepository`, `VitrineService`, `ArquiteturaTest`; no frontend `app.routes.ts`, `guards.ts`, `api.service.ts`, `minha-banca.ts`, `banca-publica.ts`, `lista-associados.ts`, `detalhe-associado.ts`, `diretoria-layout.ts`, `feirante-layout.ts`, `tokens-ux.spec.ts`, `check-bundle.mjs` |
| Decisões aplicadas | Plano da Fase 2 aprovado (PRD D8); **DF-6** (biblioteca pequena de QR no navegador, só na rota do cartaz); **D-3** (tokens de UX) |
| Estado | **Em código direto na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-7) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante abre **"Minha banca"** e toca em **"Cartaz da banca"**. Abre uma folha com o nome da banca, o setor e o box, o QR Code e o endereço curto (por exemplo `feira.exemplo.org.br/bancas/12`). Ele toca em **"Imprimir"** e o celular ou o computador imprime, ou salva em PDF pelo próprio navegador. A folha impressa sai em preto e branco, sem menu e sem botões.

Quem passa pela banca aponta a câmera do celular para o QR e cai na página da banca na vitrine (`/bancas/:id`). Se a banca estiver fora da vitrine (suspensa, com pendência ou sem produto), a página responde "Banca não encontrada", como já acontece hoje (RN-STA-05). O cartaz avisa isso em letra menor, e a tela, antes de imprimir, avisa o feirante quando a banca está fora da vitrine.

A Diretoria abre **"Cartazes das bancas"** na tela de Associados e imprime todos de uma vez, um por folha, ou abre a ficha de um associado e toca em **"Cartaz da banca"** para imprimir só aquele.

### 1.2 Histórias

| História | Na F2-S2 |
|---|---|
| US-42 Cartaz da banca com QR Code | Completa: cartaz do feirante, cartaz de uma banca e de todas pela Diretoria |

### 1.3 Pronto quando (plano da Fase 2, com o recorte detalhado na seção 9)
1. O QR impresso, lido por um celular, abre a página da banca.
2. Banca oculta (suspensa ou fora da tolerância) responde "Banca não encontrada", como hoje (RN-STA-05); o cartaz diz isso em letra pequena.
3. O JS inicial não cresce (orçamento da S9).

### 1.4 Fora da F2-S2 (não construir agora)
- **Foto** da banca ou de produto no cartaz (depende da F2-S3).
- **Logotipo ou nome da associação** no cartaz: o sistema não guarda nenhum dos dois (C-4).
- **Escolher o tamanho** do cartaz (A5, etiqueta, adesivo) ou o texto do cartaz: uma folha A4 em pé, sempre igual (C-5).
- **Contar leituras** do QR (quantas pessoas abriram a banca pelo cartaz): exige um endereço próprio de rastreio e mexe na privacidade do cliente.
- **Encurtador de endereço** ou endereço com nome (`/bancas/banca-da-maria`): o número da banca já é curto e não muda quando o nome muda.
- **Gerar PDF no servidor**: o navegador já salva em PDF (DF-6).
- Qualquer mudança na **vitrine** e na página pública da banca.

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S2 |
|---|---|---|
| `db/migration` | `V1` a `V6` | **Nenhuma migration** |
| Módulo `feirante` | Banca e produtos do feirante | Ganha a leitura do cartaz: `GET /feirante/banca/cartaz` e `GET /admin/cartazes` |
| Módulo `associacao` (API) | `DadosDoAssociado.boxes(id)` devolve só os números | Ganha `boxesComSetor(ids)`: número e setor dos boxes vigentes, sem olhar a visibilidade |
| `package.json` do frontend | Sem biblioteca de QR | **`qrcode-generator`** (MIT, sem dependências), importada só pelo componente do cartaz (DF-6) |
| Rotas | n/a | **`/minha-banca/cartaz`** (feirante) e **`/diretoria/cartazes`** (Diretoria), fora das molduras, para a impressão sair sem menu |
| "Minha banca" (T-F4) | Formulário | Ganha o link "Cartaz da banca" |
| Associados (Diretoria) | Lista | Ganha o link "Cartazes das bancas" |
| Ficha do associado | Dados, box e status | Ganha o link "Cartaz da banca" |
| `styles.css` | Sem regra de impressão | Página A4 com margem, e a faixa de instalação do app escondida na impressão |
| Vitrine, reserva, cobrança, comunicados, contas | n/a | **Não mudam** |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Base.** Ler a `main`, anotar o JS inicial de base (`scripts/bundle-base.json`: 84,0 KB + 2 KB) | Números anotados |
| 2 | **API da associação:** `boxesComSetor(ids)` e a consulta dos vínculos vigentes de vários associados | `CartazIT` (boxes de associado oculto aparecem no cartaz) |
| 3 | **Backend do cartaz:** serviço e dois endpoints no módulo `feirante` | `CartazIT` |
| 4 | **Arquitetura:** `feirante` continua usando só a API da associação | `ArquiteturaTest` verde |
| 5 | **Frontend, base:** tipos e métodos no `ApiService`; função pura do endereço e do QR | `cartaz.spec.ts` |
| 6 | **Frontend, telas:** cartaz do feirante (T-F13), cartazes da Diretoria (T-A14), links nas telas de origem | Specs das telas; `acessibilidade.spec.ts`; `tokens-ux.spec.ts` |
| 7 | **E2E** (seção 9) | Verde contra a stack real, celular e computador |
| 8 | **Documentação** (seção 11) e o resultado neste documento | Revisão por leitura |
| 9 | **Suítes completas e orçamento do JS inicial** | CI da `main` verde |

---

## 3. Banco de dados

**Nenhuma migration.** O cartaz só lê: `banca` (id e nome), `produto` (se há produto ativo), `associado` (visível na vitrine) e `box_vinculo` com `box` e `setor`. A página pública `/bancas/:id` já existe e o id da banca não muda.

---

## 4. Backend

### 4.1 Associação (só a API pública do módulo)

| Peça | O que faz |
|---|---|
| `DadosDoAssociado.boxesComSetor(Collection<Long> associadoIds)` (novo) | `Map<associadoId, List<BoxPublico>>` com número e setor dos boxes **vigentes**, na ordem da feira (setor e número). Quem não tem box fica com lista vazia. Não olha a visibilidade: o cartaz é de quem já está na feira, e a vitrine continua usando `DiretorioPublico.visiveis()` |
| `BoxVinculoRepository.vigentesDosAssociados(ids)` (novo) | A consulta acima, com `join fetch` de box e setor |

### 4.2 Feirante (dono da banca)

| Peça | O que faz |
|---|---|
| `CartazService` (novo, `feirante.service`) | `doFeirante(associadoId)`: garante a banca como "Minha banca" já faz (D-2) e devolve o cartaz. `daDiretoria(associadoId?)`: cartazes das bancas que **já existem**, por nome da banca; com `associadoId`, só a daquele associado (lista vazia se ele nunca abriu "Minha banca") |
| `CartazDaBanca` (registro) | `bancaId`, `nome`, `boxes` (número e setor), `visivelNaVitrine` |
| `CartazController` (novo, `feirante.web`) | `GET /api/v1/feirante/banca/cartaz` (FEIRANTE) e `GET /api/v1/admin/cartazes` (DIRETORIA, já coberto por `/admin/**`) |
| `BancaRepository` | `findAllByOrderByNomeBuscaAscIdAsc()` para a lista da Diretoria |
| `ProdutoRepository` | `bancasComProdutoAtivo(ids)`: ids das bancas com produto ativo, numa consulta só |

`visivelNaVitrine` segue a mesma regra que a vitrine aplica: o associado está visível (`associado.visivel_vitrine`, que já considera suspensão e tolerância) **e** a banca tem produto ativo. É a mesma regra que "Minha banca" já usa para mostrar o motivo.

Nenhuma ação de escrita nova, por isso **nenhuma linha na `auditoria`**. A criação da banca na primeira abertura (D-2) é a mesma de "Minha banca".

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `GET /feirante/banca/cartaz` (novo) | FEIRANTE | `200 { bancaId, nome, boxes: [{ numero, setor }], visivelNaVitrine }`. Cria a banca na primeira chamada, como `GET /feirante/banca` |
| `GET /admin/cartazes` (novo) | DIRETORIA | `200 [{ bancaId, nome, boxes, visivelNaVitrine }]`, por nome da banca. Sem paginação: são no máximo algumas centenas de linhas pequenas |
| `GET /admin/cartazes?associadoId={id}` (novo) | DIRETORIA | A mesma lista, só com a banca daquele associado (vazia se não houver) |

Sem código de erro novo. Feirante em `/admin/cartazes` recebe 403 e a Diretoria em `/feirante/banca/cartaz` recebe 403, pelas regras que já existem. O telefone e o nome do associado **não** saem nesses endpoints: o cartaz só leva o que a página pública da banca já mostra.

---

## 6. Regras

### 6.1 O que vai no cartaz
- **Nome da banca**, em letra grande.
- **Box e setor**, um por linha (`Box 12 · Hortifrúti`). Sem box: a linha não aparece.
- **QR Code** do endereço completo da página da banca: `https://<domínio>/bancas/<id>`.
- **Endereço curto** embaixo do QR, sem o `https://`: `<domínio>/bancas/<id>`, para quem não consegue ler o QR.
- Uma linha de instrução: "Aponte a câmera do celular para ver os produtos e reservar."
- Em letra menor: "Se a banca estiver fora da vitrine, o endereço mostra “Banca não encontrada”." (US-42, RN-STA-05). O tamanho mínimo de texto do app (16 px) continua valendo (INV-7).

### 6.2 Endereço
- O endereço vem do próprio navegador (`location.origin`), ou seja, do domínio por onde a pessoa abriu o sistema [Premissa P-1]. Na produção é o domínio público do Caddy (`FEIRA_DOMINIO`). Por isso o manual pede para imprimir pelo endereço público, e a tela mostra o endereço curto antes de imprimir.
- O id da banca não muda quando o feirante troca o nome, então um cartaz impresso continua valendo.

### 6.3 QR Code
- Gerado **no navegador** com `qrcode-generator`, em modo byte, nível de correção **Q** (aguenta cerca de 25% do desenho sujo ou rasgado), versão escolhida pela biblioteca (C-1).
- Desenhado como **SVG** (um único caminho), sem `innerHTML`, com margem branca de 4 módulos, como pede o padrão do QR.
- Tamanho impresso: 9 cm de lado [Premissa P-2], o que dá leitura com folga a mais de um metro.

### 6.4 Banca fora da vitrine
- O cartaz pode ser impresso mesmo com a banca fora da vitrine (C-3), porque a situação muda (o feirante cadastra um produto, a Diretoria reativa) e o cartaz continua valendo depois.
- Antes de imprimir, a tela avisa: para o feirante, "Sua banca não aparece na vitrine agora. Quem ler o QR vai ver “Banca não encontrada” até ela voltar. O motivo está em Minha banca." (o endpoint devolve só se está na vitrine; o motivo detalhado continua em "Minha banca"); para a Diretoria, "Fora da vitrine agora: quem ler o QR vê “Banca não encontrada”." ao lado de cada banca. O aviso **não** sai na impressão.

### 6.5 Quem vê o quê
- O feirante só abre o cartaz da própria banca (o associado vem do token, Arquitetura 4.1).
- A Diretoria abre o cartaz de qualquer banca que já existe. Associado que nunca abriu "Minha banca" ainda não tem banca e não aparece na lista; a tela diz isso (C-2).

### 6.6 Sem rede
O cartaz é **só online**, como as telas da Diretoria (C-6). Sem conexão: "Sem conexão. Tente novamente." e o botão "Tentar de novo". Nada é guardado no aparelho.

---

## 7. Interface

Mesmos tokens de `docs/ux-tokens.md`, alvos de 48 px, texto de pelo menos 16 px. As duas telas cabem em 360 px.

### 7.1 T-F13 Cartaz da banca (feirante, `/minha-banca/cartaz`)
- No alto, fora da impressão: link "Voltar para Minha banca", o botão **"Imprimir"** e, se a banca estiver fora da vitrine, a faixa de alerta com o motivo.
- Embaixo, o cartaz como vai sair no papel.
- "Imprimir" abre o diálogo de impressão do navegador (`window.print()`), onde o feirante também escolhe "Salvar como PDF".

### 7.2 T-A14 Cartazes das bancas (Diretoria, `/diretoria/cartazes`)
- Aberta pela lista de Associados ("Cartazes das bancas"): título "Cartazes das bancas", quantidade ("12 cartazes, um por folha"), a explicação de quem ainda não tem banca, o botão **"Imprimir"** e os cartazes, um embaixo do outro, cada um com o aviso de fora da vitrine quando for o caso.
- Aberta pela ficha (`?associado=<id>`): título "Cartaz da banca", só aquele cartaz. Se o associado ainda não tem banca: "Este associado ainda não abriu “Minha banca” no app. O cartaz aparece depois disso."
- Link "Voltar" para a tela de origem.
- Com a troca de senha pendente (F2-S1), a rota leva para "Minha conta", como as outras telas da Diretoria.

### 7.3 Impressão
- `@page { size: A4 portrait; margin: 12mm }`; um cartaz por folha (`break-after: page`); preto sobre branco; nada de menu, botão, faixa de conexão ou faixa de instalação do app.
- As rotas do cartaz ficam **fora** das molduras do feirante e da Diretoria, para a barra inferior e o menu não aparecerem nem na tela de impressão.

---

## 8. Orçamento de bundle e acessibilidade

- As duas telas são rotas carregadas sob demanda, e a biblioteca de QR só é importada pelo componente do cartaz. O **JS inicial não deve crescer** (variação ≤ 2 KB sobre a base de 84,0 KB) e nenhum chunk novo entra no carregamento inicial. A biblioteca tem cerca de 11 KB comprimida; o pedaço do cartaz deve ficar perto do limite informativo de chunk novo (6 KB) ou acima dele, o que não bloqueia o build e fica anotado no resultado.
- O QR tem nome acessível ("QR Code da página da banca") e o endereço curto vem escrito ao lado, para quem não enxerga o desenho.
- `acessibilidade.spec.ts` (jsdom) e o E2E de axe passam a incluir T-F13 e T-A14.

---

## 9. Critérios de aceite e onde são provados

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | **Feirante:** o cartaz traz o id e o nome da banca, os boxes com setor na ordem da feira e `visivelNaVitrine`; cria a banca na primeira chamada, uma vez só | `CartazIT` |
| 2 | **Fora da vitrine:** sem produto, suspenso e inadimplente fora da tolerância vêm com `visivelNaVitrine = false`, e os boxes continuam aparecendo | `CartazIT` |
| 3 | **Diretoria, todas:** só bancas que existem, por nome; sem telefone nem nome do associado na resposta | `CartazIT` |
| 4 | **Diretoria, uma:** `?associadoId` devolve só a banca dele; associado sem banca devolve lista vazia | `CartazIT` |
| 5 | **Acesso:** feirante em `/admin/cartazes` 403; Diretoria em `/feirante/banca/cartaz` 403; sem token 401 | `CartazIT` |
| 6 | **Arquitetura:** `feirante` usa só a API da associação | `ArquiteturaTest` |
| 7 | **Endereço e QR:** o endereço completo e o curto saem do `origin` e do id; o QR gerado tem a quantidade de módulos esperada, margem de 4 e um caminho SVG não vazio | `cartaz.spec.ts` |
| 8 | **T-F13:** mostra nome, box e setor, endereço curto e o QR; faixa de fora da vitrine (o motivo fica em "Minha banca"); "Imprimir" chama a impressão; sem conexão mostra a mensagem e "Tentar de novo" | `cartaz-feirante.spec.ts` |
| 9 | **T-A14:** lista todos com a contagem; aviso por banca fora da vitrine; com `?associado` mostra só aquele; associado sem banca mostra a explicação | `cartazes-diretoria.spec.ts` |
| 10 | **Acessibilidade:** as telas novas passam no axe, em 360 px | `acessibilidade.spec.ts`, E2E axe |
| 11 | **E2E, feirante (celular e computador):** o feirante com produto abre "Minha banca", toca em "Cartaz da banca", vê o nome e o endereço curto; abrir o endereço do QR mostra a página da banca com o mesmo nome; a página cabe em 360 px | E2E `cartaz.spec.ts` |
| 12 | **E2E, impressão:** com a mídia de impressão, o botão "Imprimir" e os avisos somem e o cartaz continua visível | E2E `cartaz.spec.ts` |
| 13 | **E2E, Diretoria:** "Cartazes das bancas" mostra o cartaz da banca criada no teste; pela ficha, só aquele | E2E `cartaz.spec.ts` |
| 14 | **JS inicial** sem crescer além de 2 KB e sem chunk novo no carregamento inicial | `npm run build` (com `check-bundle`) |
| 15 | **Regressão:** suítes e E2E existentes seguem verdes | Suítes completas |

O critério 1 do plano ("o QR impresso, lido por um celular, abre a página da banca") é provado em partes: o E2E prova que o endereço do QR abre a página certa, e o teste de unidade prova que o QR é gerado a partir desse endereço. A leitura com um celular de verdade, numa folha impressa, entra no roteiro do gate de piloto (`docs/gate-de-piloto.md`).

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Endereço do QR tirado do domínio por onde a pessoa abriu o sistema | Variável de ambiente com o domínio público, lida pelo frontend |
| P-2 | QR com 9 cm de lado na folha A4 | Tamanho configurável |
| P-3 | Lista da Diretoria por nome da banca | Por setor e box |
| P-4 | Rotas do cartaz fora das molduras (sem menu nem barra inferior) | Dentro da moldura, escondendo o menu só na impressão |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-7), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Nível de correção do QR | **Q (25%)**, porque o cartaz fica ao ar livre e pode sujar ou molhar. O QR fica um pouco mais denso que no nível M, sem prejuízo no tamanho de 9 cm |
| **C-2** | A Diretoria imprime cartaz de quem ainda não abriu "Minha banca"? | **Não.** Só bancas que já existem; a tela explica. Criar a banca pela Diretoria mudaria a regra D-2 (a banca nasce quando o feirante abre) |
| **C-3** | Imprimir com a banca fora da vitrine | **Sim, com aviso na tela** (não no papel), porque a situação costuma mudar logo e o cartaz continua valendo |
| **C-4** | Nome ou logotipo da associação no cartaz | **Não.** O sistema não guarda nenhum dos dois; entra se a associação pedir |
| **C-5** | Tamanhos e modelos de cartaz | **Um modelo só, A4 em pé**, preto e branco |
| **C-6** | Cartaz sem internet | **Não.** Só online, sem guardar nada no aparelho |
| **C-7** | Onde a Diretoria encontra os cartazes | **Link na tela de Associados e na ficha**, sem item novo no menu, que já tem 7 itens |

### 10.3 Riscos
- **R-1, endereço errado no QR:** se alguém imprimir abrindo o sistema por um endereço interno (IP da rede, `localhost`), o QR leva a esse endereço. Mitigação: a tela mostra o endereço curto antes de imprimir, e o manual pede para imprimir pelo endereço público.
- **R-2, dependência nova:** `qrcode-generator` é pequena, MIT, sem dependências e muito usada. Fica fora do JS inicial.
- **R-3, cartaz de banca oculta:** quem lê o QR vê "Banca não encontrada". Mitigação: aviso na tela antes de imprimir e a linha em letra menor no cartaz.

---

## 11. Documentação a atualizar com o código
- `docs/guia-do-feirante.md`: como imprimir o cartaz da banca.
- `docs/manual-diretoria.md`: cartazes das bancas, imprimir pelo endereço público.
- `docs/gate-de-piloto.md`: ler o QR de um cartaz impresso com um celular de verdade.
- `docs/architecture.md`: endpoints de leitura do cartaz e a biblioteca de QR no frontend.
- `docs/fase-2-plano.md` e `docs/roadmap-fases.md`: F2-S2 na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: arquivo do épico `epic-cartaz-qr-code`.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código (2026-12-12)

**Estado:** na `main` (`294c712` código e testes, `5418ea4` documentos), direto na `main` como o usuário pediu para esta fatia.

### 12.1 Números (CI da `main`)
| Medida | Antes (`1ab2199`) | Depois |
|---|---|---|
| Testes do backend (`mvn verify`) | 383 | 388, todos passando |
| Testes do frontend (`ng test`) | 394 | 411, todos passando |
| E2E | — | +3 testes em `cartaz.spec.ts`, nos projetos celular e computador, todos passando; mais 2 rotas na auditoria axe |
| JS inicial (gzip) | 85,3 KB | 85,4 KB (limite da base: 86,0 KB); o QR fica num pedaço sob demanda de cerca de 8 KB |

O único teste do E2E que falhou foi o da busca da vitrine ("maca" e "Maçã", `vitrine.spec.ts`), que já falhava na `main` antes desta fatia (`1ab2199`). A correção está na branch `claude/busca-vitrine-estavel`, pausada a pedido do usuário; esta fatia não mexe nela.

### 12.2 Diferenças em relação ao plano
- O aviso de banca fora da vitrine na tela do feirante é genérico e aponta para "Minha banca", onde o motivo já aparece (seção 6.4); o endpoint do cartaz só diz se a banca está na vitrine.
- A leitura do QR impresso com um celular de verdade fica no roteiro do gate de piloto (`docs/gate-de-piloto.md`).
