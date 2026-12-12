# Plano Detalhado da Fatia F2-S3 — Plataforma de arquivos e fotos de produto e banca

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S3, DF-5, DF-7, R-F2-5), `docs/prd.md` v2.0 (US-43, US-44, RN-ARQ-01 a 08, RNF-SEG-09 e 10), `docs/architecture.md` v2.0 (princípio 4, tabela `arquivo`, AR-10, ADR-16), `docs/s3-banca-e-vitrine.md` |
| Código lido | `main` em `cf38185`: `Banca`, `Produto`, `BancaService`, `BancaController`, `ProdutoController`, `CatalogoPublico`, `CatalogoPublicoJdbc`, `VitrineService`, `VitrineController`, `CabecalhosPublicosConfig`, `SegurancaConfig`, `LimitePorIpFilter`, `FeiraProperties`, `ReservaClienteService`, `ArquiteturaTest`, `MigracaoIT`, `IntegracaoBase`; no frontend `api.service.ts`, `auth.interceptor.ts`, `erro-api.ts`, `produto.ts`, `minha-banca.ts`, `vitrine.ts`, `banca-publica.ts`, `ngsw-config.json`; `frontend/nginx.conf`, `deploy/Caddyfile`, `deploy/testes/backup-restore.sh` |
| Decisões aplicadas | **DF-5 (a)**: arquivos no PostgreSQL, em tabela própria. **DF-7**: foto fora da fila de escrita. **ADR-16** (substitui o ADR-12 "zero upload") |
| Estado | **Na `main`** (`0bbdc6d`, `edde4f3`), como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-9) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante abre um produto já salvo e toca em **"Escolher foto"**. O celular oferece a câmera ou a galeria. A foto aparece em prévia, já reduzida no próprio celular, e ele toca em **"Salvar foto"**. Se a rede cair, a tela diz **"Foto não enviada."** com o botão **"Tentar de novo"**, e a foto antiga (se havia) continua. Ele pode **"Remover foto"**. Em "Minha banca" acontece o mesmo com a foto da banca.

O cliente vê a foto pequena do produto na lista de produtos da vitrine, a foto pequena da banca no cartão da banca, e na página da banca a foto da banca em cima e as fotos dos produtos um pouco maiores. As imagens carregam só quando aparecem na tela, então a vitrine continua rápida no 4G.

### 1.2 Histórias

| História | Na F2-S3 |
|---|---|
| US-43 Foto do produto | Completa |
| US-44 Foto da banca | Completa |

### 1.3 Pronto quando (plano da Fase 2, com o recorte detalhado na seção 9)
1. Uma foto de 5 MB do celular chega ao servidor com menos de 300 KB, e a foto servida não tem localização.
2. Um arquivo que não é imagem (ou renomeado para `.jpg`) é recusado com mensagem simples.
3. Com a rede caindo, a tela mostra "Foto não enviada. Tentar de novo" e nunca "salvo" sem confirmação (INV-10).
4. A vitrine com 50 produtos com foto mantém o LCP ≤ 3 s e o JS inicial no orçamento.
5. O feirante não troca a foto de produto de outra banca (INV-4).
6. O backup com fotos é restaurado num ambiente limpo e as fotos aparecem.

### 1.4 Fora da F2-S3 (não construir agora)
- **Comprovante** (F2-S4), **foto do associado** (F2-S5), **PDF do comunicado** (F2-S6), **planta** (F2-S11). A tabela já aceita essas finalidades, mas nenhum código as usa.
- **Mais de uma foto** por produto ou banca (RN-ARQ-05).
- **Recortar, girar ou editar** a foto no aparelho (C-7).
- **Foto na fila de escrita** ou guardada no aparelho sem rede (DF-7).
- **Foto no cartaz** da banca (F2-S2 continua igual).
- **Pasta no servidor ou armazenamento externo** (DF-5 decidida).

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S3 |
|---|---|---|
| `db/migration` | `V1` a `V6` | **`V7__arquivos_e_fotos.sql`**: tabela `arquivo`, `produto.foto_arquivo_id` e `banca.foto_arquivo_id` |
| Módulos do backend | Sem arquivos | Módulo **`arquivo`** (`api` e `service`), que não depende de nenhum módulo de domínio. `feirante` e `vitrine` usam só `arquivo.api` |
| Módulo `feirante` | Banca e produtos | Envia, troca, remove e lê a foto do produto e da banca do próprio feirante. Remover o produto apaga a foto dele |
| `CatalogoPublico` | Sem foto | Registros públicos ganham `fotoId`; consulta nova diz se uma foto é pública agora |
| Módulo `vitrine` | Listas e página da banca | Entrega as fotos públicas em `/api/v1/public/imagens/{id}` e `/{id}/miniatura` |
| Segurança e limites | Leituras públicas 120/min por IP | Fotos públicas liberadas sem login, com limite próprio por IP (C-8) |
| Proxy (`Caddyfile`) e `nginx.conf` | Sem limite de corpo explícito | Limite explícito de 1 MB nas rotas de envio de foto |
| Telas | Sem foto | Produto (T-F6) e "Minha banca" (T-F4) com o campo de foto; vitrine e página da banca com as imagens |
| Service worker | Guarda as leituras públicas | Guarda também as imagens públicas (até 1 dia, 200 imagens) |
| Backup | `pg_dump` | **Sem mudança nos scripts** (DF-5). O teste de backup e restauração passa a enviar uma foto antes e conferir depois |
| `verificar.sh` | Saúde e LGPD | Mostra o tamanho da tabela de arquivos (R-F2-5) |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Banco:** V7 | `MigracaoIT` (7 migrations, tabela e constraints) |
| 2 | **Módulo `arquivo`:** regravação da imagem e guarda | `RegravadorDeImagemTest`; `FotoIT` |
| 3 | **Feirante:** endpoints de foto do produto e da banca | `FotoIT` |
| 4 | **Vitrine:** entrega pública, cabeçalhos de cache, limite por IP | `FotoIT`, `LimitePorIpFilterTest` |
| 5 | **Arquitetura:** `arquivo` sem dependência de domínio; os outros só pela `api` | `ArquiteturaTest` |
| 6 | **Frontend:** redução no aparelho, campo de foto, telas | Specs |
| 7 | **E2E** e **backup com foto** | `foto.spec.ts`; job `operacao` |
| 8 | **Documentação** (seção 11) | Revisão por leitura |
| 9 | **Suítes completas e orçamento do JS inicial** | CI da `main` verde |

---

## 3. Banco de dados (`V7__arquivos_e_fotos.sql`)

| Tabela | Colunas | Constraints |
|---|---|---|
| `arquivo` | `id` uuid PK (gerado no servidor, não sequencial) · `finalidade` · `tipo_conteudo` · `tamanho_bytes` · `sha256` (64 hex) · `conteudo` bytea · `miniatura` bytea null · `enviado_por_usuario_id` FK `usuario` · `criado_em` | `CHECK finalidade IN ('FOTO_PRODUTO','FOTO_BANCA','FOTO_ASSOCIADO','COMPROVANTE','DOCUMENTO_MURAL','PLANTA')` · `CHECK tipo_conteudo IN ('image/jpeg','application/pdf')` · `CHECK tamanho_bytes = octet_length(conteudo)` · imagem até 1 MB, PDF até 5 MB · miniatura só em imagem |
| `produto` | `foto_arquivo_id` uuid null FK `arquivo` | índice único parcial (um arquivo serve a um produto só) |
| `banca` | `foto_arquivo_id` uuid null FK `arquivo` | índice único parcial |

Cada foto guarda duas versões: a **grande** (`conteudo`, lado maior até 1280 px) e a **miniatura** (lado maior até 320 px), as duas em JPEG e regravadas no servidor (C-3). **Trocar** grava um arquivo novo e apaga o antigo na mesma transação; **remover** limpa a referência e apaga o arquivo. Um id novo a cada troca deixa o cache do navegador seguro.

---

## 4. Backend

### 4.1 Módulo `arquivo`

| Peça | O que faz |
|---|---|
| `arquivo.api.Arquivos` | `guardarFoto(finalidade, bytes, usuarioId)` devolve o id; `imagem(id, tamanho)` devolve a versão grande ou a miniatura; `apagar(id)` |
| `arquivo.api.Finalidade` | `FOTO_PRODUTO` e `FOTO_BANCA` (as outras entram com as fatias delas) |
| `arquivo.api.FotoInvalidaException` | Foto que não é imagem, imagem estragada ou grande demais |
| `arquivo.service.RegravadorDeImagem` | Aceita só JPEG e PNG pela assinatura do conteúdo (não pelo nome nem pelo tipo informado). Lê as dimensões antes de abrir a imagem e recusa lado maior que 6000 px ou mais de 24 milhões de pixels. Desenha a imagem num fundo branco, em RGB, e grava de novo em JPEG. A gravação nova **não leva nenhum metadado** (localização, aparelho, data) |
| `arquivo.service.ArquivosJdbc` | Grava e lê na tabela `arquivo` |

Quem é dono do arquivo decide quem pode vê-lo: o módulo `arquivo` não sabe de banca nem de vitrine.

### 4.2 Feirante (dono da banca)
- `FotoController` (novo, `feirante.web`) com os endpoints da seção 5. O corpo da requisição é a própria imagem (`Content-Type: image/jpeg` ou `image/png`), lido com limite de 1 MB: o servidor para de ler ao passar do limite.
- `BancaService` ganha `colocarFotoDoProduto`, `removerFotoDoProduto`, `colocarFotoDaBanca`, `removerFotoDaBanca` e as leituras da foto. Produto de outra banca responde 404, como já acontece nos outros endpoints de produto (INV-4). Produto removido (inativo) também responde 404.
- `removerProduto` passa a apagar a foto do produto, na mesma transação.
- `ProdutoResposta` e `BancaResposta` ganham `fotoId`.

### 4.3 Vitrine (entrega pública)
- `ImagemController` (novo, `vitrine.web`): `GET /api/v1/public/imagens/{id}` (grande) e `/{id}/miniatura`. Só entrega se a foto é de uma banca **visível** na vitrine ou de um produto **ativo** de uma banca visível (RN-ARQ-04, RN-STA-05). Caso contrário, 404 "Foto não encontrada.", sem dizer se o id existe.
- `CatalogoPublico.fotoPublica(id)` (novo) faz essa consulta; os registros públicos (`BancaPublica`, `BancaDetalhada`, `ProdutoDaBanca`, `ProdutoPublico`) ganham `fotoId`.
- `CachePublicoFilter`: imagens com `Cache-Control: public, max-age=86400` (C-4) e ETag (o filtro de ETag já existente).
- `SegurancaConfig`: as duas rotas liberadas sem login, só `GET`.
- `LimitePorIpFilter`: regra nova `IMAGEM` (600 por minuto por IP, `FEIRA_LIMITE_IMAGEM_POR_MINUTO`), e as imagens saem da regra `LEITURA_PUBLICA` para não gastar o limite das listas (C-8).

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `PUT /feirante/produtos/{id}/foto` | FEIRANTE | Corpo: a imagem. `200` com o produto (`fotoId` novo). `400 FOTO_INVALIDA` se não é foto; `413 FOTO_GRANDE_DEMAIS` acima de 1 MB; `404` produto de outra banca ou removido |
| `DELETE /feirante/produtos/{id}/foto` | FEIRANTE | `200` com o produto (`fotoId` nulo). Sem foto também responde 200 |
| `GET /feirante/produtos/{id}/foto` | FEIRANTE | `200 image/jpeg` (miniatura), `404` sem foto. Para a prévia, já que a banca pode estar fora da vitrine |
| `PUT`, `DELETE`, `GET /feirante/banca/foto` | FEIRANTE | O mesmo para a foto da banca, devolvendo a banca. O `GET` devolve a grande |
| `GET /public/imagens/{id}` | público | `200 image/jpeg`, `Cache-Control: public, max-age=86400`, ETag. `404` se não é pública agora |
| `GET /public/imagens/{id}/miniatura` | público | O mesmo, com a miniatura |
| `GET /public/vitrine/...`, `GET /public/bancas/{id}` | público | Os itens ganham `fotoId` (nulo sem foto) |

Mensagens: "Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG." (`FOTO_INVALIDA`) e "A foto é grande demais. Escolha outra foto." (`FOTO_GRANDE_DEMAIS`).

---

## 6. Regras

### 6.1 Tamanho e redução
- O aparelho reduz a foto para lado maior de **1280 px** e grava em JPEG, baixando a qualidade aos poucos até ficar **com até 300 KB**. A orientação da câmera é aplicada antes (`createImageBitmap` com `imageOrientation: 'from-image'`), então a foto não chega deitada.
- O servidor aceita **até 1 MB** por envio (C-2) e grava de novo, com qualidade fixa, a grande (até 1280 px) e a miniatura (até 320 px).
- O `nginx` do frontend tem o mesmo limite de 1 MB nas rotas de envio de foto e responde 413 antes de chegar à aplicação. O Caddy, na frente, tem uma trava mais larga, de 2 MB, só como proteção extra: quem dá a resposta 413 é o `nginx`.

### 6.2 O que é foto
Só JPEG e PNG, conferidos pelos primeiros bytes do conteúdo e pela leitura da imagem. Um texto renomeado para `.jpg`, um PDF, um GIF ou uma imagem estragada são recusados com a mesma mensagem simples (C-1). O campo de escolha também pede só imagens (`accept="image/*"`), mas isso não é a proteção.

### 6.3 Sem rede (DF-7)
A foto só sobe com conexão. Falha de rede, tempo esgotado ou erro do servidor mostram **"Foto não enviada."** e **"Tentar de novo"**; a prévia continua na tela até ele tentar de novo ou escolher outra. A foto não vai para a fila de escrita nem fica guardada no aparelho. O texto do produto continua indo pela fila, como hoje. Sem conexão, o botão "Salvar foto" fica desabilitado com a explicação.

### 6.4 Quem vê o quê
- O feirante vê e troca só a foto da própria banca e dos próprios produtos.
- O cliente vê a foto da banca visível e a dos produtos ativos dela, inclusive o produto marcado como "indisponível hoje", que continua aparecendo na vitrine.
- Banca fora da vitrine: as fotos dela respondem 404, como a página dela.

### 6.5 Vitrine rápida
`<img>` com `loading="lazy"`, `decoding="async"`, largura e altura fixas (sem pular a página) e `alt` vazio nas listas (o nome já vem escrito ao lado). Só a foto da banca, no topo da página da banca, tem `alt` com o nome e não é preguiçosa. As listas usam a **miniatura**; só a foto da banca no topo da página dela usa a grande (C-3).

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-F6 Produto (editar) | Seção "Foto do produto": prévia, "Escolher foto", "Salvar foto", "Remover foto", mensagens. Produto novo mostra "Salve o produto para colocar a foto." (C-5) |
| T-F4 Minha banca | Seção "Foto da banca", com o mesmo campo |
| T-C1 Vitrine | Miniatura de 56 px ao lado do produto e da banca, quando houver foto |
| T-C2 Página da banca | Foto da banca no topo (largura da tela, até 240 px de altura) e miniatura de 80 px nos produtos |

O campo de foto é um componente só (`campo-foto`), usado nas duas telas do feirante. A prévia usa `data:` (o `img-src` da CSP já permite), então a CSP **não muda**.

---

## 8. Orçamento de bundle e acessibilidade
- A redução da foto fica no componente do campo, que só é carregado nas telas do feirante. O **JS inicial não deve crescer** além de 2 KB sobre a base de 84,0 KB.
- Os botões do campo têm nome acessível, a mensagem de erro é anunciada (`role="alert"`) e a prévia tem `alt` "Prévia da foto".
- 50 produtos com foto na vitrine: as miniaturas são preguiçosas e pequenas (≈ 15 KB cada); o LCP continua sendo o texto da página.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | Regravação: JPEG com EXIF de localização sai sem EXIF; lado maior ≤ 1280 e miniatura ≤ 320; PNG com transparência vira JPEG com fundo branco | `RegravadorDeImagemTest` |
| 2 | Recusa: texto com nome `.jpg`, GIF, PDF, imagem cortada, dimensão absurda → `FOTO_INVALIDA` | `RegravadorDeImagemTest`, `FotoIT` |
| 3 | Limite: corpo acima de 1 MB → 413 `FOTO_GRANDE_DEMAIS` | `FotoIT` |
| 4 | Produto: colocar, trocar (o arquivo antigo some), remover; remover o produto apaga a foto | `FotoIT` |
| 5 | Banca: colocar, trocar, remover | `FotoIT` |
| 6 | INV-4: produto de outra banca → 404 e a foto dele não muda | `FotoIT` |
| 7 | Acesso: sem token 401; Diretoria 403 nas rotas do feirante; imagem pública sem token | `FotoIT` |
| 8 | Público: banca visível serve a foto com cache de 1 dia e ETag; banca oculta, produto removido e id inexistente → 404; a vitrine e a página da banca trazem `fotoId` | `FotoIT` |
| 9 | Banco: V7 aplicada, constraints de tipo e tamanho | `MigracaoIT` |
| 10 | Arquitetura: `arquivo` não depende de domínio; `feirante` e `vitrine` só usam `arquivo.api` | `ArquiteturaTest` |
| 11 | Redução no aparelho: lado maior ≤ 1280 e tamanho ≤ 300 KB, baixando a qualidade | `reduzir-foto.spec.ts` |
| 12 | Campo de foto: prévia, salvar, erro de rede com "Tentar de novo" e foto antiga mantida, arquivo não-imagem recusado, remover, sem conexão desabilita | `campo-foto.spec.ts` |
| 13 | Telas: produto novo sem campo; produto salvo e "Minha banca" com o campo; vitrine e página da banca com `<img>` preguiçoso só quando há foto | Specs das telas |
| 14 | E2E (celular e computador): foto de ~5 MB com EXIF vira foto servida com menos de 300 KB e sem EXIF; texto renomeado recusado; rede falhando mostra "Foto não enviada." e "Tentar de novo"; a foto aparece na vitrine e na página da banca; 360 px sem rolagem lateral | E2E `foto.spec.ts` |
| 15 | Backup com foto: a foto enviada antes do backup é servida igual depois da restauração | Job `operacao` (`backup-restore.sh`) |
| 16 | JS inicial no orçamento | `npm run build` (`check-bundle`) |
| 17 | Regressão: suítes e E2E existentes verdes | Suítes completas |

O critério 4 do plano (LCP ≤ 3 s com 50 fotos em 4G lento) é coberto pela construção (miniaturas pequenas, preguiçosas, com tamanho fixo) e entra como medida manual no gate de piloto, como as outras medidas de LCP da Fase 1.

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Envio com a imagem no corpo (`PUT`), sem `multipart` | Formulário `multipart/form-data` |
| P-2 | O feirante vê a própria foto por um endereço autenticado, convertida em `data:` na tela, porque a banca pode estar fora da vitrine | Liberar `blob:` na CSP |
| P-3 | Miniatura gravada junto, na mesma linha | Gerar a miniatura a cada pedido |
| P-4 | Id do arquivo em UUID aleatório | Número sequencial |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-9), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Que formatos aceitar | **Só JPEG e PNG**. O próprio aparelho já converte a foto em JPEG antes de enviar |
| **C-2** | Limite de tamanho no servidor (RN-ARQ-02) | **1 MB** por envio. O aparelho manda até 300 KB; o resto é folga para aparelhos que não conseguem reduzir |
| **C-3** | Que tamanho a vitrine mostra | **Miniatura de 320 px** nas listas e nos produtos da página da banca; a grande (1280 px) só no topo da página da banca |
| **C-4** | Quanto tempo o navegador guarda a foto | **1 dia**, e não um ano: a foto de uma banca que sai da vitrine deixa de aparecer no dia seguinte, mesmo em quem já tinha aberto |
| **C-5** | Foto no cadastro do produto novo | **Só depois de salvar o produto**. Evita foto sem produto quando o cadastro cai pela fila sem rede |
| **C-6** | Remover o produto apaga a foto? | **Sim, na hora**, para não guardar arquivo que ninguém vê (R-F2-5) |
| **C-7** | Recortar ou girar a foto | **Não.** Só a orientação da câmera é corrigida |
| **C-8** | Limite de pedidos de imagem por IP | **600 por minuto**, separado do limite das listas (120), porque uma página com 50 produtos pede 50 imagens |
| **C-9** | A foto aparece para produto "indisponível hoje"? | **Sim**, porque o produto continua na vitrine com o aviso |

### 10.3 Riscos
- **R-1, banco crescendo (R-F2-5):** um envio por produto e por banca, a troca apaga o antigo, o produto removido leva a foto junto, e o `verificar.sh` mostra o tamanho da tabela. Revisão da DF-5 acima de 2 GB.
- **R-2, imagem maliciosa:** o servidor só abre JPEG e PNG, confere as dimensões antes de decodificar (contra imagem que explode a memória), grava de novo e nunca devolve o arquivo original.
- **R-3, aparelho antigo sem `createImageBitmap`:** a redução cai para a leitura comum da imagem; se nem isso der, a tela diz que o arquivo não é uma foto e nada é enviado (o servidor confere de novo o que chega).
- **R-4, foto de iPhone (HEIC):** o navegador do iPhone entrega JPEG ao campo de arquivo, e a redução grava JPEG de todo jeito.

---

## 11. Documentação a atualizar com o código
- `docs/prd.md`: RN-ARQ-02 com o limite (1 MB no servidor, 300 KB no aparelho).
- `docs/architecture.md`: tabela `arquivo` fixada, módulo `arquivo`, endpoints, limite por IP, ADR-16 aceito, a menção a "zero upload" corrigida.
- `docs/guia-do-feirante.md`: como colocar, trocar e remover a foto.
- `docs/operacao.md`: limite de envio no proxy, variável `FEIRA_LIMITE_IMAGEM_POR_MINUTO`, tamanho da tabela no `verificar.sh`.
- `docs/gate-de-piloto.md`: foto tirada num celular de verdade, no 4G, e a medida do LCP com fotos.
- `docs/fase-2-plano.md`: F2-S3 detalhada e na `main` (o `docs/roadmap-fases.md` não acompanha as fatias da Fase 2; aponta para o plano).
- `_bmad-output/initiative-sistema-feirante-fase-2`: arquivo do épico das fotos.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código (2026-12-12)

**Estado:** na `main` (`0bbdc6d` código e testes, `edde4f3` documentos), direto na `main` como o usuário pediu para esta fatia.

### 12.1 Números (CI da `main`)
| Medida | Antes (`cf38185`) | Depois |
|---|---|---|
| Testes do backend (`mvn verify`) | 388 | 407, todos passando |
| Testes do frontend (`ng test`) | 411 | 436, todos passando |
| E2E | — | +3 testes em `foto.spec.ts`, nos projetos celular e computador, todos passando; mais 2 telas na auditoria axe (testes de componente) |
| JS inicial (gzip) | 85,4 KB | 85,4 KB (limite da base: 86,0 KB); o campo de foto fica nas rotas do feirante, carregadas sob demanda |
| Job `operacao` | passando | passando, com os itens 8b (envio acima de 1 MB recebe 413) e 8c (fotos no banco) e a foto conferida depois do restore |

O único teste do E2E que falhou foi o da busca da vitrine ("maca" e "Maçã", `vitrine.spec.ts`), que já falhava na `main` antes desta fatia. Rodei o job de novo uma vez: nessa segunda rodada ele passou na nova tentativa no celular, mas o CI marca o job como falho porque não aceita teste instável. A correção está na branch `claude/busca-vitrine-estavel`, pausada a pedido do usuário; esta fatia não mexe nela.

### 12.2 Escolhas conservadoras ainda não revisadas pelo usuário
C-1 a C-9 da seção 10.2 seguem como estão: só JPEG e PNG; envio de até 1 MB por foto (o celular reduz antes); miniatura de 320 px nas listas; cache de um dia; a foto do produto só entra depois de salvar o produto; remover o produto apaga a foto; sem recorte ou giro na tela; 600 imagens por minuto por IP; a foto aparece mesmo em produto indisponível.

### 12.3 Diferenças em relação ao plano
- O critério de LCP com 50 fotos na vitrine fica para o roteiro do gate de piloto (`docs/gate-de-piloto.md`), com celular de verdade.
- A foto não entra na fila sem internet (DF-7): sem rede, a tela avisa "Foto não enviada." e oferece "Tentar de novo".
