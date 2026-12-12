# Plano Detalhado da Fatia F2-S10 — Painel de leitura dos comunicados

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S10, item I-19), `docs/prd.md` v2.0 (US-52, US-20, US-21), `docs/architecture.md` v2.0 (módulo `comunicado`, 6.6, AR-10), `docs/s8-comunicados.md` (Q-7, R-5, seção 12), `docs/f2-s6-documentos-no-mural.md` |
| Código lido | `main` em `c7193c8`: `V5__comunicados.sql`, `ComunicadoService`, `ComunicadoJdbc`, `ComunicadoAdminController`, `ComunicadoFeiranteController`, `TotalDeAssociados`, `ContagemDeAssociados`, `DadosDoAssociado`, `AssociadoAdminController`, `ArquiteturaTest`, `ComunicadoBase`, `ComunicadoAdminIT`, `ComunicadosFeiranteIT`; no frontend `comunicados-diretoria.ts`, `api.service.ts`, `telefone.ts`, `reserva.ts` (link `wa.me`), `acessibilidade.spec.ts`; no E2E `comunicados-diretoria.spec.ts`, `comunicados-feirante.spec.ts`, `ajudas.ts` |
| Decisões aplicadas | **DF-2** (a F2-S10 é a última fatia da Fase 2); **DF-14** (sem aviso automático: o contato é um link `wa.me` que a Diretoria toca) |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-12) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
Na tela **Comunicados** da Diretoria, cada comunicado **interno** ganha o botão **"Ver quem não leu"**. Ao tocar, o comunicado abre o painel **"Leitura"**: "Lido por 34 de 50 associados", a explicação de que "lido" quer dizer que a pessoa abriu o comunicado no app, e a lista de quem ainda não abriu, em ordem alfabética, com o telefone e o botão **"Chamar no WhatsApp"** de cada pessoa. O botão abre o WhatsApp da própria Diretoria com uma mensagem pronta, que ela pode mudar antes de enviar.

O feirante não vê nada disso: as telas dele não mudam e o endereço do painel só responde à Diretoria.

### 1.2 Histórias

| História | Na F2-S10 |
|---|---|
| US-52 Quem leu o comunicado | Completa |

### 1.3 Pronto quando (plano da Fase 2)
1. A contagem bate com `comunicado_leitura`.
2. O feirante não vê o painel.
3. O painel diz que "lido" é abrir, não compreender (S8 R-5).

### 1.4 Fora da F2-S10 (não construir agora)
- **Aviso automático** (push, SMS, WhatsApp oficial) e **envio em massa** (DF-14, C-11).
- **Confirmação de ciência** pelo associado ("li e concordo"): continua fora (S8 R-5).
- **Registro de quem foi chamado** e quando (C-7).
- **Lista de quem leu e quando** (C-4).
- **Painel para comunicado público** (C-2): a lista continua com a contagem que já existia.

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S10 |
|---|---|---|
| `db/migration` | `V1` a `V11` | **Nenhuma.** A leitura já está em `comunicado_leitura` (S8) e o telefone em `associado` |
| `associacao.api` | `TotalDeAssociados` (só o número); `DadosDoAssociado` (nome e situação, **nunca o telefone**) | Interface nova **`ContatosDosAssociados`**: id, nome e telefone de todos os associados, em ordem alfabética. Só o módulo `comunicado` a usa, e só para a Diretoria [Premissa P-3] |
| Módulo `comunicado` | Lista da Diretoria com `leituras` e `totalAssociados` (S8, Q-7) | Mais o serviço `PainelDeLeitura` e `GET /admin/comunicados/{id}/leitura` |
| Tela T-A10 (Comunicados da Diretoria) | "Lido por N de M associados" em cada item | Mais o botão "Ver quem não leu" nos internos e o painel "Leitura" dentro do item |
| Telas do feirante | — | **Nenhuma mudança** |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Contatos dos associados** em `associacao.api` e a implementação na `associacao` | `PainelDeLeituraIT` |
| 2 | **Leitores do comunicado** em `ComunicadoJdbc` | `PainelDeLeituraIT` |
| 3 | **Serviço e endpoint** do painel | `PainelDeLeituraIT`, `ArquiteturaTest` |
| 4 | **Frontend:** tipo e método no `ApiService`; componente `PainelDeLeitura`; botão na T-A10 | `painel-de-leitura.spec.ts`, `comunicados-diretoria.spec.ts`, `acessibilidade.spec.ts` |
| 5 | **E2E:** um feirante abre o comunicado, o outro não; a Diretoria vê o painel; o feirante não vê | E2E `painel-de-leitura.spec.ts` |
| 6 | **Documentação** (seção 11) | Revisão por leitura |
| 7 | **Suítes completas** | CI da `main` |

---

## 3. Banco de dados
Nenhuma migration. O painel lê `comunicado` (S8), `comunicado_leitura` (S8, chave composta) e `associado` (V1). Nada é gravado ao abrir o painel nem ao tocar no WhatsApp (C-7).

---

## 4. Backend

### 4.1 Contatos (`associacao.api.ContatosDosAssociados`) [Premissa P-3]
`List<Contato> todos()`, com `Contato(id, nome, telefone)`, ordenada pelo nome sem diferença de maiúsculas (e pelo id, no empate). O telefone sai como está guardado (`+55DDDNÚMERO`). A interface fica separada de `DadosDoAssociado` porque esta promete "nunca o telefone" aos outros módulos. Implementada por `associacao.service.ContatosDosAssociadosJdbc`, só leitura.

### 4.2 O painel (`comunicado.service.PainelDeLeitura`)
Só leitura, numa transação `REPEATABLE READ` [Premissa P-1]: a contagem e a lista vêm da mesma fotografia do banco, então "lidos" mais "não leram" sempre dá o total, mesmo com alguém abrindo o comunicado no mesmo instante.

Para o comunicado pedido:
- **inexistente:** 404 `COMUNICADO_NAO_ENCONTRADO`;
- **público:** 409 `COMUNICADO_PUBLICO` ("O painel de leitura é só para comunicados internos.") (C-2);
- **interno**, em qualquer situação (vigente, vencido ou retirado, C-3):
  - `total` = número de associados cadastrados, de qualquer status (C-1), o mesmo número que a lista já mostra;
  - `lidos` = quantos desses associados têm linha em `comunicado_leitura` para o comunicado (pronto 1). Como associado não é apagado, é o mesmo que `count(*)` da tabela, e o teste confere os dois;
  - `naoLeram` = os associados sem leitura, na ordem do 4.1, com `associadoId`, `nome` e `telefone` (C-4, C-5).

### 4.3 Acesso (pronto 2)
O endpoint fica sob `/api/v1/admin`, que é só da Diretoria (`SegurancaConfig`): feirante recebe 403 e sem token, 401. A resposta sai com `Cache-Control: no-store`, como toda resposta autenticada (padrão do Spring Security).

### 4.4 Arquitetura
`comunicado` passa a usar mais uma interface de `associacao.api`. A regra `comunicadoSoUsaApis` do `ArquiteturaTest` já permite isso (proíbe os pacotes internos, não a `api`) e continua valendo; ninguém passa a depender de `comunicado`.

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `GET /admin/comunicados/{id}/leitura` | Diretoria | **200** `{comunicadoId, titulo, situacao, lidos, total, naoLeram: [{associadoId, nome, telefone}]}` · **404** `COMUNICADO_NAO_ENCONTRADO` · **409** `COMUNICADO_PUBLICO` · 401 · 403 |

- `situacao`: `VIGENTE`, `VENCIDO` ou `RETIRADO`, calculada como na lista (S8).
- `naoLeram` vem inteira, sem paginação (C-8). `lidos + naoLeram.length = total`.
- Nunca traz quem leu, a data da leitura, o status do associado, box ou banca (C-4, C-5).

---

## 6. Regras
- **Pronto 1 (contagem):** `lidos` é a contagem de `comunicado_leitura` do comunicado; o teste compara com `SELECT count(*)` depois de leituras repetidas (a chave composta não duplica) e de leituras de outro comunicado.
- **Pronto 2 (só a Diretoria):** feirante recebe 403 no endpoint, e as telas do feirante não mudam.
- **Pronto 3 (o que é "lido"):** o painel mostra sempre o texto da seção 7 (C-10).
- **Mudança de status:** suspender ou reativar um associado não mexe nas leituras; ele continua na conta (C-1).
- **Associado novo:** quem foi cadastrado depois da publicação entra no total e na lista, porque também pode abrir o comunicado (C-1).

---

## 7. Interface

| Tela | O que muda |
|---|---|
| **T-A10 Comunicados (Diretoria)** | Em cada comunicado **interno**, abaixo de "Lido por N de M associados": o botão **"Ver quem não leu"** (`aria-expanded`), que vira **"Fechar a leitura"** com o painel aberto. Comunicado público: nada muda |
| **Painel "Leitura"** (dentro do item) | Título "Leitura"; **"Lido por N de M associados"** em destaque; a frase fixa do C-10; com todos lidos, "Todos os associados já abriram este comunicado."; senão, "Ainda não abriram (K):" e a lista, uma pessoa por linha: nome, telefone com máscara (`(61) 98765-4321`) e o botão **"Chamar no WhatsApp"** (nome acessível "Chamar Maria Souza no WhatsApp"). Comunicado vencido ou retirado: a lista aparece sem os botões e com a frase "Este comunicado não aparece mais no app dos associados." (C-3). No fim, o botão "Atualizar". Carregando: "Carregando..." com `role="status"`. Erro: a mensagem e "Tentar de novo" |

Texto fixo do C-10: **"“Lido” quer dizer que a pessoa abriu o comunicado no app. Não quer dizer que ela entendeu ou concordou. Quem abriu sem internet aparece como lido quando o celular volta a se conectar."**

Mensagem pronta do WhatsApp (C-6): **"Olá, {primeiro nome}! A Diretoria publicou o comunicado “{título}” no app da feira. Quando puder, abra em Comunicados."** O link é `https://wa.me/{dígitos do telefone}?text=...`, aberto numa aba nova (`noopener noreferrer`), como os outros botões de WhatsApp do sistema.

---

## 8. Orçamento de bundle e acessibilidade
- O painel fica dentro da tela de Comunicados da Diretoria, que já é carregada sob demanda; o JS inicial não muda. Nenhuma biblioteca nova.
- Botões e links com 48 px de altura; o botão de abrir usa `aria-expanded` e `aria-controls`; a lista é uma lista de verdade (`ul`); o número "Lido por" é texto, não só cor; tudo cabe em 360 px sem rolagem lateral.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | Com 3 associados e 1 leitura: `lidos` 1, `total` 3, `naoLeram` com os 2 que não leram, em ordem alfabética, com nome e telefone; `lidos` igual ao `count(*)` de `comunicado_leitura`; leitura repetida e leitura de outro comunicado não mudam a conta | `PainelDeLeituraIT` |
| 2 | O JSON tem só os campos da seção 5; o item da lista só `associadoId`, `nome` e `telefone` | `PainelDeLeituraIT` |
| 3 | Associado suspenso continua na conta e na lista; associado cadastrado depois da publicação também entra | `PainelDeLeituraIT` |
| 4 | Comunicado vencido e retirado respondem com a situação certa; público dá 409 `COMUNICADO_PUBLICO`; inexistente dá 404 | `PainelDeLeituraIT` |
| 5 | Feirante recebe 403; sem token, 401; resposta com `no-store` | `PainelDeLeituraIT` |
| 6 | `comunicado` só usa `api` dos outros módulos; ninguém depende dele | `ArquiteturaTest` |
| 7 | Painel: mostra "Lido por N de M associados", o texto do C-10, a lista com telefone com máscara e o link `wa.me` com a mensagem pronta; com todos lidos, a frase própria; vencido e retirado sem botão de WhatsApp e com a frase do C-3; erro com "Tentar de novo"; "Atualizar" pede de novo | `painel-de-leitura.spec.ts` |
| 8 | T-A10: "Ver quem não leu" só nos internos; abre e fecha o painel com `aria-expanded` | `comunicados-diretoria.spec.ts` |
| 9 | Acessibilidade do painel (axe, no teste de tela) | `acessibilidade.spec.ts` |
| 10 | E2E: a Diretoria publica um interno; um feirante abre o comunicado, o outro não; o painel conta o que abriu como lido, lista o outro com o botão de WhatsApp para o telefone dele e explica o "lido"; o número bate com a lista; o feirante não vê "Ver quem não leu" e recebe 403 no endereço do painel; sem rolagem lateral em 360 px | E2E `painel-de-leitura.spec.ts` |
| 11 | Regressão: comunicados da S8 e da F2-S6 e as fatias anteriores | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Transação só de leitura em `REPEATABLE READ`, para a contagem e a lista saírem da mesma fotografia | `READ COMMITTED` (uma leitura no meio faria o número não bater com a lista) |
| P-2 | O endpoint fica no `ComunicadoAdminController`, sob o mesmo prefixo | Controlador novo (mais um arquivo para o mesmo recurso) |
| P-3 | Interface nova `ContatosDosAssociados`, separada de `DadosDoAssociado` | Pôr o telefone em `DadosDoAssociado` (quebraria a promessa "nunca o telefone" que a cobrança e o feirante usam) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-12), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Quem conta no "de M" | **Todos os associados cadastrados, de qualquer status**, inclusive suspensos e quem foi cadastrado depois da publicação. É o mesmo número que a lista mostra desde a S8, e todos eles podem abrir o comunicado no app |
| **C-2** | Comunicado público tem painel? | **Não.** O associado pode ter lido na vitrine sem entrar no app, e a lista de "não leu" ficaria errada. A lista continua com a contagem que já tinha. A API responde 409 |
| **C-3** | Vencido e retirado | **O painel abre**, com a contagem e a lista, mas **sem o botão de WhatsApp**: o comunicado não aparece mais no app, então não adianta pedir para ler |
| **C-4** | Mostrar quem leu e quando? | **Não.** Só quem não leu, que é o que a US-52 pede. Menos dado pessoal na tela |
| **C-5** | O que aparece de cada pessoa | **Nome e telefone** (a Diretoria já vê os dois na lista de associados). Sem status, box ou banca |
| **C-6** | Mensagem do WhatsApp | **Mensagem pronta curta**, com o primeiro nome e o título, **sem o texto** do comunicado. A Diretoria pode mudar antes de enviar |
| **C-7** | Registrar quem foi chamado | **Não.** Nada é gravado ao abrir o painel nem ao tocar no botão (nem auditoria). O WhatsApp da Diretoria já guarda a conversa |
| **C-8** | Lista grande | **Lista inteira, sem paginação**, em ordem alfabética. A associação tem dezenas de associados, não milhares |
| **C-9** | Quando carrega | **Ao abrir o painel**, com o botão "Atualizar". Não atualiza sozinho. Só com rede, como o resto da tela da Diretoria |
| **C-10** | Texto sobre o "lido" | **Fixo e sempre visível** no painel (seção 7), incluindo o caso de quem abriu sem internet |
| **C-11** | "Chamar todos" | **Não.** Um botão por pessoa. Envio em massa é a régua automática que ficou para a Fase 3 (DF-14) |
| **C-12** | Telefone fixo | **O botão aparece igual.** O cadastro trata o telefone do associado como o WhatsApp dele; se o número não tiver WhatsApp, o próprio WhatsApp avisa |

### 10.3 Riscos
- **R-1, "lido" mal entendido:** a Diretoria pode tomar "lido" como "concordou". Mitigação: o texto do C-10 fica sempre à vista.
- **R-2, leitura atrasada:** quem abriu sem internet só conta quando o celular volta a se conectar (fila da S8). Mitigação: o texto do C-10 avisa, e o botão "Atualizar" lê de novo.
- **R-3, chamar demais:** sem registro de quem já foi chamado (C-7), a Diretoria pode chamar a mesma pessoa duas vezes. Medir no piloto se faz falta.

---

## 11. Documentação a atualizar com o código
- `docs/architecture.md`: endpoint novo em 6.6 e a interface `ContatosDosAssociados`.
- `docs/prd.md`: US-52 com o detalhe.
- `docs/manual-diretoria.md` e `docs/guia-da-associacao.md`: como ver quem não leu e chamar no WhatsApp.
- `docs/gate-de-piloto.md`: conferir o painel e o botão de WhatsApp num celular real.
- `docs/fase-2-plano.md`: F2-S10 detalhada e na `main`; Fase 2 completa.
- `docs/roadmap-fases.md`: Fase 2 completa.
- `_bmad-output/initiative-sistema-feirante-fase-2`: épico `epic-painel-de-leitura`.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código

Integrada direto na `main` em 2026-12-12, a pedido do usuário ("Pode, direto na main"), no commit `e141e83` (código, testes e documentos). Sem migration.

CI da `main` em `e141e83`: os cinco jobs verdes na primeira rodada (backend, frontend, e2e, imagens, operacao).
- **backend:** 531 testes, nenhuma falha; `PainelDeLeituraIT` com 5 testes e `ArquiteturaTest` com 20.
- **frontend:** 507 testes em 38 arquivos; `painel-de-leitura.spec.ts` com 7.
- **e2e:** 170 passaram e 12 foram pulados de propósito (jornadas só de celular ou só de computador); os dois testes de `painel-de-leitura.spec.ts` passaram no celular, e o da Diretoria também no computador.

Fica para o gate de piloto: o botão do WhatsApp num celular real (seção 3 de `docs/gate-de-piloto.md`). As escolhas C-1 a C-12 (seção 10) seguem a opção mais conservadora e ainda não foram revisadas pelo usuário. Com esta fatia, as 10 fatias da Fase 2 estão na `main` (marco M8).
