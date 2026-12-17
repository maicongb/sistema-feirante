# Plano Detalhado da Fatia F2-S9 — Acompanhamento da reserva pelo cliente

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S9, DF-12), `docs/prd.md` v2.0 (US-49, RN-RES-05, RN-RES-10, PM-11, seção 5), `docs/architecture.md` v2.0 (módulo `reserva`, 4.4 limites por IP, 5.2 cache das leituras públicas), `docs/s4-reserva.md` (código da reserva, tela de confirmação), `docs/s5-expiracao-anonimizacao.md` (estados finais e anonimização aos 30 dias) |
| Código lido | `main` em `a201952`: `CodigoDeReserva`, `EstadoReserva`, `ReservaClienteService`, `ReservaPublicaController`, `CicloDeVidaDaReserva`, `ReservaFeiranteService`, `BancaParaReserva`, `BancaParaReservaJdbc`, `LimitePorIpFilter`, `SegurancaConfig`, `CabecalhosPublicosConfig`, `FeiraProperties`, `V3__reservas.sql`, `LimiteReservaIT`, `AnonimizacaoReservaIT`; no frontend `app.routes.ts`, `api.service.ts`, `reservar.ts`, `banca-publica.ts`, `recente.ts`, `atualizado-em.ts`, `selo-reserva.ts`, `ngsw-config.json`; no E2E `reserva.spec.ts`, `ajudas.ts` |
| Decisões aplicadas | **DF-12**: página de acompanhamento por código, sem nome nem telefone, até a anonimização; continua sem aviso automático (DF-14) |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-12) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
O cliente reserva na vitrine, como hoje. A tela **"Reserva enviada"** (T-C3) passa a mostrar, abaixo do código, o botão **"Acompanhar a reserva"** e o endereço `/reserva/CODIGO` escrito por extenso, para o cliente guardar. Mais tarde, o cliente abre o link e vê a página **"Sua reserva"** (T-C4, nova): o estado (aguardando resposta, confirmada, recusada, expirada, retirada ou encerrada) com uma frase do que fazer, a banca, o dia e o horário de retirada, e os itens.

Ninguém avisa o cliente quando o estado muda (DF-12): ele abre o link quando quiser saber. O "Falar no WhatsApp" da tela de confirmação continua igual.

Com a rede ruim, a página mostra o último estado que o aparelho guardou, com **"Atualizado em dd/mm hh:mm"**, e um botão para tentar de novo.

### 1.2 Histórias

| História | Na F2-S9 |
|---|---|
| US-49 Acompanhar a reserva | Completa |

### 1.3 Pronto quando (plano da Fase 2)
1. A página não mostra nome nem telefone do cliente.
2. Código inexistente e código adivinhado em sequência caem no limite de requisições (5 por minuto por IP, como a reserva).
3. Depois da anonimização (30 dias), a página responde "Reserva não encontrada".
4. A página funciona com a rede ruim (estado guardado com "Atualizado em").

### 1.4 Fora da F2-S9 (não construir agora)
- **Aviso automático** ao cliente (push, SMS, WhatsApp oficial): DF-14, Fase 3.
- **Cancelar ou mudar a reserva** pela página. A página só mostra; para mudar, o cliente fala com a banca (C-10).
- **Lista "minhas reservas"** no aparelho ou conta de cliente (DF-16).
- **Mostrar a observação** que o cliente escreveu (C-2).
- **QR Code** do link na tela de confirmação.

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S9 |
|---|---|---|
| `db/migration` | `V1` a `V11` | **Nenhuma.** O código, o estado, a banca, os itens, o horário e `criado_em` já estão em `reserva` e `reserva_item` |
| `reserva.domain.CodigoDeReserva` | Sorteia o código | Mais `normalizar`: aceita minúsculas e espaços nas pontas e diz se o texto tem o formato de um código |
| `feirante.api.BancaParaReserva` | `doAssociado` | Mais `porId` (id e nome da banca), para a página dizer de qual banca é a reserva |
| Módulo `reserva` | Criar e responder reservas | Serviço novo `AcompanhamentoDaReserva` e `GET /public/reservas/{codigo}` |
| Limite por IP | Login, leituras públicas, fotos, criação de reserva | Mais a regra `CONSULTA_RESERVA`: 5 consultas por minuto por IP, contador próprio (`FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO`) |
| Cache das leituras públicas | `public, max-age=60` | A consulta da reserva sai com `no-store` (C-7) |
| Tela T-C3 (confirmação) | Código e WhatsApp | Mais o botão "Acompanhar a reserva" e o endereço do link |
| Rotas | — | **`/reserva/:codigo`** (T-C4, carregada sob demanda) |
| Aparelho | Nada da reserva fica guardado depois do envio | A última leitura de cada reserva aberta fica no `localStorage`, sem nome nem telefone, até a data da anonimização (C-8) |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Regra pura:** `CodigoDeReserva.normalizar` | `CodigoDeReservaTest` |
| 2 | **Banca por id** em `BancaParaReserva` | `AcompanhamentoReservaIT` |
| 3 | **Serviço e endpoint** da consulta, com `no-store` | `AcompanhamentoReservaIT` |
| 4 | **Limite por IP** da consulta | `LimiteConsultaReservaIT` |
| 5 | **Frontend:** tipo e método no `ApiService`; rota e tela T-C4; link na T-C3 | `acompanhar-reserva.spec.ts`, `reservar.spec.ts` |
| 6 | **E2E:** reservar, abrir o link, a banca confirma, o cliente vê "Confirmada"; sem rede, vê o estado guardado; código errado | `acompanhar-reserva.spec.ts` (E2E) |
| 7 | **Documentação** (seção 11) | Revisão por leitura |
| 8 | **Suítes completas** | CI da `main` |

---

## 3. Banco de dados
Nenhuma migration. A consulta usa o índice único `uk_reserva_codigo` (V3). Nada é gravado ao consultar: nem contagem de visitas, nem data da última consulta (C-9).

---

## 4. Backend

### 4.1 O código da reserva (C-1)
O código já é sorteado com `SecureRandom`, tem 8 caracteres de um alfabeto de 31 (sem 0, O, 1, I e L) e não segue sequência nenhuma: são 31⁸, cerca de 852 bilhões de códigos (perto de 40 bits). Com 5 consultas por minuto por IP, um IP que tentasse sem parar acertaria, em média, uma reserva existente a cada muitos milhares de anos, mesmo com milhares de reservas vivas. Por isso o código **não muda** nesta fatia, e nenhuma migration é necessária.

`CodigoDeReserva.normalizar(texto)` tira os espaços das pontas, passa para maiúsculas e devolve o código só se tiver exatamente 8 caracteres do alfabeto. Qualquer outra coisa responde "não encontrada" sem ir ao banco.

### 4.2 A consulta (`reserva.service.AcompanhamentoDaReserva`)
Só leitura. Para o código normalizado, lê a reserva e responde **não encontrada** quando:
- o código não tem o formato (4.1) ou não existe;
- a reserva já foi anonimizada (`anonimizado_em` preenchido); ou
- a reserva foi criada há 30 dias ou mais (`criado_em <= agora - 30 dias`), **mesmo que a rotina das 03:30 ainda não tenha passado** (C-6). Assim o link para de funcionar na hora exata em que o nome e o telefone deixam de poder ser guardados, e não até um dia depois.

Os campos lidos são só `codigo`, `estado`, `banca_id`, `dia_feira`, `retirada_horario`, `criado_em` e os itens (`nome_produto`, `quantidade`, em `ordem`). **`cliente_nome`, `cliente_telefone` e `observacao` não são lidos** (pronto 1). O nome da banca vem de `BancaParaReserva.porId`.

A banca suspensa ou fora da tolerância (oculta na vitrine) **não** esconde a reserva: o cliente continua vendo o estado da própria reserva e o nome da banca, que ele já conhece (C-5). O link "Ver a banca" leva à página pública, que diz "Banca não encontrada" como hoje.

### 4.3 Limite de requisições (pronto 2, C-3)
Regra nova `CONSULTA_RESERVA` no `LimitePorIpFilter`: conta `GET /api/v1/public/reservas/{qualquer coisa}` por IP, **5 por minuto**, num contador próprio. A consulta não gasta o limite de criação de reservas (e vice-versa). A consulta também continua contando no limite geral das leituras públicas (120 por minuto), como qualquer `GET /public`. O limite vale antes de qualquer leitura no banco, para código que existe, que não existe ou com formato errado: quem tenta códigos em sequência recebe `429` com `Retry-After` a partir da sexta tentativa no minuto.

Propriedade `feira.limite-consulta-reserva-por-minuto` (`FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO`), padrão 5 quando ausente.

### 4.4 Cabeçalhos
A resposta sai com `Cache-Control: no-store` (C-7): o estado muda quando o feirante responde, e nenhum cache no caminho (proxy, operadora, navegador) deve guardar a reserva de alguém. O `Referrer-Policy: no-referrer` que já existe (nginx e Spring) impede que o código vaze para outro site pelo cabeçalho `Referer`.

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Resposta |
|---|---|---|
| `GET /public/reservas/{codigo}` | Público | **200** `{codigo, estado, banca: {id, nome}, diaFeira, retiradaHorario, itens: [{nome, quantidade}], disponivelAte}` · **404** `RESERVA_NAO_ENCONTRADA` ("Reserva não encontrada.") · **429** `LIMITE_DE_REQUISICOES` |

- `estado`: `PENDENTE`, `CONFIRMADA`, `RECUSADA`, `EXPIRADA`, `CONCLUIDA` ou `ENCERRADA` (o mesmo texto que o feirante vê).
- `retiradaHorario`: `HH:mm`. `diaFeira`: `AAAA-MM-DD`.
- `disponivelAte`: o instante em que o link para de funcionar (`criado_em` + 30 dias, ISO-8601). Serve para a página dizer "Este link funciona até dd/mm" e para o aparelho apagar a cópia guardada (C-8).
- **Nunca** traz `clienteNome`, `clienteTelefone`, `observacao`, `id` interno da reserva, `criadoEm` nem o WhatsApp da banca.

`POST /public/bancas/{id}/reservas` **não muda**: o link é montado pela tela a partir do código.

---

## 6. Regras
- **Pronto 1 (privacidade):** a resposta só tem o que está na seção 5. O teste confere o JSON inteiro contra a lista de campos, para um campo novo não passar sem querer.
- **Pronto 2 (adivinhação):** 5 consultas por minuto por IP; o código tem ~40 bits sorteados (C-1).
- **Pronto 3 (anonimização):** a reserva anonimizada, ou criada há 30 dias ou mais, responde 404 igual a um código que nunca existiu. A página não diz qual dos casos é.
- **Pronto 4 (rede ruim):** a página tenta o servidor por até 8 segundos [Premissa P-2]. Sem resposta, mostra a cópia guardada com "Atualizado em" e "Tentar de novo"; sem cópia, mostra "Sem conexão. Tente de novo." Um `404` apaga a cópia guardada daquele código.
- **Robô:** a reserva "falsa" que o campo isca devolve (S4) tem um código que não existe; o link dela responde "Reserva não encontrada".

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-C3 Reserva enviada | Abaixo dos dados da reserva: "Guarde este link para ver se o feirante confirmou:" com o endereço completo (`https://.../reserva/CODIGO`) num bloco que quebra a linha, e o botão **"Acompanhar a reserva"** (abre a T-C4). O aviso do topo passa a dizer "Aguarde o feirante confirmar. Mostre este código na banca." como hoje |
| **T-C4 Sua reserva** (nova, `/reserva/:codigo`) | Título "Sua reserva", o código em destaque, o selo do estado (o mesmo `app-selo-reserva` do feirante: "Aguardando resposta", "Confirmada", "Recusada", "Expirada", "Retirada", "Encerrada") e uma frase por estado (tabela abaixo). Depois: banca (com o link "Ver a banca"), retirada (dia e horário) e itens. No fim, "Este link funciona até dd/mm/aaaa." e o botão "Atualizar". Sem conexão: faixa de conexão, "Atualizado em" e "Tentar de novo". Código não encontrado: "Reserva não encontrada" com "O link pode estar errado, ou a reserva tem mais de 30 dias." e "Ver a vitrine" |

| Estado | Frase |
|---|---|
| PENDENTE | "O feirante ainda não respondeu. Abra este link de novo mais tarde." |
| CONFIRMADA | "O feirante confirmou. Mostre o código na banca na hora de retirar." |
| RECUSADA | "O feirante não pôde atender esta reserva." |
| EXPIRADA | "O feirante não respondeu até o fim da feira." |
| CONCLUIDA | "Reserva retirada na banca." |
| ENCERRADA | "A feira terminou sem a retirada." |

A T-C4 não tem botão de WhatsApp (C-4).

---

## 8. Orçamento de bundle e acessibilidade
- A T-C4 é uma rota carregada sob demanda; o JS inicial não muda. Nenhuma biblioteca nova.
- O estado tem texto e ícone (INV-6); "Atualizado em" usa o componente que já existe; o carregamento usa `role="status"`; tudo cabe em 360 px sem rolagem lateral, e o endereço longo quebra a linha.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | `normalizar`: aceita minúsculas e espaços nas pontas; recusa tamanho errado, letras fora do alfabeto (0, O, 1, I, L), símbolos e nulo; o código sorteado sempre passa | `CodigoDeReservaTest` |
| 2 | A consulta devolve estado, banca (id e nome), dia, horário, itens em ordem e `disponivelAte` = criação + 30 dias; o JSON tem só esses campos (sem nome, telefone, observação, id interno) | `AcompanhamentoReservaIT` |
| 3 | O estado acompanha a resposta do feirante: pendente, confirmada, retirada; recusada; e as rotinas: expirada e encerrada | `AcompanhamentoReservaIT` |
| 4 | Código em minúsculas encontra a reserva; código inexistente e formato errado dão 404 `RESERVA_NAO_ENCONTRADA` | `AcompanhamentoReservaIT` |
| 5 | Reserva anonimizada dá 404; reserva criada há 30 dias ou mais dá 404 mesmo antes da rotina; com 30 dias menos 10 segundos, ainda aparece | `AcompanhamentoReservaIT` |
| 6 | Banca oculta (associado suspenso) não esconde a reserva | `AcompanhamentoReservaIT` |
| 7 | Resposta com `Cache-Control: no-store`; nada é gravado ao consultar (`atualizado_em` da reserva igual) | `AcompanhamentoReservaIT` |
| 8 | Sexta consulta no minuto, do mesmo IP, recebe 429 com `Retry-After`, para códigos inexistentes e existentes; outro IP segue; a consulta não gasta o limite da criação de reserva; depois de 1 minuto volta | `LimiteConsultaReservaIT` |
| 9 | T-C3: depois de reservar, mostra o endereço `/reserva/CODIGO` e o botão "Acompanhar a reserva" | `reservar.spec.ts` |
| 10 | T-C4: mostra selo e frase de cada um dos 6 estados, banca, dia, horário, itens e "funciona até"; não mostra nome nem telefone | `acompanhar-reserva.spec.ts` |
| 11 | T-C4: 404 mostra "Reserva não encontrada" e apaga a cópia guardada; sem rede, mostra a cópia com "Atualizado em" e "Tentar de novo"; sem cópia e sem rede, "Sem conexão"; cópia vencida (`disponivelAte` passado) é apagada e não aparece | `acompanhar-reserva.spec.ts` |
| 12 | E2E: o cliente reserva, toca em "Acompanhar a reserva", vê "Aguardando resposta"; o feirante confirma; o cliente toca em "Atualizar" e vê "Confirmada"; a página não tem o nome nem o telefone; sem rede, recarregar o link mostra "Confirmada" com "Atualizado em"; código errado dá "Reserva não encontrada"; sem rolagem lateral em 360 px | E2E `acompanhar-reserva.spec.ts` |
| 13 | Regressão: reserva na vitrine, resposta do feirante, expiração, anonimização, limites por IP e fatias anteriores | CI da `main` |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | A cópia guardada fica no `localStorage`, com a chave `feira:acompanhamento:CODIGO`, a resposta e o momento da leitura | Cache do service worker (só funciona com o app instalado e não diz de quando é a cópia na mesma forma); IndexedDB (o do app é do feirante e é apagado ao sair) |
| P-2 | Espera de 8 segundos antes de mostrar a cópia guardada | Mostrar a cópia na hora e atualizar por trás (o cliente veria primeiro um estado velho mesmo com rede boa) |
| P-3 | O endereço mostrado na T-C3 é o do próprio site em que o cliente está (`location.origin`) | Endereço fixo em configuração (mais uma variável para errar) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-12), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | O código atual é seguro para servir de link? | **Sim, fica como está.** Já é sorteado (`SecureRandom`), tem 8 caracteres de 31 e não é sequencial (~40 bits). Com o limite de 5 por minuto, adivinhar é inviável. Não mudar evita migration e não invalida códigos já entregues |
| **C-2** | Mostrar a observação do cliente? | **Não.** Pode ter dado pessoal (endereço, telefone de outra pessoa) e é apagada com o nome e o telefone |
| **C-3** | Limite de consultas | **5 por minuto por IP, contador próprio**, como o plano diz. Sem o limite por hora da criação (20), porque na feira muitos celulares saem pelo mesmo IP da operadora, e só ler não cria nada |
| **C-4** | WhatsApp da banca na página | **Não.** A tela de confirmação já tem o botão; a página só mostra o estado, que é o que a US-49 pede |
| **C-5** | Banca oculta (suspensa ou inadimplente) | **A reserva continua visível**, com o nome da banca; "Ver a banca" leva a "Banca não encontrada", como hoje. Esconder a reserva deixaria o cliente sem saber se ela vale |
| **C-6** | Quando o link para de funcionar | **Aos 30 dias exatos da criação**, mesmo antes da rotina diária passar, e não só depois que ela anonimiza |
| **C-7** | Cache da resposta | **`no-store`**, diferente das outras leituras públicas (`max-age=60`): a resposta é de uma pessoa e muda quando o feirante responde |
| **C-8** | O que o aparelho guarda | **Só a última leitura de cada reserva aberta** (sem nome nem telefone), apagada quando `disponivelAte` passa ou quando o servidor diz "não encontrada" |
| **C-9** | Registrar consultas | **Não.** Nada é gravado ao consultar: nem log de auditoria, nem contador. Os logs de acesso do servidor seguem como hoje |
| **C-10** | Cancelar pela página | **Não.** A página só mostra; o cliente fala com a banca |
| **C-11** | Nome dos estados para o cliente | **Os mesmos do feirante** ("Aguardando resposta", "Retirada" para concluída etc.), com uma frase por estado. "Encerrada" aparece porque existe (confirmada e não retirada até o fim da feira) e o PRD a lista na US-49 |
| **C-12** | Atualização automática da página | **Revista a pedido do dono (2026-12-17): sim, ao vivo.** Antes: "Atualizar" manual, sem consulta sozinha. Agora, enquanto a reserva espera resposta ou pagamento, o servidor avisa (SSE) e a página busca a situação de novo; o botão continua. O limite de consulta por IP subiu de 5 para 20 por minuto. Ver `docs/reservas-ao-vivo.md` |

### 10.3 Riscos
- **R-1, link repassado:** quem receber o link vê o estado, a banca e os itens daquela reserva (nunca o nome nem o telefone). Mitigação: o código vale só até 30 dias e a página mostra o mínimo.
- **R-2, IP compartilhado:** na rede da operadora, vários clientes podem sair pelo mesmo IP e somar consultas. Mitigação: o limite é por minuto e volta logo; a mensagem diz para aguardar um pouco.
- **R-3, cliente não guarda o link:** sem conta de cliente, perder o link é perder o acompanhamento. Mitigação: o código continua na tela e no WhatsApp; a pessoa pode digitar `/reserva/` com o código.

---

## 11. Documentação a atualizar com o código
- `docs/architecture.md`: endpoint novo, regra de limite nova, `no-store` da consulta e a tela T-C4.
- `docs/prd.md`: RN-RES-05 e PM-11 apontam para esta fatia; US-49 com o detalhe.
- `docs/guia-da-associacao.md` e `docs/manual-diretoria.md`: o cliente pode acompanhar pelo link; variável nova do limite.
- `docs/operacao.md`: `FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO`.
- `docs/gate-de-piloto.md`: abrir o link no celular real com 4G fraco.
- `docs/fase-2-plano.md`: F2-S9 detalhada e na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: épico `epic-acompanhar-reserva`.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código

Integrada direto na `main` em 2026-12-12, a pedido do usuário: `e6750da` (código, testes e documentos, sem migration). CI da `main` em `e6750da` todo verde: servidor (526 testes, com `CodigoDeReservaTest`, `AcompanhamentoReservaIT`, `LimiteConsultaReservaIT` e os da reserva, da confirmação e da anonimização), tela (496 testes, com `acompanhar-reserva.spec.ts`, a matriz offline e o axe da T-C4), E2E (167, sem instáveis, incluindo `acompanhar-reserva.spec.ts` no celular e no computador e o axe de `/reserva/CODIGO`), imagens e operação. O job de operação falhou na primeira vez porque o Maven Central respondeu 429 (muitas requisições) ao baixar dependências; rodou de novo sem mudança no código e passou. Na tela de "não encontrada" entrou também o título "Sua reserva", para a página ter um título como as outras. As escolhas C-1 a C-12 ainda não foram revisadas pelo usuário.
