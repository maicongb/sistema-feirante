# Fatia S2 — A Diretoria organiza associados e a feira

| Campo | Valor |
|---|---|
| Versão | 1.0 (implementada no PR da S2) |
| Data | 2026-12-11 |
| Base | `docs/po-execution-plan.md` (seção 3.3, S2), `docs/prd.md` (US-02, 06, 08, 09, 10), `docs/architecture.md` (6.2 e 6.4), `docs/s1-acesso-ponta-a-ponta.md` |
| Convenção | **[Premissa]** = decisão de mecânica tomada na implementação, a confirmar no review |

---

## 1. Jornada e histórias

A Diretoria edita associados e muda o status (com histórico), cadastra setores e boxes numerados, vincula boxes a associados e configura os dias e horários da feira. A carteirinha do feirante passa a mostrar número do box e setor.

| História | Na S2 |
|---|---|
| US-02 Editar associado e alterar status | Completa no cadastro. O efeito na vitrine chega na S3 e o bloqueio de reserva na S4 |
| US-06 Carteirinha digital | Box e setor passam a aparecer. O cache offline com "Atualizado em" segue para a S9 |
| US-08 Gerir setores e boxes | Completa |
| US-09 Vincular box a associado | Completa |
| US-10 Dias e horários da feira | Completa no cadastro, com a leitura pública `GET /public/feira` |

**Migration:** nenhuma nova. As tabelas `setor`, `box`, `box_vinculo`, `feira_dia` e `associado_status_hist` vieram na migration 1.

## 2. Pronto quando (plano do PO)

| # | Critério | Onde é provado |
|---|---|---|
| 1 | Alterar status grava quem, quando e de qual para qual; reativar devolve a `ativo` | `StatusAssociadoIT`, spec da ficha do associado, E2E `ficha-associado.spec.ts` |
| 2 | Box com número repetido é recusado; vincular box já vinculado dá conflito e orienta desvincular | `SetoresEBoxesIT`, `VinculoBoxIT`, E2E `estrutura.spec.ts` e `ficha-associado.spec.ts` |
| 3 | Associado com dois boxes mostra os dois, e a carteirinha exibe número e setor | `VinculoBoxIT`, spec da carteirinha, E2E `ficha-associado.spec.ts` e `carteirinha.spec.ts` |
| 4 | Fechamento igual ou anterior à abertura é recusado; dia desativado não aparece | `DiasDeFeiraIT`, `FeiraServiceTest`, spec dos dias de feira, E2E `dias-de-feira.spec.ts` |

## 3. Contratos (prefixo `/api/v1`)

Erros seguem o RFC 7807 com `codigo`, como na S1. Todas as rotas `/admin` exigem token de Diretoria.

| Método e rota | Corpo | Resposta | Erros |
|---|---|---|---|
| `GET /admin/associados/{id}` | | 200 ficha: dados, status e `boxes[{id, numero, setor, desde}]` | 404 |
| `PUT /admin/associados/{id}` | `{nome, telefone}` | 200 ficha | 400 `VALIDACAO`, 409 `TELEFONE_JA_CADASTRADO` |
| `PATCH /admin/associados/{id}/status` | `{status: ativo\|suspenso, motivo?}` | 200 ficha | 422 `STATUS_INVALIDO` |
| `GET /admin/associados/{id}/historico-status` | | 200 lista do mais novo ao mais antigo | 404 |
| `GET/POST /admin/setores`, `PUT/DELETE /admin/setores/{id}` | `{nome, ordem?}` | 200/201/204 | 409 `SETOR_JA_CADASTRADO`, 422 `SETOR_COM_BOXES` |
| `GET /admin/boxes[?livres=true]`, `POST /admin/boxes`, `PUT /admin/boxes/{id}` | `{numero, setorId}` | 200/201 box com `titular` quando vinculado | 409 `BOX_JA_CADASTRADO` |
| `POST /admin/boxes/{id}/vinculo` | `{associadoId}` | 201 | 409 `BOX_JA_VINCULADO` com a orientação de desvincular |
| `DELETE /admin/boxes/{id}/vinculo` | | 204 | 404 |
| `GET/PUT /admin/feira/dias` | lista `[{diaSemana 1..7, abertura "HH:mm", fechamento "HH:mm", ativo}]` | 200 | 400 `VALIDACAO` com o campo de cada dia |
| `GET /public/feira` (sem login) | | 200 `{dias ativos, proximaFeira?}` | |
| `GET /feirante/carteirinha` | | 200, agora com `boxes[{numero, setor}]` | |

Cada escrita da Diretoria grava auditoria (`ASSOCIADO_EDITADO`, `STATUS_ALTERADO`, `BOX_VINCULADO`, `BOX_DESVINCULADO`, `DIAS_DE_FEIRA_ALTERADOS`), sem telefone nem valores sensíveis (INV-3).

## 4. Telas

| Tela | Rota | O que faz |
|---|---|---|
| T-A4 Ficha do associado | `/diretoria/associados/:id` | Edita nome e telefone, suspende e reativa com motivo opcional, mostra o histórico, vincula um box livre e desvincula |
| T-A5 Setores e boxes | `/diretoria/setores` | Cria, renomeia e remove setor; cria e altera box; lista boxes por setor com titular ou "Livre" |
| T-A6 Dias de feira | `/diretoria/feira` | Sete dias com caixa de ativo e horários de abertura e fechamento |
| T-F3 Carteirinha | `/carteirinha` | Lista "Box N · Setor" de cada box vinculado |

A Diretoria ganha um menu (Associados, Setores e boxes, Dias de feira), e o nome na lista de associados abre a ficha.

## 5. Decisões e premissas

- **[Premissa] Status pela Diretoria:** só `ativo` e `suspenso`. Reativar só sai de `suspenso`. `inadimplente` é do sistema (S7). Pedir o status atual não grava histórico.
- **[Premissa] Vitrine:** `visivel_vitrine` acompanha o status (`ativo` aparece). A tolerância de inadimplência fica para a S7.
- **[Premissa] Telefone:** editar o telefone troca o login do feirante. O PIN e as sessões continuam valendo.
- **[Premissa] Vínculo:** vincular a associado suspenso é permitido. Desvincular encerra o vínculo com a data de hoje (fuso de São Paulo) e guarda o histórico. Não há limite de boxes por associado (RN-BOX-06).
- **[Premissa] Unicidade:** número do box é único na feira inteira e nome de setor é único, os dois sem diferença de maiúsculas.
- **[Premissa] Listas:** setores e boxes não são paginados (volume pequeno). O vínculo é feito pela ficha do associado.
- **[Premissa] Histórico:** o autor aparece como "Diretoria" ou "sistema". Ainda não há nome de quem alterou.
- **[Premissa] Leitura pública:** `GET /public/feira` nasce na S2 para provar "dia desativado não aparece". A vitrine da S3 pode assumi-la. `GET /admin/feira/dias` foi acrescentado para a tela.
- **Adiado:** `PUT /admin/boxes/{id}/valor` (valor individual do box) vai para a S6, com a cobrança.

## 6. Fora da S2

Banca, produtos e vitrine (S3), efeito da suspensão na vitrine (S3) e nas reservas (S4), cobrança e valor por box (S6), inadimplência automática (S7), cache offline da carteirinha (S9).
