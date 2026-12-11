# Plano Detalhado da Fatia S4 — O cliente reserva sem cadastro e o feirante responde, sem duplicar se a rede cair

| Campo | Valor |
|---|---|
| Versão | 1.0 (**para revisão, antes do código**) |
| Data | 2026-12-11 |
| Autoria | Registro a pedido do usuário |
| Base | `docs/po-execution-plan.md` (seção 3.3, S4), `docs/prd.md` v1.2 (US-30, 31, 32, 34, 35, RN-RES, RNF-SEG-08), `docs/architecture.md` (3.2, 3.4, 3.5, 4.4, 5.3, 5.4, 6.9), `docs/ux-tokens.md`, `docs/s3-banca-e-vitrine.md` |
| Decisões aplicadas | D-1 (migration 3, por ordem de chegada), **Q-2 respondida em 11/12: WhatsApp comercial começa vazio**, **Q-4 (parte da S4) respondida em 11/12: a configuração nasce só com o limite de reservas pendentes** |
| Estado | **Implementada, aguardando validação (sem commit).** Backend 206 testes, frontend 202 testes e E2E (20 cenários da reserva) passando |
| Convenção | **[Premissa]** = escolha de mecânica onde o plano não decide, a confirmar no review · **Pergunta aberta** = decisão de produto, sem palpite |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O cliente abre a página de uma banca, escolhe produtos disponíveis e informa quantidade livre, nome, telefone e horário de retirada. Lê o aviso de privacidade e envia, sem cadastro, e recebe um **código**. Se a rede cair no meio, reenvia e **não cria reserva duplicada**. O feirante vê a reserva, confirma ou recusa (também sem rede, pela fila da S3) e avisa o cliente pelo WhatsApp com uma mensagem pronta. Depois da retirada, marca como concluída.

### 1.2 Histórias

| História | Na S4 |
|---|---|
| US-30 Criar reserva | Completa |
| US-31 Bloquear reservas indevidas | **Parcial:** suspenso, sem dia de feira e sem produto disponível. **Tolerância esgotada fecha na S7** (plano do PO, seção 2) |
| US-32 Responder reservas | Completa, com a fila |
| US-34 Concluir reserva | Completa |
| US-35 Contato rápido por WhatsApp | Completa: mensagem inicial com o nome da banca (o botão já existe desde a S3) |
| US-33 Expirar, US-36 Anonimizar | **S5.** A S4 só grava os campos que elas usam |

### 1.3 Pronto quando (plano do PO)
1. O cliente reserva sem cadastro e recebe um código. Reenviar com a mesma chave devolve **a mesma reserva**. Mesma chave com corpo diferente é rejeitada.
2. A quarta reserva pendente do mesmo telefone na mesma banca é recusada com mensagem clara. Passar do limite de requisições devolve "tente mais tarde".
3. Banca de associado `suspenso` não aceita reserva. Horário fora do funcionamento e dia de feira inexistente são recusados com mensagem clara.
4. O feirante confirma com a rede desligada: a ação fica "Pendente de envio" e conclui ao religar. Confirmar de novo não muda nada.
5. O botão de WhatsApp da banca abre a conversa. Sem número cadastrado, o botão não aparece.

### 1.4 Fora da S4 (não construir agora)
Expiração automática e anonimização (S5). Tolerância de inadimplência (S7). Página de acompanhamento e aviso automático ao cliente (excluídos no PRD, PM-11). Estoque, carrinho multi-banca, conta de cliente, pagamento (Fase 2). Tela de pendências da fila (S9). Valor por box, vencimento, chave Pix e demais campos da configuração (S6).

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Migration 3** (`V3__reservas.sql`): `configuracao_associacao` (só o limite), `reserva`, `reserva_item` | Sobe do zero. O `MigracaoIT` passa a esperar as três tabelas |
| 2 | **Interface do `feirante`** para a reserva (`feirante.api.BancaParaReserva`): banca visível, WhatsApp, produtos disponíveis. E `associacao.api` para o próximo dia de feira | `ArquiteturaTest` verde com o módulo `reserva` |
| 3 | **Criação pública** (`POST /public/bancas/{id}/reservas`) com `Idempotency-Key`, hash do corpo, validações, limite de 3 pendentes e campo isca | Reenvio devolve a mesma reserva. Corpo diferente dá 409 |
| 4 | **Limite por IP** da reserva (5/min e 20/h) reaproveitando o filtro da S1 e da S3 | 6ª requisição no minuto devolve 429 |
| 5 | **Respostas do feirante** (lista, detalhe, confirmar, recusar, concluir) com máquina de estados e `mensagemSugerida` | Repetir a ação dá 200 sem mudar. Ação incompatível dá 409 |
| 6 | **Tela da reserva do cliente** (T-C3) com reenvio automático e formulário preservado | Rede cai no meio: o formulário continua preenchido e a chave é a mesma |
| 7 | **Telas do feirante** (T-F7, T-F8) e **ações na fila** (confirmar, recusar, concluir) | "Pendente de envio" vira "Enviado" ao religar |
| 8 | **Mensagem sugerida de WhatsApp** na banca (US-35) | Botão aparece só com número |
| 9 | **Testes E2E**, fechamento do documento e do épico | CI verde |

---

## 3. Migration 3 (`V3__reservas.sql`)

Conteúdo da Arquitetura 3.2, sem mudar tabela, coluna ou índice, **com uma exceção registrada em P-2**.

| Tabela | Colunas | Constraints e índices |
|---|---|---|
| `configuracao_associacao` | `id` (sempre 1) · `limite_reservas_pendentes` int default 3 · `atualizado_em` | `CHECK id = 1` · `CHECK limite_reservas_pendentes >= 1`. A linha única é inserida na migration |
| `reserva` | `id` · `codigo` char(8) · `banca_id` FK · `dia_feira` date · `retirada_horario` time · `fechamento_em` timestamptz · `estado` · `cliente_nome` null · `cliente_telefone` null · `observacao` varchar(300) null · `anonimizado_em` null · `chave_idempotencia` uuid · `hash_requisicao` char(64) · `criado_em`, `atualizado_em`, `respondido_em` | Todos os da Arquitetura 3.2: `UNIQUE (codigo)`, `UNIQUE (chave_idempotencia)`, o `CHECK` de anonimização, e os quatro índices (banca/estado/dia, expiração, LGPD, limite por telefone) |
| `reserva_item` | `id` · `reserva_id` FK · `produto_id` FK · `nome_produto` · `quantidade` varchar(30) · `ordem` | `(reserva_id)` |

- **[Premissa P-2] Configuração só com o limite.** Pela resposta de Q-4, a tabela nasce só com `limite_reservas_pendentes`. A S6 acrescenta valor por box, vencimento, tolerância, chave Pix e WhatsApp da associação **numa migration própria**. A Arquitetura 3.2 lista tudo junto, então vale uma nota lá. Quem decide os valores iniciais e o que fazer sem valor configurado é a S6.
- **Código da reserva:** 8 caracteres de um alfabeto sem ambiguidade (sem `0`, `O`, `1`, `I`, `L`), gerado pela aplicação. Colisão é tentada de novo até 3 vezes.
- **Estados** gravados como texto em maiúsculas, com `CHECK` nos seis valores.

---

## 4. Módulos do backend

| Pacote | O que a S4 cria | Depende de |
|---|---|---|
| `reserva` (novo) | Reserva, itens, máquina de estados, idempotência, limite de pendentes, mensagem sugerida. Controladores `/public/bancas/{id}/reservas` e `/feirante/reservas` | `feirante.api`, `associacao.api` |
| `feirante.api` | `BancaParaReserva`: dada uma banca, diz se ela está visível, qual o WhatsApp, o associado dono e quais produtos estão disponíveis | n/a |
| `associacao.api` | `ProximoDiaDeFeira`: próxima feira aberta (data, abertura, fechamento) | n/a |
| `auth` / `shared` | Reaproveita o filtro de limite por IP, o relógio injetável e `Telefone` | n/a |

Regras novas no `ArquiteturaTest`: `reserva` só usa `feirante.api` e `associacao.api`; ninguém depende de `reserva`.

---

## 5. Contratos de API (prefixo `/api/v1`)

Erros no RFC 7807 com `codigo`, como nas fatias anteriores.

### 5.1 Público (sem login)

| Método e rota | Entrada | Resposta | Erros |
|---|---|---|---|
| `POST /public/bancas/{id}/reservas` | Cabeçalho `Idempotency-Key` (UUID, obrigatório). Corpo `{clienteNome, clienteTelefone, retiradaHorario, observacao?, itens:[{produtoId, quantidade}], contato?}` | **201** `{codigo, estado, diaFeira, retiradaHorario, itens, whatsappBanca?}`. Reenvio devolve 201 igual, com `Idempotent-Replayed: true` | 400 `VALIDACAO` · 404 `BANCA_NAO_ENCONTRADA` · 409 `IDEMPOTENCY_KEY_REUSADA` · 422 `RESERVA_BLOQUEADA`, `SEM_DIA_DE_FEIRA`, `HORARIO_FORA_DO_FUNCIONAMENTO`, `LIMITE_RESERVAS_PENDENTES`, `PRODUTO_INDISPONIVEL` · 429 |

**Validações (Arquitetura 4.4 e PRD)**
- Nome do cliente 2 a 60 caracteres. Telefone no formato brasileiro, normalizado como o do associado (`^\+55[0-9]{10,11}$`, `shared.util.Telefone`). Observação até 300.
- De **1 a 20 itens**, sem produto repetido. `quantidade` é texto livre de 1 a 30 caracteres (ex.: "2 kg"), sem controle de estoque (RN-RES-02, PM-9).
- Só produtos **ativos e disponíveis da própria banca**. Qualquer outro dá `PRODUTO_INDISPONIVEL`, com o nome do produto na mensagem.
- `retiradaHorario` dentro de `[abertura, fechamento]` do próximo dia de feira (RN-RES-03).
- **Campo isca (`contato`)**: se vier preenchido, a resposta é um **201 falso**, sem gravar nada (rejeição em silêncio, Arquitetura 4.4).

**Regras de bloqueio (ordem de checagem)**
1. Banca inexistente ou oculta → **404** (não revela que existe, como RN-STA-05).
2. Associado `suspenso` → 422 `RESERVA_BLOQUEADA`. Como a banca de suspenso já é oculta (404 acima), este código só aparece se o status mudar entre abrir a página e enviar.
3. Sem dia de feira ativo → 422 `SEM_DIA_DE_FEIRA`, informando o próximo dia de funcionamento quando houver.
4. Horário fora do funcionamento → 422 `HORARIO_FORA_DO_FUNCIONAMENTO`, com abertura e fechamento na mensagem.
5. Sem produto disponível na banca → 422 `PRODUTO_INDISPONIVEL`. O botão "Reservar" nem é oferecido (US-31).
6. Telefone com o limite de pendentes na banca → 422 `LIMITE_RESERVAS_PENDENTES`. O limite é lido de `configuracao_associacao` (padrão 3).

**Idempotência (Arquitetura 5.4)**
1. O formulário gera um UUID ao abrir e o reutiliza em todas as tentativas.
2. O servidor calcula o **hash SHA-256 do corpo normalizado** e grava com a chave.
3. Mesma chave e mesmo hash → devolve a mesma reserva (201 + `Idempotent-Replayed`). Mesma chave e hash diferente → 409.
4. Duas requisições simultâneas com a mesma chave: a perdedora cai na restrição única, lê a reserva existente e responde igual.
5. **[Premissa P-3] O reenvio idêntico não conta no limite de pendentes nem consome tentativa do limite de IP além da requisição em si**, porque devolve a reserva já criada. Evita bloquear o cliente que só repetiu o envio.
6. **[Premissa P-4]** A checagem do limite por telefone e a gravação rodam na mesma transação, com bloqueio da linha da banca, para duas reservas simultâneas do mesmo telefone não furarem o limite.

**Dia da reserva**
- A reserva vale para o **próximo dia de feira aberto**, o mesmo cálculo de `GET /public/feira` (hoje conta enquanto o fechamento não passou). `dia_feira` e `fechamento_em` são gravados na criação, para os jobs da S5 não recalcularem.

**Limite por IP:** 5 por minuto e 20 por hora em `POST /public/bancas/{id}/reservas`, 429 com `Retry-After` (Arquitetura 4.4). O filtro da S1 e da S3 ganha esta terceira regra.

### 5.2 Feirante (perfil `FEIRANTE`)
Sempre o associado do token. Reserva de outra banca responde **404**, como se não existisse.

| Método e rota | Resposta | Erros |
|---|---|---|
| `GET /feirante/reservas?estado=&diaFeira=` | 200 lista `{id, codigo, estado, diaFeira, retiradaHorario, clienteNome, itens, criadoEm}`, ordenada por horário de retirada | |
| `GET /feirante/reservas/{id}` | 200 detalhe, com telefone do cliente enquanto não anonimizado | 404 |
| `POST /feirante/reservas/{id}/confirmacao` | 200 `{reserva, mensagemSugerida}`. `PENDENTE` → `CONFIRMADA`. Repetir devolve 200 sem mudar | 404 · 409 `RESERVA_EXPIRADA` ou estado incompatível |
| `POST /feirante/reservas/{id}/recusa` | 200 `{reserva, mensagemSugerida}`. `PENDENTE` → `RECUSADA`. Idem | 404 · 409 |
| `POST /feirante/reservas/{id}/conclusao` | 200. `CONFIRMADA` → `CONCLUIDA` | 404 · 409 |

- **Defesa na consulta** (Arquitetura 3.3): confirmar ou recusar compara `fechamento_em` com o relógio. Reserva vencida responde 409 `RESERVA_EXPIRADA`, mesmo antes da rotina da S5 existir.
- **[Premissa P-5] Mensagem sugerida** montada no servidor, em português, com nome do cliente, nome da banca, código, dia, horário e itens. Exemplo: "Olá, Maria! Sua reserva R7K2M9XP na banca Frutas do Zé foi confirmada para sábado, 12/12, às 09:30: 2 kg de tomate. Pode retirar na banca." O botão abre `wa.me/<telefone do cliente>?text=...`. A mensagem só existe enquanto o telefone existe (antes da anonimização).
- **Auditoria:** as escritas de reserva **não** são auditadas, pelo mesmo critério da S3 (não são status, valores nem baixas, RNF-SEG-07). `respondido_em` guarda o momento da resposta.

### 5.3 Banca pública (ajuste da S3)
- `GET /public/bancas/{id}` ganha `aceitaReserva` (booleano), para a tela mostrar ou esconder "Reservar". Verdadeiro quando há dia de feira e pelo menos um produto disponível.
- O link `wa.me` da banca passa a levar a **mensagem inicial com o nome da banca** (US-35). Sem número, o botão continua não aparecendo.

---

## 6. Resiliência

### 6.1 Reserva do cliente (não usa a fila)
Conforme a Arquitetura 5.4: um cliente anônimo pode fechar a página, então a reserva **não vai para fila em segundo plano**.
- Mostra "Enviando...", repete a tentativa **até 3 vezes** enquanto a tela está aberta, com a **mesma chave**.
- Se não conseguir, **preserva o formulário** e mostra "Sem conexão. Toque para tentar de novo".
- Erros 4xx não são repetidos: mostram a mensagem e apontam o campo.
- **[Premissa P-6]** O formulário e a chave ficam também no `sessionStorage` da aba, para um recarregamento acidental não perder o que foi digitado nem gerar uma segunda chave. Sai ao concluir ou fechar a aba. O dado **não** vai para o `localStorage` nem para o IndexedDB (dado pessoal de cliente anônimo no aparelho).

### 6.2 Ações do feirante (usam a fila da S3)
Confirmar, recusar e concluir entram na fila FIFO já construída, com os mesmos tempos de espera, 4xx falhando na hora e pausa em 401. O selo "Pendente de envio" aparece na própria reserva.
- Os 409 viram motivo em português: "Esta reserva expirou" (`RESERVA_EXPIRADA`), "Esta reserva já foi respondida" (estado incompatível).
- **Recusar depois de confirmar não existe**: a máquina de estados não permite. A tela só oferece a ação certa para o estado.
- A lista de reservas do feirante é guardada no IndexedDB (limpa ao sair, como a S3), para ver e responder sem rede.

---

## 7. Telas

Seguem `docs/ux-tokens.md` (toque ≥ 48 px, texto ≥ 16 px, contraste ≥ 7:1, estado com texto e ícone) e cabem em 360 px sem rolagem lateral.

### 7.1 Rotas

| Rota | Quem | Tela |
|---|---|---|
| `/bancas/:id/reservar` | Qualquer pessoa | Reservar (T-C3) |
| `/reservas/:codigo` | Qualquer pessoa | **[Premissa P-7]** Não existe. O código é só para o cliente informar ao feirante na banca. Sem página de acompanhamento (PM-11) |
| `/reservas` | Feirante | Reservas (T-F7) |
| `/reservas/:id` | Feirante | Reserva (T-F8) |

A barra inferior do feirante ganha "Reservas" (Produtos, Reservas, Minha banca, Carteirinha). Fica **4 itens**, ainda com alvo ≥ 48 px em 360 px.

### 7.2 Telas

| Tela | Conteúdo e comportamento |
|---|---|
| **T-C2 Banca (ajuste)** | Botão grande "Reservar" quando `aceitaReserva`. Sem ele: "Esta banca não está aceitando reservas agora" com o motivo curto. O botão de WhatsApp passa a abrir com a mensagem inicial |
| **T-C3 Reservar** | Dia e horário da feira em destaque ("Retirada no sábado, 12/12, das 07:00 às 13:00"). Lista dos produtos **disponíveis**, cada um com campo de quantidade (texto livre). Nome, telefone, horário de retirada e observação. **Aviso de privacidade** visível antes do botão: "Usamos seu nome e telefone só para esta reserva. Eles são apagados em 30 dias." (RNF-SEG-08). Campo isca escondido por CSS e leitor de tela. Erros por campo. Estado "Enviando..." e "Sem conexão. Toque para tentar de novo". Sucesso: **código grande**, resumo, e botão "Falar no WhatsApp" |
| **T-F7 Reservas** | Abas ou filtro "Pendentes", "Confirmadas" e "Todas". Cada linha: horário de retirada, nome do cliente, resumo dos itens, selo de estado (texto e ícone), selo da fila. Pendentes primeiro. Estado vazio: "Nenhuma reserva ainda" |
| **T-F8 Reserva** | Código, cliente, telefone, horário, observação e itens. Dois botões grandes na metade inferior: "Confirmar" e "Recusar" (pendente) ou "Marcar como retirada" (confirmada). Depois de responder, "Avisar cliente no WhatsApp" com a mensagem pronta. Recusar pede uma confirmação curta |

### 7.3 Componentes novos em `shared/ui`
Selo de estado da reserva e campo de quantidade. O selo da fila e a faixa de conexão **já existem** desde a S3.

---

## 8. Segurança e LGPD

- `SegurancaConfig` libera só `POST /public/bancas/{id}/reservas`. Rotas `/feirante/reservas/**` exigem o perfil `FEIRANTE`. O resto segue negado por padrão.
- Nome e telefone do cliente só aparecem para o **feirante dono da banca**. Nunca em rota pública, nunca no log (nem o telefone completo, nem o nome).
- A resposta pública da reserva devolve o código e os itens, **não** devolve nome nem telefone de volta.
- O erro de limite diz "tente mais tarde" e não revela quantas reservas existem para aquele telefone além do necessário.
- O aviso de finalidade e prazo (30 dias) está no formulário. **A anonimização em si é da S5**, então a S4 **só entra em piloto junto com a S5** (ver riscos).
- O campo isca não gera log com dados do cliente.

---

## 9. Critérios de aceite e onde são provados

| # | Critério (passos verificáveis) | Backend | Frontend e E2E |
|---|---|---|---|
| 1 | O cliente reserva dois produtos, recebe o código. Reenviar a mesma requisição com a mesma chave devolve a mesma reserva e o banco tem **uma** linha. Mesma chave com outro corpo dá 409 | `ReservaCriacaoIT`, `IdempotenciaIT` (inclui duas requisições simultâneas) | `reserva-cliente.spec.ts` |
| 2 | A 4ª reserva pendente do mesmo telefone na mesma banca é recusada com mensagem clara. Outro telefone ou outra banca passa | `LimitePendentesIT` (inclui concorrência) | spec do formulário |
| 3 | A 6ª requisição no mesmo minuto devolve 429 com `Retry-After` | `LimiteReservaIT` | |
| 4 | Banca suspensa responde 404. Sem dia de feira, horário fora do funcionamento e produto indisponível são recusados com o código e a mensagem certos | `ReservaBloqueioIT` | `reserva-bloqueios.spec.ts` |
| 5 | Com a rede caindo no meio do envio, o formulário continua preenchido e o reenvio usa a mesma chave. Não cria segunda reserva | | `reserva-rede.spec.ts` |
| 6 | O feirante confirma com a rede desligada: "Pendente de envio", e ao religar "Enviado", com o estado `CONFIRMADA`. Confirmar de novo não muda nada | `RespostaReservaIT` (repetição = 200, estado incompatível = 409) | `reserva-offline.spec.ts` |
| 7 | Reserva de outra banca dá 404 para o feirante. Reserva com `fechamento_em` vencido dá 409 `RESERVA_EXPIRADA` | `RespostaReservaIT`, `ReservaPosseIT` | |
| 8 | O botão de WhatsApp abre com a mensagem e o nome da banca. Sem número, não aparece. A mensagem sugerida de confirmação sai com os dados certos | `MensagemSugeridaTest` | `whatsapp.spec.ts` |
| 9 | O campo isca preenchido devolve 201 e não grava nada | `ReservaIscaIT` | |
| 10 | O aviso de privacidade com finalidade e prazo está no formulário | | `reserva-cliente.spec.ts` |
| 11 | Todas as telas novas cabem em 360 px e passam nos testes de contraste e de alvo de toque | | `semRolagemLateral`, `tokens-ux.spec.ts`, `acessibilidade.spec.ts` |

---

## 10. Escolhas e perguntas

### 10.1 Onde o plano não decidia (todas marcadas como [Premissa] acima)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | Reserva no **próximo dia de feira**, pelo mesmo cálculo da vitrine (hoje conta até o fechamento) | Escolher o dia no formulário |
| P-2 | Configuração nasce só com o limite. O resto vem na S6, em migration própria | Criar a tabela inteira agora, com valores nulos |
| P-3 | Reenvio idêntico não conta como nova reserva pendente | Contar |
| P-4 | Limite por telefone checado na mesma transação, com bloqueio da banca | Aceitar a corrida e conferir depois |
| P-5 | Mensagem de WhatsApp montada no servidor | Montar no app |
| P-6 | Formulário e chave guardados no `sessionStorage` da aba, nunca em armazenamento durável | Só em memória |
| P-7 | Sem página para o cliente consultar a reserva. O código serve para o balcão | Página por código (excluída pelo PRD, PM-11) |
| P-8 | O feirante **suspenso** não recebe novas reservas, mas vê as que já existem | Esconder também as antigas |
| P-9 | Quantidade é texto livre de até 30 caracteres, **obrigatória** por item | Quantidade opcional |

### 10.2 Perguntas abertas
Nenhuma trava a S4. **Q-2** e **Q-4 (parte da S4)** foram respondidas. A parte da Q-4 sobre o comportamento sem valor configurado fica para a S6.

### 10.3 Riscos
- **S4 sem S5 em produção:** a S4 coleta nome e telefone de clientes, e a anonimização aos 30 dias só existe na S5. **Não liberar a S4 ao público sem a S5.** No ambiente de piloto, as duas entram juntas.
- **Reserva sem notificação:** o cliente só sabe da resposta se o feirante o avisar pelo WhatsApp (PM-11). Sem aviso, o cliente aparece na banca sem saber se foi confirmado. O PRD já registra isso; o piloto mostra se vira história nova.
- **Corrida no limite de pendentes:** coberta por P-4 e por um teste concorrente. Se o bloqueio da linha da banca pesar, a alternativa é um índice único parcial.
- **Barra inferior com 4 itens em 360 px:** conferida no teste de alvo de toque. Se ficar apertada, "Carteirinha" vai para o menu.

## 11. Diferenças entre o plano e o que foi construído

- As ações do feirante (`/confirmacao`, `/recusa`, `/conclusao`) devolvem a **reserva plana**, com `mensagemSugerida` dentro dela, em vez de `{reserva, mensagemSugerida}`.
- `GET /public/bancas/{id}` ganhou o campo `aceitaReserva` (há produto disponível e próxima feira), que a página da banca usa para mostrar "Reservar produtos" ou o aviso.
- Fora de escopo, como combinado: expiração e anonimização (S5), painel e relatórios (S6). **A S4 não deve ir a público sem a S5**, porque os dados do cliente só passam a ser apagados em 30 dias com o job da S5 (`docs/s5-expiracao-anonimizacao.md`).
- Os testes do backend precisam de `-Duser.timezone=UTC` (como no CI): o Hibernate converte as colunas `time` de `feira_dia` pelo fuso da JVM. Isso já existia antes da S4.
- Nos E2E, a reserva abre a feira todo dia, o dia todo. Como os dias de feira são globais, o teste que grava os dias em `dias-de-feira.spec.ts` pode, em tese, correr junto e fechar a feira por instantes.

