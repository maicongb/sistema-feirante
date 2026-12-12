# Plano Detalhado da Fatia F2-S4 — Comprovante no "Informar pagamento"

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S4, DF-9), `docs/prd.md` v2.0 (US-45, US-46, RN-ARQ-01 a 07, RN-MEN-07 e 08), `docs/architecture.md` v2.0 (tabela `arquivo`, seção 3.3 "Apagar comprovantes", seção LGPD), `docs/f2-s3-fotos-de-produto-e-banca.md` (módulo `arquivo`), `docs/s7-cobranca-feirante-e-inadimplencia.md` (informar pagamento, fila, cache), `docs/s5-expiracao-anonimizacao.md` (padrão das rotinas) |
| Código lido | `main` em `e50254b`: `CobrancaDoFeirante`, `LancamentoService`, `CobrancaFeiranteController`, `CobrancaAdminController`, `RotinasDeCobranca`, `CicloDeVidaDaReserva`, `RotinasDeReserva`, `arquivo.api.*`, `ArquivosJdbc`, `FotoController`, `FeiraProperties`, `ArquiteturaTest`, `MigracaoIT`, `IntegracaoBase`, `CobrancaBase`, `deploy/verificar-lgpd.sql`, `frontend/nginx.conf`, `deploy/Caddyfile`; no frontend `api.service.ts`, `campo-foto.ts`, `mensalidades.ts`, `cobranca-feirante.ts`, `cobrancas.ts`, `ngsw-config.json` |
| Decisões aplicadas | **DF-9**: comprovante opcional, só imagem (o print), apagado 90 dias depois da baixa ou do cancelamento. **DF-7**: o envio de arquivo fica fora da fila de escrita. **DF-5 (a)**: arquivo no PostgreSQL, na tabela `arquivo` da F2-S3 |
| Estado | **Na `main`** (`b31b222`, `52ade0d`, `e603744`, `037fb23`), como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-9) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O feirante paga pelo banco, abre **"Mensalidades"** e toca em **"Informar pagamento / Enviar no WhatsApp"**, como na S7: o WhatsApp abre e o aviso vai para o servidor, ou para a fila se estiver sem internet. No mesmo cartão aparece **"Anexar comprovante (opcional)"**. Ao tocar, ele vê para que serve e por quanto tempo fica guardado, escolhe o print na galeria, vê a prévia e toca em **"Enviar comprovante"**. O cartão passa a mostrar **"Comprovante enviado"**. Se a rede cair, a tela diz **"Comprovante não enviado."** com **"Tentar de novo"**. Enquanto a cobrança está em aberto, ele pode trocar ou remover o print.

A Diretoria filtra **"Pagamento informado"**, vê o selo **"Com comprovante"** e toca em **"Dar baixa"**: o diálogo mostra o print ampliado acima da data e da forma de pagamento. Depois da baixa ou do cancelamento, o print ainda pode ser visto por 90 dias (**"Ver comprovante"**), para tirar uma dúvida. No dia seguinte ao prazo, a rotina diária apaga o print; a baixa continua registrada.

### 1.2 Histórias

| História | Na F2-S4 |
|---|---|
| US-45 Anexar o comprovante | Completa |
| US-46 Conferir o comprovante | Completa |

### 1.3 Pronto quando (plano da Fase 2)
1. Só o dono do lançamento e a Diretoria veem o comprovante (nunca por endereço público).
2. O "Informar pagamento" continua funcionando sem anexo e sem rede, como na S7; o WhatsApp continua sendo aberto.
3. O comprovante some depois do prazo (relógio de teste), e a baixa continua registrada.
4. O aviso de privacidade diz para que serve e por quanto tempo fica.

### 1.4 Fora da F2-S4 (não construir agora)
- **PDF de comprovante** (DF-9: só depois da F2-S6, se fizer falta).
- **Mais de um comprovante** por lançamento.
- **Comprovante na fila de escrita** ou guardado no aparelho sem rede (DF-7).
- **Leitura automática** do valor ou da data do print. A baixa continua manual (D2, RN-MEN-08).
- **Comprovante no cadastro de taxa avulsa** pela Diretoria (o anexo é do feirante).

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S4 |
|---|---|---|
| `db/migration` | `V1` a `V7` | **`V8__comprovante_do_lancamento.sql`**: `lancamento.comprovante_arquivo_id`, `lancamento.comprovante_apagar_em`, constraints e o índice da rotina |
| Módulo `arquivo` | Finalidades `FOTO_PRODUTO` e `FOTO_BANCA` | Ganha `COMPROVANTE`. O comprovante é guardado **sem miniatura** (C-7) |
| Módulo `cobranca` | Informar só marca a data | O feirante envia, troca, remove e vê o próprio comprovante; a Diretoria vê o de qualquer lançamento; baixa e cancelamento marcam a data de apagar; estorno para o prazo; rotina nova de apagar |
| Respostas de lançamento | Sem comprovante | `comprovanteId` (nulo sem comprovante) na lista do feirante e na da Diretoria |
| Rotinas | Inadimplência às 00:10 | Mais uma: **apagar comprovantes vencidos às 03:45** (antes do backup das 04:30) e uma vez ao iniciar |
| `verificar-lgpd.sql` | Reservas | Mais duas invariantes: comprovante além do prazo e comprovante sem lançamento |
| Proxy e `nginx` | Limite de 1 MB nas rotas de foto | A rota do comprovante entra no mesmo limite |
| Tela T-F9 Mensalidades | Informar pagamento | Seção "Comprovante (opcional)" em cada cobrança em aberto, com o aviso de privacidade; selo "Comprovante enviado" |
| Tela T-A9 Cobranças | Baixa sem anexo | Selo "Com comprovante", o print ampliado no diálogo de baixa e "Ver comprovante" nos pagos e cancelados |
| Campo de foto | Textos de foto | Aceita textos próprios (o do comprovante diz "print" e "comprovante"); os textos da foto não mudam |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Banco:** V8 | `MigracaoIT` (8 migrations, colunas e constraints) |
| 2 | **Arquivo:** finalidade `COMPROVANTE` sem miniatura | `ComprovanteIT` |
| 3 | **Cobrança, feirante:** enviar, trocar, remover e ver o próprio comprovante | `ComprovanteIT` |
| 4 | **Cobrança, Diretoria:** ver; baixa, cancelamento e estorno mexem no prazo | `ComprovanteIT` |
| 5 | **Rotina de apagar:** lotes, idempotente, partida | `ApagarComprovantesIT` |
| 6 | **Frontend:** campo com textos próprios, T-F9 e T-A9 | Specs |
| 7 | **E2E:** feirante anexa e a Diretoria confere | `comprovante.spec.ts` |
| 8 | **Documentação** (seção 11) | Revisão por leitura |
| 9 | **Suítes completas e orçamento do JS inicial** | CI da `main` |

---

## 3. Banco de dados (`V8__comprovante_do_lancamento.sql`)

| Coluna em `lancamento` | Tipo | Regra |
|---|---|---|
| `comprovante_arquivo_id` | uuid null, FK `arquivo` | Índice único parcial: um arquivo serve a um lançamento só |
| `comprovante_apagar_em` | timestamptz null | Quando a rotina apaga o comprovante. Preenchido na baixa e no cancelamento (agora + 90 dias), limpo no estorno |

Constraint `ck_lancamento_comprovante`: sem comprovante, sem data de apagar; lançamento `EM_ABERTO` com comprovante não tem data de apagar; `PAGO` ou `CANCELADO` com comprovante tem. Assim o banco recusa um comprovante "esquecido" sem prazo.

Índice da rotina: `ix_lancamento_comprovante_apagar (comprovante_apagar_em) WHERE comprovante_arquivo_id IS NOT NULL`.

[Premissa P-1] Uma coluna com a data de apagar, em vez de contar a partir de `atualizado_em` ou de `pago_em`: `pago_em` é a data que a Diretoria digita (pode ser antiga), e `atualizado_em` muda por outros motivos.

---

## 4. Backend

### 4.1 Arquivo
- `Finalidade.COMPROVANTE` entra no enum.
- `ArquivosJdbc.guardarFoto` não grava a miniatura quando a finalidade é `COMPROVANTE` (C-7). A regravação é a mesma da F2-S3 (só JPEG e PNG, sem metadados, lado maior até 1280 px).

### 4.2 Cobrança, lado do feirante
- `Comprovantes` (novo, `cobranca.service`):
  - `enviar(associado, usuario, lancamento, bytes)`: bloqueia o lançamento do próprio associado (de outro, 404); `PAGO` dá 409 `LANCAMENTO_JA_PAGO`, `CANCELADO` dá 409 `LANCAMENTO_ESTADO_INCOMPATIVEL`; regrava e guarda; troca a referência; apaga o comprovante antigo; marca `pagamento_informado_em` se ainda não estava (C-1). Tudo numa transação: imagem recusada não muda nada.
  - `remover(associado, lancamento)`: só em aberto; apaga o arquivo. Não desfaz o "pagamento informado".
  - `doFeirante(associado, lancamento)` e `daDiretoria(lancamento)`: a imagem, ou 404 "Comprovante não encontrado.".
- `ComprovanteController` (novo, `cobranca.web`), com o corpo lido pelo `CorpoDoEnvio` da F2-S3 (limite de 1 MB).
- `CobrancaDoFeirante.Lancamento` ganha `comprovanteId`.

### 4.3 Cobrança, lado da Diretoria
- `GET /admin/lancamentos/{id}/comprovante` devolve a imagem de qualquer lançamento que tenha comprovante.
- `LancamentoService.Lancamento` ganha `comprovanteId`.
- `darBaixa` e `cancelar` gravam `comprovante_apagar_em = agora + 90 dias` quando há comprovante. `estornar` limpa a data (C-3).

### 4.4 Rotina de apagar
- `ApagarComprovantes` (novo, `cobranca.service`), no molde da anonimização: em lotes (`feira.rotinas.lote-anonimizacao`), cada lote na sua transação, com `FOR UPDATE SKIP LOCKED`; limpa a referência e a data, depois apaga o arquivo pelo `arquivo.api`. Só pega lançamento com comprovante e prazo vencido, então repetir não faz nada.
- `RotinasDeCobranca`: todo dia às **03:45** no fuso da feira (antes do backup das 04:30) e uma vez ao iniciar. Falha é registrada e a próxima execução tenta de novo.

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `PUT /feirante/lancamentos/{id}/comprovante` | FEIRANTE | Corpo: a imagem. `200 { comprovanteId, informadoEm }`. `400 FOTO_INVALIDA`, `413 FOTO_GRANDE_DEMAIS`, `404` lançamento de outro associado, `409` pago ou cancelado |
| `DELETE /feirante/lancamentos/{id}/comprovante` | FEIRANTE | `200 { comprovanteId: null, informadoEm }`. Sem comprovante também 200. `409` pago ou cancelado |
| `GET /feirante/lancamentos/{id}/comprovante` | FEIRANTE | `200 image/jpeg`, `Cache-Control: no-store`; `404` sem comprovante ou de outro associado |
| `GET /admin/lancamentos/{id}/comprovante` | DIRETORIA | `200 image/jpeg`, `Cache-Control: no-store`; `404` sem comprovante |
| `GET /feirante/lancamentos`, `GET /admin/lancamentos` | — | Cada item ganha `comprovanteId` |
| `GET /public/imagens/{id}` com o id de um comprovante | público | `404 "Foto não encontrada."`, como qualquer id que não é foto pública |

Mensagens de 409: "Esta cobrança já foi paga. Não precisa enviar o comprovante." e "Esta cobrança foi cancelada. Não precisa enviar o comprovante."; para remover: "Esta cobrança já foi conferida. O comprovante não pode mais ser mudado."

---

## 6. Regras

### 6.1 Quem vê
- O feirante vê, troca e remove só o comprovante dos próprios lançamentos, em qualquer status (inclusive suspenso), como o resto da S7.
- A Diretoria vê o comprovante de qualquer lançamento, enquanto ele existir. Não troca nem remove.
- Nenhuma rota pública entrega comprovante: a entrega pública da F2-S3 só serve fotos ligadas a banca ou produto visíveis.
- As respostas com a imagem levam `Cache-Control: no-store`, e o service worker não guarda nada de `/feirante` nem de `/admin`. A prévia na tela é um `data:` que some ao sair da tela.

### 6.2 Prazo (DF-9, RN-ARQ-06)
- Em aberto: o comprovante fica, sem prazo, porque a Diretoria ainda vai conferir.
- Baixa ou cancelamento: o prazo de **90 dias** começa a contar do momento da baixa ou do cancelamento.
- Estorno: o lançamento volta a em aberto e o prazo para; o comprovante fica (C-3).
- Depois do prazo, a rotina apaga o arquivo e limpa a referência. O lançamento, a baixa e a auditoria ficam como estavam.

### 6.3 Sem rede (DF-7)
O "Informar pagamento" continua igual à S7: abre o WhatsApp e, sem rede, entra na fila com "Pendente de envio". O comprovante só sobe com conexão; sem rede, "Enviar comprovante" fica desabilitado com "Sem conexão. Para enviar o comprovante é preciso internet.". Falha de rede mostra "Comprovante não enviado." e "Tentar de novo", e a prévia continua.

### 6.4 Aviso de privacidade (critério 4)
Texto fixo na seção do comprovante, antes de escolher o print: **"O comprovante ajuda a Diretoria a conferir seu pagamento. Só você e a Diretoria veem. Ele é apagado 90 dias depois da baixa ou do cancelamento."**

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-F9 Mensalidades | Em cada cobrança em aberto, botão **"Anexar comprovante (opcional)"** (ou **"Ver ou trocar comprovante"** quando já há um), que abre a seção com o aviso e o campo. Selo **"Comprovante enviado"** quando há comprovante |
| T-A9 Cobranças | Selo **"Com comprovante"**. No diálogo **"Dar baixa"**, o print ampliado (largura do diálogo, até 60% da altura da tela, com rolagem). Nos pagos e cancelados com comprovante, **"Ver comprovante"** mostra o print no próprio cartão |

O campo de foto da F2-S3 ganha `textos` e `retrato` opcionais (prévia mais alta, sem corte). Para o comprovante: "Escolher print", "Enviar comprovante", "Remover comprovante", "Comprovante enviado.", "Comprovante removido.", "Comprovante não enviado.", "Sem comprovante.". A redução no aparelho é a mesma (lado maior 1280 px, até 300 KB). O invariante novo do `verificar-lgpd.sql` (`comprovantes_alem_de_90_dias`, `comprovantes_sem_lancamento`) é provado por `InvariantesDeRotinasIT`.

---

## 8. Orçamento de bundle e acessibilidade
- O campo e a visualização do comprovante ficam nas rotas do feirante e da Diretoria, já carregadas sob demanda. O JS inicial não deve crescer além do que os tipos novos do `ApiService` somam.
- O print tem `alt` "Comprovante do pagamento" na Diretoria e "Prévia do comprovante" no campo do feirante. Os botões dizem de qual cobrança são, para leitor de tela.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | Envio: o feirante envia o print, recebe `comprovanteId`, o lançamento fica informado e em aberto, a finalidade é `COMPROVANTE` sem miniatura e sem metadados | `ComprovanteIT` |
| 2 | Troca apaga o antigo; remover apaga e mantém o "informado" | `ComprovanteIT` |
| 3 | Recusa: não é imagem (400), acima de 1 MB (413), sem mexer no comprovante atual | `ComprovanteIT` |
| 4 | Pago e cancelado: enviar e remover dão 409, nada muda | `ComprovanteIT` |
| 5 | Acesso: outro feirante 404 nas três rotas; sem token 401; Diretoria 403 nas rotas do feirante; feirante 403 na rota da Diretoria; endereço público 404 | `ComprovanteIT` |
| 6 | Diretoria vê o comprovante (no-store) e a lista traz `comprovanteId` | `ComprovanteIT` |
| 7 | Prazo: baixa e cancelamento marcam agora + 90 dias; estorno limpa | `ComprovanteIT` |
| 8 | Rotina: com o relógio 90 dias e 1 minuto à frente, apaga o arquivo e a referência, a baixa fica; antes do prazo, não apaga; em aberto nunca; repetir não faz nada; vários lotes | `ApagarComprovantesIT` |
| 9 | Partida: a rotina roda ao iniciar | `ApagarComprovantesIT` |
| 10 | Banco: V8 aplicada, a constraint recusa comprovante pago sem prazo | `MigracaoIT` |
| 11 | Frontend do feirante: botão de anexar só em aberto, aviso de privacidade, selo, "Informar pagamento" igual à S7 | `mensalidades.spec.ts` |
| 12 | Campo com textos próprios | `campo-foto.spec.ts` |
| 13 | Frontend da Diretoria: selo, print no diálogo de baixa, "Ver comprovante" | `cobranca.spec.ts` |
| 14 | E2E (celular e computador): o feirante informa, anexa o print e vê "Comprovante enviado"; o endereço público do comprovante dá 404; a Diretoria vê o print no diálogo e dá a baixa; 360 px sem rolagem lateral | E2E `comprovante.spec.ts` |
| 15 | Regressão: suítes e E2E existentes, JS inicial no orçamento | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Coluna própria com a data de apagar | Contar de `atualizado_em` ou `pago_em` |
| P-2 | Mesmo envio da foto (`PUT` com a imagem no corpo, 1 MB, redução no aparelho) | Envio próprio |
| P-3 | O comprovante é lido pela tela como `data:` (o `img-src` da CSP já permite) | Liberar `blob:` na CSP |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-9), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Enviar o comprovante sem ter tocado em "Informar pagamento" | **Enviar também marca "pagamento informado"**, porque quem manda o print está avisando que pagou. O WhatsApp só abre pelo botão de informar |
| **C-2** | O feirante pode trocar ou remover | **Sim, enquanto a cobrança está em aberto.** Depois da baixa ou do cancelamento, não mexe mais |
| **C-3** | O que acontece no estorno | **O comprovante fica** (é a prova numa contestação) e o prazo para; volta a contar na próxima baixa ou no cancelamento |
| **C-4** | Quantos comprovantes por cobrança | **Um.** Enviar outro substitui |
| **C-5** | O prazo de 90 dias é configurável | **Não**, fica fixo no código, como a DF-9 decidiu |
| **C-6** | A Diretoria vê o comprovante depois da baixa | **Sim, até ser apagado**, só pelo botão "Ver comprovante" no cartão; é para isso que ele fica 90 dias |
| **C-7** | Guardar miniatura do comprovante | **Não.** Só a versão grande, para não guardar uma cópia a mais de dado bancário |
| **C-8** | Registrar na auditoria quem viu ou apagou o comprovante | **Não.** A rotina registra no log quantos apagou; a baixa continua auditada como na S6 |
| **C-9** | Tamanho do print | **O mesmo da foto:** lado maior até 1280 px. Um print de celular comum continua legível |

### 10.3 Riscos
- **R-1, print ilegível:** um print muito comprido (rolagem inteira) perde detalhe ao reduzir. Mitigação: a Diretoria pede pelo WhatsApp, como hoje. Revemos com o gate de piloto.
- **R-2, cobrança que nunca é conferida:** em aberto, o comprovante não tem prazo. O filtro "Pagamento informado" da S7 mostra esses lançamentos, do mais antigo para o mais novo.
- **R-3, backup:** o backup guarda o comprovante por até 14 dias além dos 90 (mesma política da S9, seção 9.2).

---

## 11. Documentação a atualizar com o código
- `docs/prd.md`: RN-ARQ-06 com o prazo contado da baixa ou do cancelamento, estorno e troca.
- `docs/architecture.md`: colunas do `lancamento`, endpoints, rotina das 03:45.
- `docs/guia-do-feirante.md`: como anexar, trocar e remover o comprovante.
- `docs/manual-diretoria.md`: como ver o comprovante antes da baixa.
- `docs/operacao.md`: rotina nova e as invariantes do `verificar-lgpd.sql`.
- `docs/gate-de-piloto.md`: print de verdade, de dois bancos, legível na tela da Diretoria.
- `docs/fase-2-plano.md`: F2-S4 detalhada e na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: arquivo do épico do comprovante.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código (2026-12-12)
**Estado:** na `main`, direto como o usuário pediu para esta fatia: `b31b222` código e testes, `52ade0d` documentos, `e603744` ajuste de um teste de tela, `037fb23` correção da baixa.

### 12.1 Números (CI da `main` em `037fb23`)
| Medida | Antes (`e50254b`) | Depois |
|---|---|---|
| Testes do backend (`mvn verify`) | 407 | 419, todos passando |
| Testes do frontend (`ng test`) | 436 | 443, todos passando |
| E2E | — | +1 teste em `comprovante.spec.ts`, nos projetos celular e computador, passando |
| JS inicial (gzip) | 85,4 KB | 85,5 KB (base 84 KB, máximo +2 KB); o campo e o visor do comprovante ficam nas rotas sob demanda |
| Jobs `operacao` e `imagens` | passando | passando |

Dois tropeços no caminho, já corrigidos na `main`: o teste de tela esperava "Informar pagamento" depois do envio, mas a tela da S7 troca o botão por "Enviar no WhatsApp de novo" (`e603744`); e dentro do `CASE` o PostgreSQL lia o prazo como texto, o que derrubava toda baixa e todo cancelamento com erro 500 (`037fb23`, o parâmetro agora vai com tipo explícito).

O único teste do E2E que ainda falha é o da busca da vitrine ("maca" e "Maçã", `vitrine.spec.ts`), que já falhava na `main` antes desta fatia. Rodei o job de novo uma vez: na segunda rodada ele passou na nova tentativa, mas o CI marca o job como falho porque não aceita teste instável. A correção está na branch `claude/busca-vitrine-estavel`, pausada a pedido do usuário; esta fatia não mexe nela.

### 12.2 Escolhas conservadoras ainda não revisadas pelo usuário
C-1 a C-9 da seção 10.2 seguem como estão: enviar o print também marca "pagamento informado"; trocar e remover só em aberto; o estorno mantém o comprovante e para o prazo; um comprovante por cobrança; 90 dias fixos; a Diretoria vê depois da baixa até ser apagado; sem miniatura; sem auditoria de quem viu; o print reduzido como a foto (lado maior 1280 px).

### 12.3 Diferenças em relação ao plano
- A legibilidade de prints reais de bancos diferentes fica para o roteiro do gate de piloto (`docs/gate-de-piloto.md`), com celular de verdade.
