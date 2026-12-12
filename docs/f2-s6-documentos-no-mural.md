# Plano Detalhado da Fatia F2-S6 — Documentos no mural

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S6, DF-10, seção 4.3 V10, R-F2-4), `docs/prd.md` v2.0 (US-47, RN-ARQ-01, 03, 04, 08), `docs/architecture.md` v2.0 (tabela `arquivo`, ADR-16), `docs/s8-comunicados.md` (vigência, visibilidade, retirar), `docs/f2-s3-fotos-de-produto-e-banca.md` (módulo `arquivo`, limite de corpo no `nginx` e no Caddy), `docs/f2-s4-comprovante-no-informar-pagamento.md` e `docs/f2-s5-foto-na-carteirinha.md` (arquivo privado com `no-store`) |
| Código lido | `main` em `de164f6`: `comunicado.*` (`ComunicadoService`, `ComunicadoJdbc`, os três controllers), `arquivo.api.*`, `ArquivosJdbc`, `FotoDoAssociado`, `ComprovanteController`, `CabecalhosPublicosConfig`, `SegurancaConfig`, `LimitePorIpFilter`, `ArquiteturaTest`, `MigracaoIT`, `InvariantesDeRotinasIT`, `deploy/verificar-lgpd.sql`, `deploy/scripts/verificar.sh`, `frontend/nginx.conf`, `deploy/Caddyfile`, `ngsw-config.json`; no frontend `api.service.ts`, `comunicados-diretoria.ts`, `comunicados.ts`, `avisos-da-feira.ts`, `campo-foto.ts`, `erro-api.ts` |
| Decisões aplicadas | **DF-10**: só PDF, até 5 MB, só a Diretoria envia, sempre como download, sem antivírus no servidor. **DF-7**: o envio fica fora da fila de escrita. **DF-5 (a)**: arquivo no PostgreSQL, na tabela `arquivo` da F2-S3 (a finalidade `DOCUMENTO_MURAL` e o limite de 5 MB para PDF já estão nos `CHECK` da `V7`) |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-12) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
Na tela **Comunicados** (T-A10), ao publicar ou editar um comunicado, a Diretoria vê o bloco **"Documento em PDF (opcional)"**: toca em **"Escolher PDF"**, escolhe a ata ou o regulamento e toca em **"Publicar"** (ou **"Salvar"**). O app publica o texto e, em seguida, envia o PDF. Aparece **"Comunicado publicado."**. Na lista, o comunicado mostra o botão **"Baixar documento (PDF, 1,2 MB)"**. Para trocar, escolhe outro PDF e salva; para tirar, toca em **"Remover documento"** e salva.

O feirante abre **Comunicados** e vê **"Baixar documento (PDF, 1,2 MB)"** no comunicado. O visitante vê o mesmo botão nos **Avisos da feira** da vitrine, só nos comunicados públicos. O arquivo sempre baixa; o app nunca o abre dentro dele.

### 1.2 Histórias

| História | Na F2-S6 |
|---|---|
| US-47 Documento no mural | Completa |
| US-20 Publicar comunicado (S8) | Ganha o anexo; o resto não muda |
| US-21 e US-22 Ler comunicados (S8) | Ganham o botão de baixar; o resto não muda |

### 1.3 Pronto quando (plano da Fase 2)
1. O documento de um comunicado interno não é baixado por visitante.
2. Retirar o comunicado tira o documento na hora.
3. Arquivo que não é PDF é recusado.

### 1.4 Fora da F2-S6 (não construir agora)
- **Mais de um documento** por comunicado (C-2).
- **Outros formatos** (Word, planilha, imagem) e **PDF no comprovante** (DF-9: só depois, se fizer falta).
- **Abrir o PDF dentro do app** ou mostrar uma prévia (DF-10).
- **Antivírus** no servidor (DF-10) e qualquer leitura do conteúdo do PDF além do começo e do fim do arquivo.
- **Guardar o PDF no aparelho** para abrir sem rede (C-6).
- **Contar quem baixou** o documento. A contagem de leitura continua sendo abrir o texto (S8 R-5, C-5).

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S6 |
|---|---|---|
| `db/migration` | `V1` a `V9` | **`V10__documento_do_comunicado.sql`**: `comunicado.documento_arquivo_id` (FK para `arquivo`), índice único parcial e `CHECK` de que comunicado retirado não tem documento |
| Módulo `arquivo` | Só fotos (`guardarFoto`, `imagem`) | Ganha `guardarPdf` e `pdf`, a finalidade `DOCUMENTO_MURAL` e a conferência do PDF pelo conteúdo |
| Módulo `comunicado` | Sem arquivo | Passa a usar `arquivo.api` (como a Arquitetura já previa na seção 6 do plano): anexar, trocar, remover e baixar; retirar apaga o documento |
| Respostas de comunicado | Sem documento | `documentoTamanhoBytes` (omitido sem documento) na visão da Diretoria, do feirante e pública |
| Proxy e `nginx` | Limite de 1 MB nas rotas de foto e de comprovante | A rota de envio do documento ganha limite próprio de 5 MB no `nginx` e trava de 10 MB no Caddy |
| `verificar-lgpd.sql` | Reservas, comprovantes e fotos de associado | Mais uma invariante: documento do mural sem comunicado |
| `verificar.sh` | 413 da foto acima de 1 MB | Mais um item: 413 do documento acima de 5 MB |
| Telas | T-A10, T-F10 e Avisos da feira só com texto | Bloco do PDF no formulário da Diretoria; "Baixar documento" nas três listas |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Banco:** V10 | `MigracaoIT` (10 migrations, coluna, índice e `CHECK`) |
| 2 | **Arquivo:** conferência do PDF, `guardarPdf`, `pdf`, erros e limite | `ConferenciaDePdfTest`, `CorpoDoEnvioTest` |
| 3 | **Comunicado, Diretoria:** anexar, trocar, remover, baixar; retirar apaga | `DocumentoDoComunicadoIT` |
| 4 | **Comunicado, feirante e visitante:** baixar só o que pode ler e só vigente | `DocumentoDoComunicadoIT` |
| 5 | **Cabeçalhos:** download, `no-store`, `nosniff`, `sandbox`; fora do cache público | `DocumentoDoComunicadoIT` |
| 6 | **Invariante** de documento solto | `InvariantesDeRotinasIT` |
| 7 | **Limites de corpo** no `nginx`, no Caddy e no `verificar.sh` | Job `operacao` da CI |
| 8 | **Frontend:** bloco do PDF no formulário, "Baixar documento" nas três listas | Specs |
| 9 | **E2E:** a Diretoria anexa; feirante e visitante baixam; interno não vai para a vitrine; retirar tira | `documentos-mural.spec.ts` |
| 10 | **Documentação** (seção 11) | Revisão por leitura |
| 11 | **Suítes completas e orçamento do JS inicial** | CI da `main` |

---

## 3. Banco de dados (`V10__documento_do_comunicado.sql`)

| Coluna em `comunicado` | Tipo | Regra |
|---|---|---|
| `documento_arquivo_id` | uuid null, FK `arquivo` | Índice único parcial `ux_comunicado_documento`: um arquivo serve a um comunicado só. `CHECK ck_comunicado_documento_ativo`: `ativo OR documento_arquivo_id IS NULL` (o banco garante que retirado não guarda documento, RN-ARQ-08) |

Nenhuma outra mudança. A finalidade `DOCUMENTO_MURAL`, o tipo `application/pdf` e o limite de 5 MB já estão nos `CHECK` da `V7`. O PDF não tem miniatura.

---

## 4. Backend

### 4.1 Arquivo
- `Arquivos.guardarPdf(finalidade, bytes, usuarioId)`: confere o conteúdo e guarda como `application/pdf`, sem regravar (um PDF não se "regrava" como a foto) e sem miniatura. Recusa com `DOCUMENTO_INVALIDO`.
- `Arquivos.pdf(id)`: o conteúdo, ou vazio se o id não existe ou não é PDF.
- `Arquivos.LIMITE_DO_ENVIO_DE_DOCUMENTO` = 5 MB (5.242.880 bytes), o mesmo do `CHECK` da `V7`.
- `ConferenciaDePdf` (novo, `arquivo.service`): o arquivo **começa** com `%PDF-` e tem `%%EOF` no último 1 KB (C-8). Isso recusa o que não é PDF, uma imagem ou um executável com a extensão trocada e um PDF cortado no meio do envio. A extensão e o `Content-Type` do envio não contam.
- `ErrosDeDocumento` (novo, `arquivo.api`): `DOCUMENTO_INVALIDO` (400, "Esse arquivo não é um PDF. Escolha um arquivo PDF.") e `DOCUMENTO_GRANDE_DEMAIS` (413, "O documento passa de 5 MB. Escolha um PDF menor.").
- `CorpoDoEnvio.ler` ganha uma forma que recebe as duas recusas, para o documento usar as suas.

### 4.2 Comunicado, lado da Diretoria
- `DocumentoDoComunicado` (novo, `comunicado.service`):
  - `anexar(comunicadoId, usuarioId, bytes)`: bloqueia o comunicado (`SELECT ... FOR UPDATE`; inexistente dá 404, retirado dá 409 `COMUNICADO_RETIRADO`), confere e guarda o PDF, troca a referência e apaga o documento antigo, na mesma transação. PDF recusado não muda nada. Registra `DOCUMENTO_ANEXADO` (com `troca`) na auditoria, sem o conteúdo, o nome nem o id do arquivo (C-7).
  - `remover(comunicadoId, usuarioId)`: apaga o documento e limpa a referência; sem documento, responde igual e não registra nada. Registra `DOCUMENTO_REMOVIDO`.
  - `daDiretoria(comunicadoId)`: o PDF, só com o comunicado vigente (C-4).
- `ComunicadoService.retirar` passa a bloquear o comunicado e a **apagar o documento** na mesma transação (C-3). A auditoria do retirar não muda.

### 4.3 Comunicado, feirante e visitante
- `DocumentoDoComunicado.doFeirante(comunicadoId)`: o PDF de um comunicado vigente, interno ou público, em qualquer status do associado (como a leitura da S8).
- `DocumentoDoComunicado.publico(comunicadoId)`: o PDF só de comunicado **público** e vigente. Interno, vencido, retirado, sem documento e id que não existe respondem igual: 404 "Documento não encontrado." (não conta ao visitante que o comunicado existe).
- Baixar não marca o comunicado como lido (C-5).

### 4.4 Entrega como download (DF-10, ADR-16)
Todas as três rotas de baixar respondem com:
- `Content-Type: application/pdf`
- `Content-Disposition: attachment; filename="comunicado-{id}.pdf"` (C-1)
- `Cache-Control: no-store` (C-6), também na rota pública: retirar e vencer valem na hora, sem cópia em cache no navegador nem no service worker
- `X-Content-Type-Options: nosniff` (já vem do Spring Security em toda resposta)
- `Content-Security-Policy: default-src 'none'; sandbox` (se algum navegador abrir o arquivo mesmo assim, ele não roda nada nem acessa a origem do app)

O filtro de cache das leituras públicas (`CabecalhosPublicosConfig`) põe `no-store` na rota pública do documento, e por isso o filtro de `ETag` também não age nela.

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `PUT /admin/comunicados/{id}/documento` | DIRETORIA | Corpo: o PDF. `200` com o comunicado (`documentoTamanhoBytes`). `400 DOCUMENTO_INVALIDO`, `413 DOCUMENTO_GRANDE_DEMAIS`, `404` comunicado inexistente, `409 COMUNICADO_RETIRADO` |
| `DELETE /admin/comunicados/{id}/documento` | DIRETORIA | `200` com o comunicado, sem `documentoTamanhoBytes`. Sem documento também 200. `404` comunicado inexistente |
| `GET /admin/comunicados/{id}/documento` | DIRETORIA | `200 application/pdf` como download; `404` sem documento, vencido, retirado ou inexistente |
| `GET /feirante/comunicados/{id}/documento` | FEIRANTE | Igual, para comunicado vigente interno ou público |
| `GET /public/comunicados/{id}/documento` | público | Igual, só para comunicado público e vigente; interno responde `404` |
| `GET /admin/comunicados`, `GET /feirante/comunicados`, `GET /public/comunicados` | como na S8 | Cada comunicado ganha `documentoTamanhoBytes` (omitido sem documento) |
| `DELETE /admin/comunicados/{id}` (retirar) | DIRETORIA | Como na S8; agora também apaga o documento |

---

## 6. Regras

### 6.1 Quem envia e quem baixa (RN-ARQ-03, RN-ARQ-04)
- Só a Diretoria anexa, troca e remove o documento, em comunicado vigente ou vencido (vencido pode ganhar nova data na edição); nunca em retirado.
- Quem baixa é quem pode ler o comunicado agora: Diretoria e feirante, qualquer comunicado vigente; visitante, só o público vigente.

### 6.2 Retirar e vencer (RN-ARQ-08)
- **Retirar** apaga o arquivo do banco na mesma transação (C-3). O banco recusa documento em comunicado retirado (`CHECK`).
- **Vencer** não apaga nada (a vigência é calculada na consulta, sem rotina, como na S8), mas nenhuma rota entrega o documento de comunicado vencido, nem à Diretoria (C-4). Se a Diretoria editar a data de um vencido para o futuro, o documento volta junto.
- Trocar a visibilidade de público para interno tira o documento da vitrine na hora.

### 6.3 Sem rede (DF-7)
- O envio do PDF só acontece com conexão e não entra na fila de escrita. O formulário publica (ou salva) o texto primeiro e, em seguida, envia o PDF. Se o texto foi salvo e o PDF não, a tela diz **"O comunicado foi salvo, mas o documento não foi enviado. Toque em Salvar para tentar de novo."**, o formulário continua aberto como edição com o PDF escolhido, e nunca aparece "publicado" com o documento sem a confirmação do servidor (C-9).
- Baixar também precisa de conexão. Sem rede, o feirante vê a lista guardada no aparelho com o botão, e ao tocar aparece **"Sem conexão. Para baixar o documento é preciso internet."** (C-6).

### 6.4 Aviso na tela da Diretoria
Texto fixo no bloco do PDF: **"Só PDF, até 5 MB. Quem pode ler o comunicado baixa o arquivo. Não anexe documento com dado pessoal (CPF, endereço, telefone) em comunicado para todo mundo."**

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-A10 Comunicados (Diretoria), formulário | Bloco **"Documento em PDF (opcional)"** com o aviso, **"Escolher PDF"**, o nome e o tamanho do PDF escolhido com **"Desfazer escolha"**, e, ao editar um comunicado que já tem documento, **"PDF anexado (1,2 MB)"** com **"Remover documento"** (desfeito por **"Manter documento"**). O aparelho confere tamanho e começo do arquivo antes de enviar (C-11) |
| T-A10, lista | **"Baixar documento (PDF, 1,2 MB)"** no comunicado vigente com documento; no vencido, **"PDF anexado (1,2 MB). Ninguém baixa enquanto o comunicado estiver vencido."** |
| T-F10 Comunicados (feirante) | **"Baixar documento (PDF, 1,2 MB)"** no cartão, visível sem precisar abrir o texto |
| Avisos da feira (vitrine) | **"Baixar documento (PDF, 1,2 MB)"** no aviso público com documento |

[Premissa P-1] As três telas baixam pelo mesmo caminho: o app busca o arquivo (com o token, quando há) e entrega ao navegador como download com o nome `comunicado-{id}.pdf`. Assim o erro (404, sem rede) aparece em português na própria tela, e não como uma página de erro do navegador.

[Premissa P-2] O tamanho aparece em KB abaixo de 1 MB e em MB com uma casa decimal acima, no formato brasileiro ("850 KB", "1,2 MB").

---

## 8. Orçamento de bundle e acessibilidade
- O formulário fica na rota da Diretoria, já carregada sob demanda. O feirante e a vitrine ganham um botão e uma função pequena de baixar. O JS inicial não deve crescer além disso.
- O seletor de arquivo tem nome acessível ("Escolher arquivo PDF"); os botões dizem o que fazem ("Baixar documento (PDF, 1,2 MB)"); as mensagens de erro e de sucesso usam as faixas que já existem (`role="alert"` e `role="status"`).

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | A Diretoria anexa: a lista traz `documentoTamanhoBytes`, a finalidade é `DOCUMENTO_MURAL`, o conteúdo é o mesmo enviado, a auditoria registra `DOCUMENTO_ANEXADO` sem o id do arquivo | `DocumentoDoComunicadoIT` |
| 2 | Trocar apaga o antigo; remover apaga e limpa; remover sem documento responde 200 sem auditoria | `DocumentoDoComunicadoIT` |
| 3 | Recusa: não é PDF (400), imagem com nome `.pdf` (400), PDF cortado (400), vazio (400), acima de 5 MB (413), sem mexer no documento atual | `DocumentoDoComunicadoIT`, `ConferenciaDePdfTest` |
| 4 | Interno: feirante baixa; visitante 404; público: os dois baixam | `DocumentoDoComunicadoIT` |
| 5 | Retirar apaga o arquivo e ninguém baixa; vencido ninguém baixa, nem a Diretoria; anexar em retirado dá 409 | `DocumentoDoComunicadoIT` |
| 6 | Cabeçalhos: `attachment`, `no-store` (também na pública), `nosniff`, `sandbox`, `application/pdf` | `DocumentoDoComunicadoIT` |
| 7 | Acesso: sem token 401 nas rotas da Diretoria e do feirante; feirante 403 nas da Diretoria | `DocumentoDoComunicadoIT` |
| 8 | Banco: V10 aplicada; retirado com documento é recusado; documento solto acusa no `verificar-lgpd.sql` | `MigracaoIT`, `InvariantesDeRotinasIT` |
| 9 | Formulário: escolhe, confere no aparelho, publica e envia; falha do PDF deixa tentar de novo; remove; baixa | `comunicados-diretoria.spec.ts` |
| 10 | Feirante e vitrine: botão só com documento; baixa; sem rede avisa | `comunicados-feirante.spec.ts`, `avisos-da-feira.spec.ts` |
| 11 | E2E (celular e computador): a Diretoria anexa um PDF; o feirante baixa; o visitante não vê o documento interno e baixa o público; depois de retirar, o endereço responde 404; arquivo que não é PDF é recusado na tela | E2E `documentos-mural.spec.ts` |
| 12 | Limite no `nginx`: 6 MB na rota do documento dá 413 antes da aplicação | `verificar.sh` (job `operacao`) |
| 13 | Regressão: suítes e E2E existentes (comunicados, leitura, fatias anteriores), JS inicial no orçamento | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | As telas baixam pelo app (busca e entrega como download) | Link direto para o endereço (o erro viraria página do navegador; as rotas com login não funcionariam) |
| P-2 | Tamanho em KB ou MB no formato brasileiro | Sempre em MB |
| P-3 | O envio é o PDF puro no corpo do `PUT`, como a foto | `multipart/form-data` (o limite e a leitura do corpo seriam outros) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-12), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Com que nome o arquivo baixa | **`comunicado-{id}.pdf`.** O nome original não é guardado: pode ter nome de pessoa ou outro dado, e não precisa de coluna nova |
| **C-2** | Quantos documentos por comunicado | **Um.** Enviar outro troca o atual |
| **C-3** | Retirar só esconde ou apaga o documento | **Apaga** do banco na hora, na mesma transação. Retirar já é definitivo, e o arquivo não serviria para mais nada |
| **C-4** | A Diretoria baixa o documento de comunicado vencido | **Não**, como todo mundo (RN-ARQ-08 diz "para todos"). O arquivo fica guardado e volta se a Diretoria der nova data ao comunicado |
| **C-5** | Baixar o documento conta como "lido" | **Não.** Lido continua sendo abrir o texto (S8 R-5) |
| **C-6** | O documento fica guardado no aparelho ou em cache | **Não.** `no-store` em todas as rotas, fora do service worker; sem rede, a tela avisa que precisa de internet |
| **C-7** | Registrar na auditoria | **Sim:** `DOCUMENTO_ANEXADO` (com `troca`) e `DOCUMENTO_REMOVIDO`, com quem fez e quando, sem o conteúdo, o nome nem o id do arquivo |
| **C-8** | Quanto o servidor confere do PDF | **Começo `%PDF-` e `%%EOF` no último 1 KB.** Não recusa PDF com formulário ou script (sem antivírus, DF-10); o risco é coberto por só a Diretoria enviar e por o arquivo sempre baixar |
| **C-9** | O PDF que falha depois de o texto ser publicado | **O comunicado fica publicado sem documento**, a tela diz isso e deixa tentar de novo pelo mesmo formulário |
| **C-10** | O botão de baixar aparece em comunicado público na vitrine | **Sim**, só no público e vigente (US-47); no interno, nem o botão nem o tamanho chegam à vitrine |
| **C-11** | Conferir no aparelho antes de enviar | **Sim**, tamanho e começo `%PDF-`, para a mensagem vir na hora e não gastar 5 MB de dados à toa. O servidor confere de novo |
| **C-12** | Quanto tempo o app espera um envio ou download de documento | **Até 2 minutos** nas rotas do documento (as outras continuam com 20 s), para 5 MB numa rede de feira lenta terminar. Uma barra de progresso fica para depois |

### 10.3 Riscos
- **R-1, PDF com conteúdo malicioso:** sem antivírus (DF-10). Mitigação: só a Diretoria envia, o arquivo sempre baixa (`attachment`, `nosniff`, `sandbox`) e nunca abre na origem do app; o guia da Diretoria pede para anexar só PDF gerado por ela mesma.
- **R-2, dado pessoal em PDF público:** a Diretoria pode anexar uma ata com nomes e CPF a um comunicado para todo mundo. Mitigação: o aviso do formulário (6.4) e o manual; o sistema não lê o conteúdo.
- **R-3, tamanho do banco:** 5 MB por comunicado. Mitigação: o `verificar.sh` mostra o tamanho da tabela `arquivo` (R-F2-5, DF-5); retirar apaga o documento.
- **R-4, backup:** o backup guarda o documento de um comunicado retirado por até 14 dias (mesma política da S9, seção 9.2).

---

## 11. Documentação a atualizar com o código
- `docs/prd.md`: US-47 e RN-ARQ-03 e 08 com as escolhas desta fatia.
- `docs/architecture.md`: coluna do `comunicado`, endpoints, ADR-16 com o limite de 5 MB por rota, invariante nova.
- `docs/manual-diretoria.md`: como anexar, trocar, remover e baixar o documento.
- `docs/guia-do-feirante.md`: o botão "Baixar documento".
- `docs/guia-da-associacao.md`: o documento nos avisos públicos.
- `docs/operacao.md`: invariante nova do `verificar-lgpd.sql` e item novo do `verificar.sh`.
- `docs/gate-de-piloto.md`: baixar o PDF num celular real e abrir no leitor do aparelho.
- `docs/fase-2-plano.md`: F2-S6 detalhada e na `main` (o `roadmap-fases.md` não acompanha as fatias da Fase 2 e fica como está).
- `_bmad-output/initiative-sistema-feirante-fase-2`: arquivo do épico dos documentos no mural.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código
Na `main` em 12/12/2026, aprovada pelo dono direto na `main` só para esta fatia (sem PR).

- `86ca75a` e `af4a86e`: anexo em PDF, download nas três telas, migração V10, testes de unidade, de tela e E2E,
  limites no nginx e no Caddy, item 8d do `verificar.sh`, manuais e documentos.
- `97f8e75`: o teste de integração do documento vencido entra de novo depois de avançar o relógio (o token vencia
  e a busca recebia 401 em vez de 404).
- `2cf1824`: o E2E espera o feirante entrar antes de abrir os comunicados (o download nunca vinha porque a tela
  voltava para a carteirinha); tempo do teste em 60 s.

CI da `main` em `2cf1824` todo verde: servidor, tela, E2E (157 testes nos dois aparelhos), operação (backup e
restauração, `verificar.sh` com o 8d) e imagens. Os comunicados, a leitura e as fatias anteriores seguem passando.
O E2E da busca da vitrine ("maca"/"Maçã") não falhou nessa rodada.

As escolhas C-1 a C-12 (seção 10.2) seguem as opções mais conservadoras e ainda não foram revistas pelo dono.
