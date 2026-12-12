# Plano Detalhado da Fatia F2-S5 — Foto na carteirinha

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S5, DF-8, seção 4.3 V9), `docs/prd.md` v2.0 (US-06, US-07, RN-ARQ-01 a 05, RN-ARQ-07), `docs/architecture.md` v2.0 (tabela `arquivo`, seção LGPD "Foto do associado", ADR-6), `docs/f2-s3-fotos-de-produto-e-banca.md` (módulo `arquivo`, campo de foto), `docs/f2-s4-comprovante-no-informar-pagamento.md` (arquivo privado com `no-store`), `docs/s9-pendencias-e-operacao.md` (carteirinha sem rede, US-37) |
| Código lido | `main` em `531aa08`: `Associado`, `AssociadoService`, `AssociadoAdminController`, `CarteirinhaController`, `arquivo.api.*`, `ArquivosJdbc`, `FotoController`, `ComprovanteController`, `Comprovantes`, `VitrineService.imagem`, `SegurancaConfig`, `ArquiteturaTest`, `MigracaoIT`, `InvariantesDeRotinasIT`, `deploy/verificar-lgpd.sql`, `frontend/nginx.conf`, `deploy/Caddyfile`; no frontend `api.service.ts`, `campo-foto.ts`, `carteirinha.ts`, `detalhe-associado.ts`, `armazenamento-local.ts`, `fila-de-envio.ts`, `ngsw-config.json` |
| Decisões aplicadas | **DF-8**: só a Diretoria põe, troca e remove a foto, na ficha do associado; a foto nunca é pública. **DF-7**: o envio fica fora da fila de escrita. **DF-5 (a)**: arquivo no PostgreSQL, na tabela `arquivo` da F2-S3. **ADR-6**: no aparelho, a foto fica no IndexedDB e é apagada ao sair do app |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-10) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
Na ficha do associado (T-A4), a Diretoria vê a seção **"Foto do associado"**, com o aviso de privacidade. Toca em **"Tirar ou escolher foto"**: no celular, o próprio aparelho oferece a câmera ou a galeria. A foto é reduzida no aparelho, aparece a prévia e a Diretoria toca em **"Salvar foto"**. Aparece **"Foto salva."**. Pode trocar a foto a qualquer momento ou tocar em **"Remover foto"**.

O feirante abre a **Carteirinha** com rede e vê a foto ao lado do nome e do telefone. O app guarda a foto no aparelho junto com a carteirinha. Sem rede, a carteirinha guardada aparece com a foto e com **"Atualizado em"**. Ao tocar em **Sair**, a foto é apagada do aparelho com o resto dos dados do feirante. Se a Diretoria trocar a foto, a nova aparece na próxima vez que o feirante abrir a carteirinha com rede.

### 1.2 Histórias

| História | Na F2-S5 |
|---|---|
| US-07 Foto na carteirinha (reativada) | Completa |
| US-06 Carteirinha digital | Ganha a foto; o resto não muda |
| US-37 Carteirinha sem rede (S9) | A foto também fica no aparelho |

### 1.3 Pronto quando (plano da Fase 2)
1. A foto não aparece em nenhum endereço público nem na vitrine.
2. Sem rede, a carteirinha mostra a foto guardada no aparelho; ao sair do app, a foto é apagada do aparelho (ADR-6).
3. Trocar a foto vale na próxima abertura da carteirinha com rede.

### 1.4 Fora da F2-S5 (não construir agora)
- **O feirante trocar a própria foto** ou pedir a troca pelo app (DF-8, RN-ARQ-05).
- **Foto no formulário de cadastro** (C-1): a foto entra na ficha, logo depois de cadastrar.
- **Foto na lista de associados, no cartaz ou na vitrine** (C-6).
- **Recorte ou enquadramento** da foto na tela. A Diretoria tira a foto já enquadrada.
- **Apagar a foto sozinha** por prazo: o sistema não tem desligamento de associado (DF-8).
- **Reconhecimento facial** ou qualquer leitura automática da foto.

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S5 |
|---|---|---|
| `db/migration` | `V1` a `V8` | **`V9__foto_do_associado.sql`**: `associado.foto_arquivo_id` (FK para `arquivo`) e índice único parcial |
| Módulo `arquivo` | Finalidades `FOTO_PRODUTO`, `FOTO_BANCA`, `COMPROVANTE` | Passa a usar `FOTO_ASSOCIADO` (já prevista no `CHECK` da V7), com grande e miniatura |
| Módulo `associacao` | Sem foto | A Diretoria põe, troca, remove e vê a foto; o feirante vê a própria pela carteirinha; auditoria registra quem pôs e quem removeu |
| Respostas | Ficha e carteirinha sem foto | `fotoId` (omitido sem foto) na ficha da Diretoria e na carteirinha do feirante |
| Proxy e `nginx` | Limite de 1 MB nas rotas de foto e de comprovante | A rota da foto do associado entra no mesmo limite |
| `verificar-lgpd.sql` | Reservas e comprovantes | Mais uma invariante: foto de associado sem associado |
| Tela T-A4 Ficha | Dados, status, cobrança, boxes, histórico | Seção nova "Foto do associado", com o aviso de privacidade, entre "Dados" e "Status" |
| Tela T-F3 Carteirinha | Nome, telefone, status e boxes | Foto ao lado do nome e do telefone; guardada no aparelho para abrir sem rede |
| IndexedDB | Chave `carteirinha` | Mais uma chave, `carteirinha-foto`, apagada no logout como as outras |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Banco:** V9 | `MigracaoIT` (9 migrations, coluna e índice) |
| 2 | **Associação, Diretoria:** pôr, trocar, remover e ver a foto | `FotoDoAssociadoIT` |
| 3 | **Associação, feirante:** carteirinha com `fotoId` e a foto do próprio associado | `FotoDoAssociadoIT` |
| 4 | **Invariante** de foto solta | `InvariantesDeRotinasIT` |
| 5 | **Frontend:** seção na ficha, foto na carteirinha, guardar e apagar no aparelho | Specs |
| 6 | **E2E:** Diretoria põe a foto; o feirante vê com e sem rede; sair apaga | `foto-carteirinha.spec.ts` |
| 7 | **Documentação** (seção 11) | Revisão por leitura |
| 8 | **Suítes completas e orçamento do JS inicial** | CI da `main` |

---

## 3. Banco de dados (`V9__foto_do_associado.sql`)

| Coluna em `associado` | Tipo | Regra |
|---|---|---|
| `foto_arquivo_id` | uuid null, FK `arquivo` | Índice único parcial `ux_associado_foto`: um arquivo serve a um associado só |

Nenhuma outra mudança. A finalidade `FOTO_ASSOCIADO` já está no `CHECK` da `V7`.

---

## 4. Backend

### 4.1 Associação, lado da Diretoria
- `FotoDoAssociado` (novo, `associacao.service`):
  - `colocar(associadoId, usuarioId, bytes)`: bloqueia o associado (inexistente dá 404), regrava e guarda com `FOTO_ASSOCIADO`, troca a referência e apaga a foto antiga, na mesma transação. Imagem recusada não muda nada. Registra `FOTO_COLOCADA` na auditoria, sem nenhum dado da imagem (C-4).
  - `remover(associadoId, usuarioId)`: apaga a foto e limpa a referência; sem foto, responde igual e não registra nada. Registra `FOTO_REMOVIDA`.
  - `daDiretoria(associadoId)` e `doFeirante(associadoId)`: a **miniatura** (até 320 px), ou 404 "Foto não encontrada." (C-2).
- `FotoDoAssociadoController` (novo, `associacao.web`), com o corpo lido pelo `CorpoDoEnvio` da F2-S3 (limite de 1 MB).
- `AssociadoDetalhe` ganha `fotoId`.

### 4.2 Associação, lado do feirante
- A carteirinha ganha `fotoId`.
- `GET /feirante/carteirinha/foto` devolve a miniatura da foto do próprio associado. O associado vem do token, nunca da URL (INV-4). Não há rota do feirante para pôr, trocar ou remover (DF-8).

### 4.3 Nunca pública
- A entrega pública da F2-S3 (`/public/imagens/{id}`) só serve fotos ligadas a banca ou produto visíveis; o id de uma foto de associado responde 404, como qualquer id desconhecido.
- As leituras da foto do associado levam `Cache-Control: no-store`. O service worker não guarda nada de `/api/v1/feirante` nem de `/api/v1/admin`.
- A lista de associados, a vitrine, o cartaz e as respostas públicas não levam `fotoId`.

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `PUT /admin/associados/{id}/foto` | DIRETORIA | Corpo: a imagem. `200` com a ficha (`AssociadoDetalhe` com `fotoId`). `400 FOTO_INVALIDA`, `413 FOTO_GRANDE_DEMAIS`, `404` associado inexistente |
| `DELETE /admin/associados/{id}/foto` | DIRETORIA | `200` com a ficha, sem `fotoId`. Sem foto também 200. `404` associado inexistente |
| `GET /admin/associados/{id}/foto` | DIRETORIA | `200 image/jpeg` (miniatura), `Cache-Control: no-store`; `404` sem foto |
| `GET /admin/associados/{id}` | DIRETORIA | Ganha `fotoId` (omitido sem foto) |
| `GET /feirante/carteirinha` | FEIRANTE | Ganha `fotoId` (omitido sem foto) |
| `GET /feirante/carteirinha/foto` | FEIRANTE | `200 image/jpeg` (miniatura) da foto do próprio associado, `no-store`; `404` sem foto |
| `GET /public/imagens/{id}` e `/miniatura` com o id de uma foto de associado | público | `404 "Foto não encontrada."` |

---

## 6. Regras

### 6.1 Quem vê e quem mexe (RN-ARQ-04, RN-ARQ-05)
- Só a Diretoria põe, troca e remove a foto, em qualquer status do associado.
- A Diretoria vê a foto na ficha. O feirante vê só a própria, na carteirinha, em qualquer status (inclusive suspenso, C-7).
- Nenhuma rota pública entrega a foto, e nenhuma resposta pública leva o `fotoId`.

### 6.2 No aparelho do feirante (ADR-6)
- Com rede, a carteirinha vem do servidor. Se tem `fotoId`, o app busca a foto e guarda no IndexedDB, na chave `carteirinha-foto`, junto com o `fotoId` e o associado. Se o `fotoId` guardado é o mesmo, usa a guardada e não baixa de novo (economia de dados em 4G).
- A carteirinha sem `fotoId` apaga a foto guardada.
- Sem rede, a carteirinha guardada aparece com a foto guardada, desde que as duas sejam do mesmo associado e do mesmo `fotoId`.
- "Sair", a sessão que acaba e a entrada de outro feirante no mesmo aparelho apagam tudo do IndexedDB (S3, seção 6.5), a foto inclusive.
- A foto fica na tela como `data:` (a CSP já permite em `img-src`), nunca num endereço que o navegador guarde.

### 6.3 Sem rede no envio (DF-7, RN-ARQ-07)
O envio da foto pela Diretoria só acontece com conexão, como na F2-S3: "Foto não enviada." com "Tentar de novo"; a foto anterior continua.

### 6.4 Aviso de privacidade
Texto fixo na seção da ficha, antes de escolher a foto: **"A foto serve só para identificar o associado na feira. Ela aparece na carteirinha dele e nesta ficha, nunca na vitrine. Só a Diretoria coloca, troca ou remove. No celular do feirante, a foto é apagada quando ele sai do app."**

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-A4 Ficha do associado | Seção **"Foto do associado"** com o aviso, a prévia (ou "Sem foto."), **"Tirar ou escolher foto"**, **"Salvar foto"** e **"Remover foto"**. Reaproveita o campo de foto da F2-S3 com textos próprios |
| T-F3 Carteirinha | Foto em retrato (88 × 110 px) à esquerda do nome e do telefone, com `alt` "Foto de {nome}". Sem foto, a carteirinha fica como antes. Continua cabendo em 360 × 640 sem rolagem |

[Premissa P-1] Na ficha, a prévia é a miniatura (a mesma que vai para a carteirinha), para a Diretoria ver exatamente o que o feirante vai mostrar.

---

## 8. Orçamento de bundle e acessibilidade
- A seção da ficha fica na rota da Diretoria, já carregada sob demanda; a carteirinha ganha poucas linhas. O JS inicial não deve crescer além dos tipos novos do `ApiService`.
- A foto da carteirinha tem `alt` com o nome do associado; a prévia da ficha, "Prévia da foto do associado".

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | A Diretoria põe a foto: a ficha traz `fotoId`, a finalidade é `FOTO_ASSOCIADO`, sem metadados, miniatura até 320 px, auditoria `FOTO_COLOCADA` sem dado da imagem | `FotoDoAssociadoIT` |
| 2 | Trocar apaga a antiga; remover apaga e limpa o `fotoId`; remover sem foto responde 200 | `FotoDoAssociadoIT` |
| 3 | Recusa: não é imagem (400), acima de 1 MB (413), sem mexer na foto atual | `FotoDoAssociadoIT` |
| 4 | Nunca pública: `/public/imagens/{id}` e `/miniatura` dão 404; vitrine, lista de associados e banca pública não trazem a foto | `FotoDoAssociadoIT` |
| 5 | Acesso: sem token 401; feirante 403 nas rotas da Diretoria; Diretoria 403 na rota do feirante; associado inexistente 404 | `FotoDoAssociadoIT` |
| 6 | Feirante: a carteirinha traz `fotoId`; a foto vem com `no-store`; cada um vê só a própria; sem foto, 404 | `FotoDoAssociadoIT` |
| 7 | Banco: V9 aplicada; a foto solta acusa no `verificar-lgpd.sql` | `MigracaoIT`, `InvariantesDeRotinasIT` |
| 8 | Ficha: seção com aviso, envio e remoção pelos endereços da Diretoria | `estrutura.spec.ts` |
| 9 | Carteirinha: mostra a foto; guarda no aparelho; sem rede mostra a guardada; não baixa de novo a mesma; sem `fotoId` apaga a guardada; o logout apaga | `feirante.spec.ts` |
| 10 | E2E (celular e computador): a Diretoria põe a foto na ficha; o endereço público dá 404; o feirante vê a foto na carteirinha sem rolagem; sem rede continua vendo; a troca aparece na próxima abertura; sair deixa o IndexedDB vazio | E2E `foto-carteirinha.spec.ts` |
| 11 | Regressão: suítes e E2E existentes, JS inicial no orçamento | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | A prévia da ficha é a miniatura | Mostrar a grande na ficha |
| P-2 | Mesmo envio da foto da F2-S3 (`PUT` com a imagem no corpo, 1 MB, redução no aparelho) | Envio próprio |
| P-3 | No aparelho, a foto fica como `data:` numa chave própria do IndexedDB | Guardar como `Blob` (o modo em memória dos testes e navegadores antigos guarda texto mais fácil) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-10), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | A foto entra no formulário de cadastro também (a DF-8 diz "no cadastro ou na ficha") | **Só na ficha.** O cadastro fica como está; depois de cadastrar, a Diretoria abre a ficha e põe a foto |
| **C-2** | Que tamanho vai para a carteirinha e fica no celular | **A miniatura (até 320 px).** Basta para reconhecer a pessoa na tela e deixa menos dado pessoal no aparelho. A versão grande fica só no servidor |
| **C-3** | O feirante pode pedir a troca da foto pelo app | **Não.** Pede à Diretoria, como hoje para nome e telefone |
| **C-4** | Registrar na auditoria | **Sim:** `FOTO_COLOCADA` e `FOTO_REMOVIDA`, com quem fez e quando, sem a imagem nem o id do arquivo |
| **C-5** | A foto tem prazo para ser apagada | **Não.** Fica enquanto o associado existir; a Diretoria remove quando quiser (DF-8) |
| **C-6** | A foto aparece na lista de associados ou no cartaz | **Não.** Só na ficha e na carteirinha |
| **C-7** | Associado suspenso ou inadimplente vê a foto | **Sim.** A carteirinha continua identificando a pessoa em qualquer status |
| **C-8** | A carteirinha nunca aberta com rede depois da foto, sem rede | **Aparece sem foto**, como antes. A foto só fica no aparelho depois de vista com rede |
| **C-9** | Sem foto, a carteirinha mostra um espaço vazio ou um aviso | **Nada muda:** sem foto, a carteirinha fica exatamente como antes |
| **C-10** | Guardar a foto no aparelho mesmo que o feirante nunca fique sem rede | **Sim**, porque é o critério 2; e sai junto no logout |

### 10.3 Riscos
- **R-1, celular compartilhado:** a foto fica no aparelho até "Sair". Mitigação: é o mesmo comportamento da carteirinha da S9, e o guia do feirante pede para sair do app em aparelho emprestado.
- **R-2, foto antiga:** sem rede, a carteirinha pode mostrar a foto anterior a uma troca. Mitigação: o "Atualizado em" já aparece; a troca vale na próxima abertura com rede (critério 3).
- **R-3, backup:** o backup guarda a foto removida por até 14 dias (mesma política da S9, seção 9.2).

---

## 11. Documentação a atualizar com o código
- `docs/prd.md`: US-07 detalhada e RN-ARQ-05 com as escolhas desta fatia.
- `docs/architecture.md`: coluna do `associado`, endpoints, invariante nova.
- `docs/guia-do-feirante.md`: a foto na carteirinha e o que acontece ao sair.
- `docs/manual-diretoria.md`: como pôr, trocar e remover a foto.
- `docs/operacao.md`: invariante nova do `verificar-lgpd.sql`.
- `docs/gate-de-piloto.md`: tirar a foto com a câmera de um celular real e mostrar a carteirinha em modo avião.
- `docs/fase-2-plano.md`: F2-S5 detalhada e na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: arquivo do épico da foto na carteirinha.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código (2026-12-12)
**Estado:** na `main`, direto como o usuário pediu para esta fatia: `61b4d66` código e testes, `68e6d35` documentos.

### 12.1 Números (CI da `main` em `68e6d35`)
| Medida | Antes (`531aa08`) | Depois |
|---|---|---|
| Testes do backend (`mvn verify`) | 419 | 425, todos passando |
| E2E | — | +2 testes em `foto-carteirinha.spec.ts`, nos projetos celular e computador, passando |
| JS inicial (gzip) | 85,5 KB | 85,4 KB (base 84 KB, máximo +2 KB) |
| Testes do frontend, jobs `operacao` e `imagens` | passando | passando |

Os fluxos existentes seguem verdes: baixa, cancelamento, comprovante, carteirinha sem foto e sem rede. Na primeira rodada do E2E, dois testes instáveis falharam e passaram na nova tentativa: a busca da vitrine ("maca" e "Maçã") e a contagem de comunicados do feirante, que conta comunicados globais e oscila quando outro teste publica ou retira um ao mesmo tempo. Rodei o job de novo uma vez: só a busca da vitrine oscilou, e o CI marca o job como falho porque não aceita teste instável. A correção da busca está na branch `claude/busca-vitrine-estavel`, pausada a pedido do usuário; esta fatia não mexe nela.

### 12.2 Escolhas conservadoras ainda não revisadas pelo usuário
C-1 a C-10 da seção 10 seguem como estão: a foto só na ficha, não no cadastro; a carteirinha usa a miniatura (320 px); o feirante não pede troca pelo app; a auditoria registra quem pôs, trocou ou tirou, sem a imagem; sem prazo de retenção (a foto vive enquanto o associado tiver foto); fora da lista, do cartaz e da vitrine; suspenso e inadimplente continuam vendo a foto; sem rede, se a foto nunca foi aberta com internet, a carteirinha abre sem ela; sem foto, a carteirinha fica como antes; a foto fica sempre guardada no aparelho e sai ao sair do app.
