# Plano Detalhado da Fatia F2-S1 — A Diretoria troca a própria senha e cadastra outra pessoa da Diretoria

| Campo | Valor |
|---|---|
| Versão | 1.2 (**aprovado em 2026-12-11**; código no PR, aguardando revisão) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seções 2.9, 4.2 F2-S1, DF-4), `docs/prd.md` v2.0 (US-40, US-41, RN-ASS-08, RN-ASS-10, RNF-SEG-02, RNF-SEG-04, RNF-SEG-07), `docs/architecture.md` v2.0 (3.2 `usuario`, 3.5, 4.2, 4.3, 4.7, AR-1, AR-2, AR-4, AR-10), `docs/ux-tokens.md`, `docs/gate-de-piloto.md` (item 27) |
| Código lido | `main` em `3f405fc`: `Usuario`, `UsuarioRepository`, `AuthService`, `AuthController`, `DiretoriaInicializador`, `HashDeSegredo`, `JwtService`, `TokenRevogavelValidator`, `SegurancaConfig`, `AuditoriaService`, `NegocioException`, `V1__identidade_e_associacao.sql`; no frontend `app.routes.ts`, `core/auth/guards.ts`, `sessao.service.ts`, `features/admin/diretoria-layout.ts`, `entrar-diretoria.ts`, `associados/pin-gerado.ts` e `fluxo-associado.ts`; no E2E `ajudas.ts` |
| Decisões aplicadas | Plano da Fase 2 aprovado (PRD D8); **D-1** (migrations por ordem de chegada: esta é a **`V6`**); **D-3** (tokens de UX); padrão do PIN gerado da S1 (mostrado uma vez, nunca enviado) |
| Estado | **Aprovado em 2026-12-11 (21:58, horário de Brasília)**, com as 7 recomendações da seção 10.2 (Q-1 a Q-7) e as premissas P-1 a P-8. O código está num PR próprio, aguardando revisão (seção 12) |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem, a confirmar no review · **Q-n** = decisão de produto ou de escopo que precisa de você antes do código, com a minha recomendação |

---

## 1. Objetivo e escopo

### 1.1 Jornada
A pessoa da Diretoria entra e toca em **"Minha conta"**. Informa a senha atual e uma nova (pelo menos 10 caracteres) e salva. As outras sessões dela caem; a sessão atual continua, porque o app entra de novo sozinho com a senha nova, como já acontece na troca de PIN do feirante.

Depois abre **"Contas da Diretoria"**, toca em **"Nova conta"**, informa nome e e-mail da outra pessoa e escolhe **gerar** a senha inicial (ou digitar uma). A senha aparece **uma vez**, numa tela própria, para ser passada pessoalmente; o sistema não envia nada. A outra pessoa entra com o e-mail e essa senha, é **levada direto** para "Trocar senha" e só usa o sistema depois de trocar.

Na mesma lista, uma conta pode ser **desativada** (a pessoa perde a sessão na hora e não entra mais) e **reativada**. A última conta ativa não pode ser desativada.

### 1.2 Histórias

| História | Na F2-S1 |
|---|---|
| US-40 Trocar a própria senha | Completa |
| US-41 Gerir as contas da Diretoria | Completa: criar, listar, desativar, reativar e redefinir a senha de outra pessoa (Q-2 aprovada) |
| US-05 Login da Diretoria (Fase 1) | Ajustada: a resposta do login passa a dizer se a troca de senha está pendente |

### 1.3 Pronto quando (plano da Fase 2, com o recorte detalhado na seção 9)
1. Trocar a senha invalida as sessões antigas daquela conta (`versao_token`), e senha com menos de 10 caracteres é recusada (AR-1).
2. A conta nova entra e é obrigada a trocar a senha; e-mail repetido é recusado.
3. Desativar a última conta ativa é recusado; uma conta desativada não entra e perde a sessão na hora.
4. Toda ação fica na `auditoria` (quem criou, desativou ou trocou a senha de quem), sem a senha.
5. A variável `FEIRA_DIRETORIA_SENHA` serve só para a primeira conta; o `manual-diretoria.md` e o gate dizem para trocá-la no primeiro acesso.

### 1.4 Fora da F2-S1 (não construir agora)
- **Papéis diferentes** dentro da Diretoria (tesoureiro, secretário): todas as contas têm o mesmo poder (Q-7).
- **Recuperação de senha por e-mail** ou por SMS: o sistema não manda e-mail (Fase 3, I-36).
- **Editar o e-mail** de uma conta (Q-6). O nome também não muda pela tela nesta fatia [Premissa P-6].
- Autenticação em dois fatores, login social, aviso de "novo acesso" por e-mail.
- Apagar conta: só desativar, para a auditoria continuar apontando para alguém (a tabela `auditoria` referencia `usuario`).
- Qualquer mudança no login, no PIN ou nas telas do **feirante**.

### 1.5 O que muda no que já existe

| Assunto | Hoje (Fase 1) | Com a F2-S1 |
|---|---|---|
| `db/migration` | `V1` a `V5` | **`V6__contas_da_diretoria.sql`** (única migration nova) |
| `usuario` | Sem nome; o `/auth/me` da Diretoria devolve o e-mail como nome | Coluna `nome`; `/auth/me` devolve o nome |
| `POST /auth/diretoria/login` | `accessToken`, `expiraEm` | Mais `deveTrocarSenha` |
| `AuthService` | Troca de PIN só do feirante | Troca de senha da Diretoria (`PUT /auth/senha`) |
| `SegurancaConfig` | `PUT /auth/pin` para FEIRANTE | Entra `PUT /auth/senha` para DIRETORIA; `/admin/contas/**` já cai em `/admin/**` |
| Conta com troca pendente | Só o frontend do feirante segura (`trocaDePinGuard`) | **Q-1:** o servidor também segura a Diretoria |
| `DiretoriaInicializador` | Cria a primeira conta | Igual, e grava o nome padrão "Diretoria" [Premissa P-2] |
| `DiretoriaLayout` | 6 itens no menu e "Sair" | Ganha **"Contas"** no menu e **"Minha conta"** na barra |
| `guards.ts` | `diretoriaGuard` só confere a sessão | Também manda para "Trocar senha" quando a troca está pendente |
| Feirante, vitrine, cobrança, reserva, comunicado | n/a | **Não mudam** |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Base e linha de base.** Branch nova a partir da `main` com o plano da Fase 2. Medir e anotar no PR a contagem de testes (backend, frontend, E2E) e o JS inicial (`npm run check:bundle`). Confirmar que `db/migration` termina na `V5` | Números anotados; `MigracaoIT` lista V1 a V5 |
| 2 | **Migration 6** (seção 3) | `MigracaoIT` estendido: coluna, `CHECK`, conta antiga recebe o nome |
| 3 | **Regra pura de senha** (`PoliticaDeSenha`): tamanho mínimo e máximo, diferente da atual. Gerador de senha inicial | `PoliticaDeSenhaTest`, `GeradorDeSenhaTest` (unitários) |
| 4 | **Domínio:** métodos de `Usuario` para desativar, reativar e redefinir, todos incrementando `versao_token` | `UsuarioTest` |
| 5 | **Troca da própria senha** (`PUT /auth/senha`) e `deveTrocarSenha` no login | `TrocaDeSenhaDiretoriaIT` |
| 6 | **Contas** (`/admin/contas`): listar, criar, desativar, reativar (e redefinir, se Q-2) com auditoria | `ContasDaDiretoriaIT`, `AuditoriaContasIT` |
| 7 | **Última conta ativa** sob concorrência | `UltimaContaAtivaConcorrenteIT` |
| 8 | **Troca pendente no servidor** (se Q-1) | `TrocaPendenteDiretoriaIT` |
| 9 | **Arquitetura:** nada novo fora de `auth`; regras antigas intactas | `ArquiteturaTest` verde |
| 10 | **Frontend, base:** tipos e métodos no `ApiService`; sessão da Diretoria guarda `deveTrocarSenha`; guarda de rota | Specs de sessão e guardas |
| 11 | **Frontend, telas:** T-A11 Trocar senha, T-A12 Contas, T-A13 Senha gerada | Specs de cada tela; `acessibilidade.spec.ts` e `tokens-ux.spec.ts` verdes |
| 12 | **E2E** (seção 9) | Verde contra a stack real, nos projetos celular e computador |
| 13 | **Documentação:** `manual-diretoria.md`, `gate-de-piloto.md` (item 27), `operacao.md`, e fechar este documento com o estado | Revisão por leitura |
| 14 | **Suítes completas** (backend com `-Duser.timezone=UTC` no JDK 25, frontend, build com limite de bundle, E2E) | Tudo verde, JS inicial sem crescer (seção 8) |

---

## 3. Banco de dados: migration 6 (`V6__contas_da_diretoria.sql`)

### 3.1 Conclusão: uma migration pequena
A tabela `usuario` já tem tudo o que as contas precisam (`perfil`, `login`, `senha_hash`, `deve_trocar_senha`, `tentativas_falhas`, `bloqueado_ate`, `versao_token`, `ativo`). Falta só o **nome** da pessoa da Diretoria.

```sql
ALTER TABLE usuario ADD COLUMN nome varchar(120);
UPDATE usuario SET nome = 'Diretoria' WHERE perfil = 'DIRETORIA' AND nome IS NULL;
ALTER TABLE usuario ADD CONSTRAINT ck_usuario_nome_diretoria
    CHECK (perfil <> 'DIRETORIA' OR (nome IS NOT NULL AND length(btrim(nome)) > 0));
```

- O feirante continua **sem** `nome` em `usuario`: o nome dele mora em `associado` e não se duplica [Premissa P-1].
- O e-mail continua em `login`, com o `UNIQUE (login)` que já existe. Como o feirante usa o telefone em E.164 no mesmo campo, um e-mail nunca colide com um telefone.
- Nenhum índice novo: a lista de contas da Diretoria tem poucas linhas.

### 3.2 O que não entra
- Tabela de papéis ou permissões (Q-7).
- Histórico de senhas para impedir repetir uma senha antiga [Premissa P-4].

---

## 4. Backend (módulo `auth`)

Tudo fica no módulo `auth`, que já é dono de `usuario`. Nenhum outro módulo muda e nenhuma dependência nova aparece entre módulos.

| Peça | O que faz |
|---|---|
| `PoliticaDeSenha` (novo, `auth.domain`) | Senha com **10 a 128 caracteres** (contados como o usuário vê, não em bytes), diferente da atual. Sem regra de "letra maiúscula e número" [Premissa P-3] |
| `GeradorDeSenha` (novo, `auth.service`) | Senha inicial de **12 caracteres** com `SecureRandom`, em grupos de 4 separados por hífen, sem letras e números que se confundem (0/O, 1/l/I). Ex.: `kq7m-x4tz-9hwr` |
| `Usuario` | Ganha `nome`, `desativar(agora)`, `reativar(agora)` e `redefinirSenha(hash, agora)`. **Todos incrementam `versao_token`**, o que derruba as sessões abertas (o `TokenRevogavelValidator` já confere `ativo` e `versao_token` a cada requisição). `reativar` zera o bloqueio |
| `UsuarioRepository` | `listarDiretoria()` em ordem de nome; `travarDiretoriaAtiva()` com `SELECT ... FOR UPDATE` nas contas ativas da Diretoria, usado antes de desativar (seção 6.3) |
| `AuthService` | `trocarSenha(usuarioId, atual, nova)`; `loginDiretoria` passa a devolver `deveTrocarSenha`; `eu` devolve `usuario.nome` para a Diretoria |
| `ContasDaDiretoriaService` (novo) | Listar, criar, desativar, reativar (e redefinir, se Q-2), com auditoria na mesma transação |
| `ContasDaDiretoriaController` (novo, `auth.web`) | `/api/v1/admin/contas` |
| `TrocaPendenteFiltro` (novo, se Q-1) | Para token da Diretoria com troca pendente, só deixa passar `GET /auth/me` e `PUT /auth/senha`; o resto recebe 403 `TROCA_DE_SENHA_PENDENTE` |
| `DiretoriaInicializador` | Igual ao de hoje, mais o nome "Diretoria". Continua criando **só** quando não existe nenhuma conta da Diretoria, ativa ou não |

---

## 5. Contratos de API (prefixo `/api/v1`)

### 5.1 Conta própria (perfil `DIRETORIA`)

| Método e caminho | Corpo | Resposta |
|---|---|---|
| `POST /auth/diretoria/login` (muda) | `{ email, senha }` | `200 { accessToken, expiraEm, deveTrocarSenha }` |
| `PUT /auth/senha` (novo) | `{ senhaAtual, senhaNova }` | `204`. O token usado deixa de valer; o app entra de novo com a senha nova [Premissa P-5] |
| `GET /auth/me` (muda só o conteúdo) | n/a | `nome` passa a ser o nome da pessoa; `deveTrocarPin` continua com esse nome no JSON por compatibilidade e vale também para a senha da Diretoria |

### 5.2 Contas (perfil `DIRETORIA`, `/admin/**`)

| Método e caminho | Corpo | Resposta |
|---|---|---|
| `GET /admin/contas` | n/a | `200 [{ id, nome, email, ativa, deveTrocarSenha, criadaEm, voce }]`, ativas primeiro, depois por nome. `voce` marca a conta do próprio token. Sem paginação (poucas linhas) |
| `POST /admin/contas` | `{ nome, email, senhaInicial? }` | `201 { id, senhaGerada? }`. Sem `senhaInicial`, o servidor gera e devolve **uma vez** em `senhaGerada`. Com `senhaInicial`, ela passa pela política e não volta na resposta |
| `PUT /admin/contas/{id}/ativa` | `{ ativa: true \| false }` | `204`. Valor absoluto: repetir não muda nada e não grava outra auditoria |
| `POST /admin/contas/{id}/senha` (só se Q-2) | `{ senhaInicial? }` | `200 { senhaGerada? }`, como na criação; a conta volta a exigir troca e perde as sessões |

### 5.3 Códigos de erro novos

| Código | HTTP | Mensagem |
|---|---|---|
| `SENHA_FRACA` | 422 | "A senha precisa ter pelo menos 10 caracteres." (ou "A senha nova precisa ser diferente da atual.") |
| `EMAIL_JA_CADASTRADO` | 409 | "Já existe uma conta com este e-mail." |
| `ULTIMA_CONTA_ATIVA` | 409 | "Esta é a última conta ativa da Diretoria e não pode ser desativada." |
| `PROPRIA_CONTA` | 409 | "Você não pode desativar a sua própria conta." (Q-3) |
| `CONTA_NAO_ENCONTRADA` | 404 | "Conta não encontrada." (inclui o id de um feirante: `/admin/contas` só enxerga contas da Diretoria) |
| `TROCA_DE_SENHA_PENDENTE` | 403 | "Troque a sua senha para continuar." (Q-1) |

A senha atual errada em `PUT /auth/senha` responde `401 CREDENCIAIS_INVALIDAS` ("Senha atual incorreta.") e **conta para o bloqueio** de 5 falhas, como a troca de PIN.

---

## 6. Regras

### 6.1 Senha
- 10 a 128 caracteres; espaços contam; nada de regra de composição (P-3).
- A nova precisa ser diferente da atual.
- Guardada como hoje: HMAC com o pepper e BCrypt custo 11 (`HashDeSegredo`). Nunca em log, auditoria, URL ou mensagem de erro (INV-3).

### 6.2 Sessões
- Trocar a própria senha, ter a senha redefinida, ser desativada ou reativada: **`versao_token` + 1**. Toda sessão aberta daquela conta cai na próxima requisição (401 `NAO_AUTENTICADO`).
- O token da Diretoria continua valendo 8 horas (AR-4).

### 6.3 Última conta ativa e a própria conta
- Desativar só passa se, **depois** da mudança, ainda houver pelo menos uma conta ativa da Diretoria.
- Duas pessoas desativando uma à outra no mesmo instante não podem deixar a associação sem ninguém. Por isso a desativação trava as linhas das contas ativas da Diretoria (`FOR UPDATE`) antes de contar. A segunda transação espera a primeira e recebe `ULTIMA_CONTA_ATIVA`.
- Desativar a própria conta é recusado (Q-3). Isso também evita se trancar fora por engano.

### 6.4 Troca pendente
- Conta criada pela Diretoria nasce com `deve_trocar_senha = true`. A conta inicial, criada pela variável de ambiente, **não** (Q-4). *Revisto em 14/12/2026 (SEG-01, `docs/correcoes-revisao-seguranca.md`): a conta inicial também nasce com a troca obrigatória.*
- O frontend leva a pessoa para "Trocar senha" antes de qualquer outra tela. Com a Q-1, o servidor também recusa as rotas de `/admin/**` enquanto a troca estiver pendente, porque quem criou a conta conhece a senha inicial.

### 6.5 E-mail
- Guardado em minúsculas e sem espaços nas pontas, como no login de hoje. Formato conferido com `@Email` do Bean Validation e até 160 caracteres (o tamanho de `login`). Hoje o login só confere que não está em branco; a criação de conta é mais estrita porque grava o e-mail.
- Repetido (mesmo de conta desativada) é recusado: quem volta é reativado, não recriado.

### 6.6 Auditoria (`auditoria`, entidade `usuario`)
- Ações: `CONTA_CRIADA`, `CONTA_DESATIVADA`, `CONTA_REATIVADA`, `SENHA_TROCADA` (pela própria pessoa) e `SENHA_REDEFINIDA` (Q-2).
- `entidade_id` é a conta afetada; `usuario_id` é quem fez. O `detalhe` não leva senha, e-mail nem nome [Premissa P-7].
- Login, falha de login e bloqueio **não** entram na auditoria (já não entram hoje).

---

## 7. Interface

Mesmos tokens de `docs/ux-tokens.md`, alvos de 48 px, estado com texto e ícone, mensagens em português simples. Todas as telas novas da Diretoria cabem em 360 px.

### 7.1 T-A11 Trocar senha (`/diretoria/minha-conta`)
- Campos "Senha atual", "Senha nova" e "Repita a senha nova", cada um com botão "Mostrar".
- Abaixo do campo novo, a regra em texto: "Pelo menos 10 caracteres. Uma frase curta é uma boa senha."
- Com troca pendente, a tela abre sozinha depois do login, com o aviso "Antes de continuar, troque a senha que você recebeu", sem menu e com "Sair" disponível.
- Ao salvar: "Senha trocada", e o app entra de novo com a senha nova. Erros 401, 422 e bloqueio viram mensagem ao lado do campo.

### 7.2 T-A12 Contas da Diretoria (`/diretoria/contas`)
- Lista com nome, e-mail, selo **"Ativa"** ou **"Desativada"** (texto e ícone), selo **"Troca de senha pendente"** quando houver e a marca **"Você"** na própria conta.
- Botão "Nova conta" abre o formulário: nome, e-mail, e a escolha "Gerar senha" (padrão) ou "Digitar senha".
- "Desativar" pede confirmação: "Nome perde o acesso agora, inclusive se estiver usando o sistema. Você pode reativar depois." Na própria conta e na última ativa, o botão não aparece, e a regra está escrita na tela.
- "Reativar" não pede confirmação.
- "Redefinir senha" (Q-2) pede confirmação e leva à T-A13.

### 7.3 T-A13 Senha gerada (`/diretoria/contas/senha-gerada`)
- Mostra o e-mail e a senha em fonte grande, com "Copiar senha", e o texto: "Passe esta senha pessoalmente. Ela não será mostrada de novo e o sistema não a envia para ninguém. No primeiro acesso, a pessoa vai trocar a senha."
- Como a tela de PIN gerado da S1: a senha fica só na memória; recarregar a página volta para a lista sem mostrar a senha de novo.

### 7.4 Sem rede
As telas da Diretoria continuam só online, como na Fase 1: sem fila e sem cache. Sem conexão, a ação mostra "Sem conexão. Tente novamente." e nada é dado como salvo (INV-10).

---

## 8. Orçamento de bundle e acessibilidade

- As três telas são rotas da Diretoria carregadas sob demanda. O **JS inicial não deve crescer** (variação ≤ 2 KB) e nenhum chunk novo entra no carregamento inicial.
- `acessibilidade.spec.ts` (jsdom) e o E2E de axe passam a incluir T-A11, T-A12 e T-A13.

---

## 9. Critérios de aceite e onde são provados

Testes de integração com Testcontainers (PostgreSQL), `mvn -B verify -Duser.timezone=UTC` no JDK 25, `RelogioDeTeste`.

| # | Critério (passos verificáveis) | Teste |
|---|---|---|
| 1 | **Migration:** `V6` é o único arquivo novo; aplica em banco vazio e em banco com a conta inicial (que recebe o nome "Diretoria"); conta da Diretoria sem nome é recusada pelo `CHECK`; feirante sem nome é aceito | `MigracaoIT` |
| 2 | **Política:** 9 caracteres recusa; 10 aceita; 129 recusa; nova igual à atual recusa; acentos e espaços contam como caracteres | `PoliticaDeSenhaTest` |
| 3 | **Gerador:** 12 caracteres fora os hífens, só do alfabeto sem ambíguos, passa na política, mil gerações sem repetir | `GeradorDeSenhaTest` |
| 4 | **Trocar a própria senha:** 204; o token antigo recebe 401 na chamada seguinte; login com a senha nova funciona e com a antiga não; senha atual errada dá 401 e conta para o bloqueio (5 erros bloqueiam 15 min); feirante recebe 403; sem token 401; auditoria `SENHA_TROCADA` sem senha | `TrocaDeSenhaDiretoriaIT` |
| 5 | **Login:** `deveTrocarSenha` vem `true` para conta criada pela Diretoria e `false` depois da troca e para a conta inicial | `TrocaDeSenhaDiretoriaIT` |
| 6 | **Criar:** com senha gerada devolve `senhaGerada` que funciona no login; com senha digitada não a devolve; e-mail repetido (inclusive de conta desativada, e em maiúsculas) dá 409; senha fraca dá 422; nome em branco ou e-mail inválido dá 400; feirante 403; auditoria `CONTA_CRIADA` | `ContasDaDiretoriaIT` |
| 7 | **Listar:** só contas da Diretoria, nunca feirantes; ativas primeiro; `voce` só na conta do token; sem `senha_hash` na resposta | `ContasDaDiretoriaIT` |
| 8 | **Desativar:** a sessão aberta da conta desativada recebe 401 na chamada seguinte; login dela falha com a mensagem genérica de sempre; repetir dá 204 sem nova auditoria; a própria conta dá 409 `PROPRIA_CONTA`; id de feirante ou inexistente dá 404 | `ContasDaDiretoriaIT` |
| 9 | **Última ativa:** com duas contas ativas, A desativa B e depois não consegue se desativar (Q-3) nem ser desativada por ninguém; o banco nunca fica com zero contas ativas | `ContasDaDiretoriaIT` |
| 10 | **Concorrência:** com duas contas ativas, A desativa B e B desativa A **ao mesmo tempo**: uma passa, a outra recebe 409, e sobra uma conta ativa | `UltimaContaAtivaConcorrenteIT` |
| 11 | **Reativar:** a conta volta a entrar com a mesma senha; bloqueio zerado; auditoria `CONTA_REATIVADA` | `ContasDaDiretoriaIT` |
| 12 | **Redefinir (Q-2):** a senha antiga deixa de valer, a nova funciona, a troca volta a ser exigida, as sessões caem; auditoria `SENHA_REDEFINIDA` | `ContasDaDiretoriaIT` |
| 13 | **Troca pendente no servidor (Q-1):** com troca pendente, `/admin/associados` dá 403 `TROCA_DE_SENHA_PENDENTE`; `/auth/me` e `PUT /auth/senha` funcionam; depois da troca tudo abre; o feirante não muda | `TrocaPendenteDiretoriaIT` |
| 14 | **Auditoria:** cada ação grava uma linha com autor e data; o `detalhe` não contém senha, e-mail nem nome; nenhuma linha de log contém a senha (captura do log no teste) | `AuditoriaContasIT` |
| 15 | **Inicializador:** com uma conta da Diretoria **desativada** e nenhuma ativa (cenário impossível pela regra, forçado no banco), não cria outra; com o banco vazio cria uma, com nome, sem troca pendente | `DiretoriaInicializadorIT` (novo) |
| 16 | **Arquitetura:** nenhuma dependência nova entre módulos | `ArquiteturaTest` |
| 17 | **Frontend, sessão e guardas:** login com `deveTrocarSenha` manda para T-A11; com a troca feita, T-A11 sem pendência continua acessível por "Minha conta"; 401 depois de desativada volta para a entrada da Diretoria com "Sua sessão acabou. Entre de novo." | `guards.spec.ts` e `sessao.service.spec.ts` (novos) |
| 18 | **T-A11:** confirmação diferente da nova é barrada na tela; regra de 10 caracteres mostrada antes do envio; erros 401, 422 e 423 (bloqueio) viram mensagem | `trocar-senha.spec.ts` |
| 19 | **T-A12 e T-A13:** selos com texto e ícone; botão "Desativar" ausente na própria conta e na última ativa; diálogo de desativação; senha gerada some ao recarregar | `contas-diretoria.spec.ts`, `senha-gerada.spec.ts` |
| 20 | **Acessibilidade e contraste:** as telas novas passam no axe, nos pares de contraste e no alvo de toque, em 360 px | `acessibilidade.spec.ts`, `tokens-ux.spec.ts`, E2E axe |
| 21 | **E2E, conta nova (celular e computador):** a conta inicial cria a conta B com senha gerada; B entra noutra aba, cai em "Trocar senha", troca, abre Associados; sai e entra com a senha nova; a senha gerada não entra mais | E2E `contas-diretoria.spec.ts` |
| 22 | **E2E, desativar:** com B logada noutra aba, a conta inicial desativa B; a aba de B volta para a entrada na próxima navegação; B não entra mais; a conta inicial reativa B e B entra de novo | E2E `contas-diretoria.spec.ts` |
| 23 | **E2E, trocar a própria senha:** feito **na conta B**, nunca na conta inicial (seção 9.1) | E2E `contas-diretoria.spec.ts` |
| 24 | **JS inicial** sem crescer além de 2 KB e sem chunk novo no carregamento inicial | `npm run build` (com `check-bundle`) |
| 25 | **Regressão:** suítes da Fase 1 e E2E existentes seguem verdes, com a mesma conta inicial e a mesma senha | Suítes completas |

### 9.1 E2E [Premissa P-8]
Todos os E2E da Fase 1 entram com a **conta inicial** e a senha de `e2e/.env.e2e`. Por isso os testes novos **nunca** trocam a senha da conta inicial nem a desativam: criam contas próprias com e-mail único (`diretoria-<sufixo>@e2e.local`) e mexem só nelas. As contas criadas ficam no banco de E2E, como os associados de hoje. A regra da "última conta ativa" não é reproduzível no E2E (há sempre a conta inicial); ela fica nos critérios 9 e 10.

---

## 10. Premissas e decisões abertas

### 10.1 Premissas (mecânica, confirmar no review)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | `nome` só para a Diretoria em `usuario`; o feirante segue com o nome em `associado` | Duplicar o nome do feirante em `usuario` |
| P-2 | A conta já existente e a criada pela variável recebem o nome "Diretoria"; a variável de nome não é criada | Nova variável `FEIRA_DIRETORIA_NOME` |
| P-3 | Só tamanho (10 a 128), sem regra de composição; a tela sugere uma frase curta | Exigir maiúscula, número e símbolo |
| P-4 | Sem histórico de senhas antigas, só "diferente da atual" | Guardar as últimas N |
| P-5 | Depois de trocar a senha, o app entra de novo sozinho, igual à troca de PIN do feirante | O endpoint devolver um token novo |
| P-6 | Nome e e-mail não mudam pela tela nesta fatia | Tela de edição |
| P-7 | Auditoria só com ids, sem nome e sem e-mail | Gravar o e-mail para facilitar a leitura |
| P-8 | E2E nunca mexe na conta inicial (seção 9.1) | Conta inicial própria para os testes desta fatia |

### 10.2 Decisões (Q-1 a Q-7), todas aprovadas em 2026-12-11 conforme a recomendação

| # | Decisão | Minha recomendação |
|---|---|---|
| **Q-1** | O **servidor** também bloqueia a Diretoria enquanto a troca de senha está pendente? | **Sim.** Quem criou a conta conhece a senha inicial; só o bloqueio na tela deixaria a API aberta com ela. Vale só para a Diretoria, para não mexer no feirante |
| **Q-2** | Uma pessoa da Diretoria pode **redefinir a senha** de outra (esqueceu a senha)? | **Sim.** Sem isso, quem esquece a senha só volta se alguém mexer no servidor. Funciona como o PIN: senha nova mostrada uma vez e troca obrigatória. Se aprovada, entra também como critério na US-41 do PRD |
| **Q-3** | Pode **desativar a própria conta**? | **Não.** Evita se trancar fora por engano; outra pessoa desativa |
| **Q-4** | A **conta inicial** (da variável de ambiente) é obrigada a trocar a senha no primeiro acesso? | **Não forçar**, e o manual e o gate pedem a troca. Forçar quebraria os E2E e o ensaio de restauração, que usam essa conta pela API, sem ganho real: quem instala é a própria Diretoria. *Revista pela SEG-01: agora força; os E2E e o ensaio de restauração fazem a troca pela API.* |
| **Q-5** | A senha inicial pode ser **digitada** além de gerada? | **Sim, os dois, com "Gerar" como padrão**, como o PIN da S1 |
| **Q-6** | **Mudar o e-mail** de uma conta? | **Fora desta fatia.** Quem troca de e-mail ganha uma conta nova e a antiga é desativada |
| **Q-7** | Todas as contas da Diretoria têm o **mesmo poder**? | **Sim.** Papéis diferentes (tesoureiro, secretário) só se a associação pedir |

### 10.3 Riscos
- **R-1, Diretoria trancada fora:** se a única pessoa ativa esquecer a senha e a Q-2 não existir, só um acesso ao servidor resolve. Mitigação: Q-2 e a recomendação, no manual, de ter **pelo menos duas contas ativas**.
- **R-2, senha inicial vista por quem cria:** mitigada pela troca obrigatória (Q-1).
- **R-3, conta compartilhada continua:** nada impede duas pessoas de usar a mesma conta. O manual passa a dizer "uma conta por pessoa"; a auditoria só ajuda se for assim.

---

## 11. Documentação a atualizar com o código
- `docs/manual-diretoria.md`: trocar a senha, criar e desativar contas, ter pelo menos duas contas ativas, uma conta por pessoa.
- `docs/gate-de-piloto.md`, item 27: trocar `FEIRA_DIRETORIA_SENHA` no primeiro acesso por "Minha conta" (tira o "se o fluxo permitir; confirmar").
- `docs/operacao.md`: a variável só cria a primeira conta; o que fazer se todas as pessoas esquecerem a senha (redefinir pelo banco, passo a passo, só se a Q-2 não bastar).
- `docs/architecture.md` (3.5): nota da `V6`, como as fatias da Fase 1 fizeram.
- Este documento: estado, números da linha de base e diferenças do código.

---

## 12. Resultado do código (2026-12-12)

**Estado:** código pronto num PR próprio, aguardando revisão. Nada é mesclado sem pedido do usuário.

### 12.1 Números
| Medida | Antes | Depois |
|---|---|---|
| Testes do backend (`mvn verify`) | 351 | 383, todos passando |
| Testes do frontend (`ng test`) | 352 | 394, todos passando |
| E2E | — | +4 testes em `contas-diretoria.spec.ts`, nos projetos celular e computador; mais 3 rotas na auditoria axe |
| JS inicial (gzip) | 85,0 KB | 85,3 KB (limite: +2 KB); a tela de contas fica num pedaço à parte de 2,8 KB |

Rodada local do E2E completo: 133 passaram. O teste `sair-limpa.spec.ts` (feirante offline) falhou nesta máquina nos dois projetos, e falha igual com o frontend da base (`b2c330f`) servido do mesmo jeito; no CI da `main` ele passa. É o servidor local de teste, não esta fatia.

### 12.2 Diferenças em relação ao plano
- **Redefinir senha** (US-41) só gera a senha; não oferece digitar uma. A senha gerada aparece uma vez, como na conta nova.
- **Nova conta** é uma rota à parte (`/diretoria/contas/nova`), não um formulário dentro da lista.
- Os testes de rota e sessão ficaram em `core/auth/guards.spec.ts` e `core/auth/sessao.service.spec.ts`.
- Se a pessoa recarregar a página antes de trocar a senha pendente, o app não guarda o e-mail: depois da troca, pede para entrar de novo com a senha nova ("Senha trocada. Entre com a senha nova.").
- Continua sem resgate quando **ninguém** da Diretoria consegue entrar (risco R-1): o manual pede pelo menos duas contas ativas e o `docs/operacao.md` diz que, nesse caso, é preciso ajuda técnica.
