# Plano Detalhado da Fatia — Pix da banca para o cliente pagar a reserva

| Campo | Valor |
|---|---|
| Versão | 1.1 |
| Data | 2026-12-14 |
| Autoria | Pedido do usuário na conversa da revisão de segurança: "Pode implementar apenas a sugestão Pix da própria banca." (14/12) e "Sim" às duas etapas (14/12) |
| Base | `docs/f2-s8-pix-copia-e-cola.md` (Pix Copia e Cola da mensalidade), `docs/f2-s9-acompanhamento-da-reserva.md` (página da reserva), `docs/correcoes-revisao-seguranca.md` (SEG-02, SEG-03, SEG-05) |
| Decisão do usuário | Sem intermediário de pagamento (nada de Mercado Pago ou PagBank). O feirante cadastra a própria chave Pix, o cliente paga no app do banco e o feirante confere o extrato e marca como paga. O total vem em duas etapas (seção 1.3) |
| Estado | Etapa 1 na `main` ("Direto na main", 14/12). Etapa 2 pronta na branch `claude/pix-da-banca-etapa-2` (seção 11), esperando o "direto na main" dela. As escolhas que os pedidos não decidiam foram feitas pela opção mais conservadora (C-1 a C-12 na seção 9, C-13 a C-22 na seção 11.6) e ficam para a revisão do usuário |
| Convenção | **C-n** = escolha de produto feita pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
1. O feirante abre **Banca → Pix da banca**, digita a chave Pix, o nome do titular e a cidade da conta, e confirma com o **PIN**.
2. O cliente reserva como hoje. Enquanto a reserva está pendente, a página da reserva não mostra Pix.
3. O feirante confirma a reserva. Na tela da reserva aparece **Pagamento por Pix**: ele pode pôr o **valor para o Pix** (o total, já com desconto se quiser). A mensagem de WhatsApp da confirmação leva o total e o link da reserva.
4. O cliente abre o link da reserva e vê **Pagar por Pix (opcional)**: o valor combinado, o nome do titular para conferir no banco, **Copiar Pix com valor** (quando há valor) e **Copiar chave Pix**.
5. O cliente paga no app do banco. O feirante confere o extrato e toca **Marcar como paga**. A página da reserva passa a dizer **"A banca recebeu o seu pagamento."**

O sistema não recebe dinheiro nem consulta banco: quem confirma o pagamento é o feirante, pelo extrato.

### 1.2 Fora desta fatia
- Intermediário de pagamento, Pix automático, webhook de banco ou conciliação.
- Pagamento obrigatório para reservar: o Pix é opcional; o cliente pode pagar na banca, como hoje.
- Mostrar a chave na página pública da banca (C-1).

### 1.3 As duas etapas do total (resposta "Sim" do usuário)
- **Etapa 1:** o feirante digita o valor do Pix na reserva confirmada (com desconto, se quiser). O cliente copia o Pix já com esse valor.
- **Etapa 2 (seção 11, outra ida à main):** preço e quantidade viram números no cadastro e na reserva; o sistema soma e preenche sozinho esse mesmo campo de valor, que o feirante ainda pode ajustar (desconto). Nada do cadastro de preço muda na etapa 1.

## 2. Banco de dados (`V18__pix_da_banca.sql`)

| Tabela | Colunas novas | Regras no banco |
|---|---|---|
| `banca` | `pix_chave` (77), `pix_titular` (25), `pix_cidade` (15), `pix_alterado_em` | Chave, titular e cidade vêm juntos ou nenhum; titular e cidade não podem ser só espaços |
| `reserva` | `valor_pix` numeric(10,2), `pago_em` | Valor maior que zero; só reserva confirmada, retirada ou encerrada pode ter `pago_em` |

Nenhum dado antigo muda: as bancas nascem sem chave e as reservas sem valor.

## 3. Backend

| Assunto | O que faz |
|---|---|
| `auth.api.ConfirmacaoDoPin` | Confere o PIN do feirante logado, em transação própria: a falha fica gravada mesmo quando a gravação do Pix é desfeita. 5 erros travam a conta por 15 minutos, como a troca de PIN e a confirmação de senha da SEG-02. Conta desligada (SEG-04) recebe 403 |
| `BancaService.definirPix` / `removerPix` | Valida chave (mesma regra da chave da associação), titular (até 25) e cidade (até 15, sem acento estranho) **antes** de pedir o PIN, para erro de digitação não gastar tentativa. Grava `PIX_DA_BANCA_DEFINIDO` e `PIX_DA_BANCA_REMOVIDO` na auditoria com as chaves antiga e nova **mascaradas** |
| `shared.util.PixCopiaECola` | Saiu de `cobranca.domain` para `shared.util`, porque agora a cobrança e a reserva geram o código. O identificador passou a ser texto: `LANC<id>` na mensalidade (igual ao de antes) e `RES<código>` na reserva |
| `ReservaFeiranteService` | `definirValor` (só reserva confirmada e ainda não paga; até R$ 9.999,99; 2 casas; vazio tira o valor) e `marcarPagamento` (confirmada, retirada ou encerrada; repetir não muda nada) |
| `AcompanhamentoDaReserva` | A consulta pública ganha `pagamentoRecebido` e, só quando a reserva está confirmada, não paga, a feira não foi cancelada e a banca tem chave, o objeto `pix` (chave, tipo, titular, valor e Pix Copia e Cola com valor) |

### 3.1 Contratos de API (prefixo `/api/v1`)

| Método e caminho | Corpo | Resposta |
|---|---|---|
| `PUT /feirante/banca/pix` | `{chave, titular, cidade, pin}` | 200 com a banca (`pix`, `pixAlteradoEm`); 400 com o campo; 401 `CREDENCIAIS_INVALIDAS` "PIN incorreto."; 423 com a conta travada |
| `POST /feirante/banca/pix/remocao` | `{pin}` | 200 com a banca sem `pix` |
| `PUT /feirante/reservas/{id}/valor` | `{valor}` (número ou `null`) | 200 com a reserva; 409 `RESERVA_ESTADO_INCOMPATIVEL` ou `RESERVA_JA_PAGA` |
| `POST /feirante/reservas/{id}/pagamento` | — | 200 com `pagoEm` |
| `DELETE /feirante/reservas/{id}/pagamento` | — | 200 sem `pagoEm` |
| `GET /public/reservas/{codigo}` | — | Mais `pagamentoRecebido` e, quando cabe, `pix` |

## 4. Interface

| Tela | Mudança |
|---|---|
| **Banca** (`/minha-banca`) | Seção **Pix da banca**: chave, titular e cidade, "Chave alterada em ...", com o aviso "Se não foi você, troque o PIN e fale com a Diretoria.", e o link **Cadastrar chave Pix** ou **Trocar chave Pix** |
| **Pix da banca** (`/minha-banca/pix`, nova) | Chave, nome do titular, cidade da conta e PIN. Aviso: "Chave aleatória ou CNPJ mostram menos dados seus. CPF e celular aparecem inteiros para o cliente." **Salvar chave Pix** e **Tirar chave Pix** (com PIN) |
| **Reserva do feirante** (`/reservas/{id}`) | Seção **Pagamento por Pix**: campo "Valor para o Pix (opcional)" com **Salvar valor**, **Marcar como paga** (com confirmação) e, depois, "Paga (R$ X). Marcada em ..." com **Desfazer: não recebi**. Sem chave, aviso com o link para cadastrar |
| **Sua reserva** (`/reserva/{codigo}`, cliente) | Seção **Pagar por Pix (opcional)** e, depois do pagamento, "A banca recebeu o seu pagamento." |

Orçamento: o JS inicial ficou em 87,0 KB (base de 87 KB, máximo +2 KB); a tela nova carrega sob demanda.

## 5. Segurança e privacidade
- A chave só aparece para quem tem o link da reserva **confirmada**; a vitrine e a página da banca não a mostram (C-1).
- Trocar ou tirar a chave pede o PIN; a auditoria guarda o antes e o depois mascarados; a tela da banca mostra quando a chave mudou (mesma ideia da SEG-02, adaptada ao feirante: C-3).
- Ao sair ou quando a sessão acaba, o app apaga a banca guardada no aparelho, junto com a chave (SEG-03 já cobre).
- Nenhum dado real nos testes: chaves aleatórias e o CPF de teste `529.982.247-25`.

## 6. Critérios de aceite e onde são provados

| Critério | Prova |
|---|---|
| Chave só com PIN certo; erro de campo não gasta tentativa; 5 erros travam | `PixDaBancaIT`, E2E `pix-da-banca.spec.ts` |
| Auditoria com chave mascarada; trocar só a cidade não conta como troca de chave | `PixDaBancaIT` |
| Valor só em reserva confirmada e não paga; desconto muda o Pix com valor | `PagamentoDaReservaIT` |
| Pix Copia e Cola com chave, valor, titular, cidade e `RES<código>` | `PagamentoDaReservaIT`, `PixCopiaEColaTest` |
| Página da reserva: sem Pix antes de confirmar, com Pix depois, "recebeu" depois de paga | `AcompanhamentoReservaIT`, E2E |
| Banco recusa dados incoerentes | `MigracaoIT.migration18GuardaOPixDaBancaEOPagamentoDaReserva` |
| Telas (campos, erros, sem conexão, cópia) | `pix-da-banca.spec.ts`, `reservas.spec.ts`, `acompanhar-reserva.spec.ts` (frontend) |

## 7. O que mudou em outras partes
- `cobranca`: só o import de `PixCopiaECola` e o identificador em texto (`"LANC" + id`), sem mudar o código gerado.
- `application-test.yml`: sem mudança final (a correção de limite da SEG-06 já resolve os logins da bateria).
- E2E `acompanhar-reserva.spec.ts`: a lista de campos da consulta pública ganhou `pagamentoRecebido`.

## 8. Ordem de integração
A fatia foi refeita sobre a `main` depois das correções de segurança (SEG-01 a SEG-07); não há conflito pendente. A migration é a `V18`.

## 9. Escolhas feitas pela opção mais conservadora (C-1 a C-12), a confirmar
- **C-1.** A chave aparece só na página da reserva confirmada, não na página pública da banca: menos exposição de CPF ou celular.
- **C-2.** O Pix some da página quando a reserva é paga, recusada, expirada, retirada sem pagamento, ou a feira daquela data é cancelada.
- **C-3.** Trocar ou tirar a chave pede o PIN; não avisamos a Diretoria (é a conta do próprio feirante), mas a tela da banca mostra a data da última troca.
- **C-4.** Valor e "Marcar como paga" só funcionam com internet, fora da fila de envio: dinheiro não deve ficar "pendente de envio".
- **C-5.** O valor é opcional. Sem valor, o cliente copia só a chave e digita o valor no banco.
- **C-6.** O valor só muda enquanto a reserva está confirmada e não paga; para mudar depois de marcar, o feirante desfaz a marca.
- **C-7.** A cópia guardada da página (sem internet) não mostra o Pix, porque a chave pode ter mudado; pede para atualizar.
- **C-8.** O Pix com valor leva `RES<código>` como identificador, e a página pede para o cliente escrever o código na mensagem do Pix: o feirante acha o pagamento no extrato.
- **C-9.** A mensagem de WhatsApp da confirmação leva o total (se houver) e o link da reserva, só quando a banca tem chave.
- **C-10.** Marcar como paga vale para reserva confirmada, retirada ou encerrada (o cliente pode pagar depois de retirar).
- **C-11.** Valor máximo de R$ 9.999,99, para pegar vírgula no lugar errado.
- **C-12.** A cidade da conta é obrigatória junto com a chave, porque o Pix com valor exige cidade.

## 10. Riscos
- A chave é do feirante: se ele digitar errado, o dinheiro vai para outra pessoa. A tela mostra o titular para o cliente conferir no banco.
- O "pago" depende do feirante conferir o extrato; o sistema não confirma sozinho.
- O teste em dois apps de banco reais fica para o gate de piloto, como na F2-S8.

---

## 11. Etapa 2: preço e quantidade em número, com soma automática

### 11.1 Jornada
1. O feirante, no cadastro do produto, informa o **preço em número** (ex.: 8,50) e a **unidade** (quilo, unidade, maço, dúzia, bandeja, pacote ou litro). O texto livre de antes continua, agora como "Texto do preço (opcional)", para coisas como "3 por R$ 10,00".
2. Na vitrine, na página da banca e na lista do feirante, o produto mostra "R$ 8,50 o kg", seguido do texto livre, se houver.
3. Na reserva, produto com preço pede a quantidade em número na unidade dele ("Quantidade de Tomate (kg)": 1,5). A tela mostra o total estimado enquanto o cliente escolhe. Produto sem preço continua com a quantidade em texto livre.
4. A reserva enviada mostra o subtotal de cada item e o total estimado. Se algum item não tem preço, mostra "Soma dos itens com preço" e avisa que o feirante informa o resto.
5. O feirante vê os subtotais e a soma na reserva. Ao confirmar, o servidor põe a soma no valor do Pix, se todos os itens têm preço e o valor ainda está vazio. O feirante pode trocar o valor (desconto) como na etapa 1.

### 11.2 Banco de dados (`V19__preco_e_quantidade_em_numero.sql`)
- `produto`: `preco numeric(8,2)` e `unidade varchar(10)`, os dois juntos ou os dois vazios; preço maior que zero e até R$ 9.999,99; unidade só da lista.
- `reserva_item`: `preco_unitario numeric(8,2)`, `unidade varchar(10)` e `quantidade_numero numeric(7,3)`, os três juntos ou os três vazios; quantidade maior que zero e até 999. O texto `quantidade` continua e, nos itens com preço, guarda a quantidade escrita pelo servidor ("1,5 kg").

### 11.3 Backend
- `shared/util/Unidade`: a lista de unidades, a regra de fração (quilo e litro aceitam até 3 casas; as outras, só inteiro) e o texto "1,5 kg" / "2 maços".
- Produto: `preco` e `unidade` no cadastro e na edição, validados com mensagens por campo.
- Reserva pública: cada item aceita `quantidadeNumero`. O preço e a unidade vêm sempre do produto, nunca do cliente, e ficam guardados no item na hora do pedido.
- Respostas (cliente, feirante e página da reserva): itens com `precoUnitario`, `unidade` e `subtotal`; a reserva com `somaDosItens` e `itensSemPreco`.
- Confirmar: `valor_pix = COALESCE(valor_pix, soma)` quando não há item sem preço.

### 11.4 Interface
- `shared/util/unidade.ts`: as mesmas regras e mensagens do servidor, para avisar antes de enviar.
- Produto: "Preço em número (opcional)", "Unidade do preço" e "Texto do preço (opcional)".
- Reservar: rótulo com a unidade, dica com o preço, total ao vivo, subtotais e total na reserva enviada.
- Reserva do feirante: subtotais, soma e quantos itens ficaram sem preço; o campo "Valor para o Pix" já vem com a soma depois de confirmar.
- Página da reserva: subtotais e total estimado enquanto não há valor combinado.

### 11.5 Critérios de aceite e onde são provados
| Critério | Prova |
|---|---|
| Preço e unidade validados e mostrados na vitrine | `PrecoEQuantidadeIT`, `banca-e-produtos.spec.ts` (frontend e E2E) |
| Soma 1,5 kg × R$ 8,50 + 2 maços × R$ 3,00 = R$ 18,75, com o preço guardado na hora do pedido | `PrecoEQuantidadeIT`, `reservar.spec.ts`, E2E `pix-da-banca.spec.ts` |
| Confirmar põe a soma no valor do Pix; desconto do feirante fica; confirmar de novo não apaga o desconto | `PrecoEQuantidadeIT`, E2E `pix-da-banca.spec.ts` (R$ 18,75 vira R$ 17,00) |
| Item sem preço: sem valor automático, aviso para o feirante | `PrecoEQuantidadeIT`, `reservar.spec.ts` |
| Quantidade fora da regra da unidade é recusada no aparelho e no servidor | `UnidadeTest`, `unidade.spec.ts`, `reservar.spec.ts`, `PrecoEQuantidadeIT` |
| Reenviar com a mesma chave e outra quantidade é outro pedido | `PrecoEQuantidadeIT` |
| Banco recusa dados incoerentes | `MigracaoIT.migration19GuardaPrecoEQuantidadeEmNumero` |

### 11.6 Escolhas feitas pela opção mais conservadora (C-13 a C-22), a confirmar
- **C-13.** Unidades: quilo, unidade, maço, dúzia, bandeja, pacote e litro. Outra unidade fica no texto livre, sem soma.
- **C-14.** O total que o cliente vê enquanto escolhe é só uma estimativa da tela; vale a conta do servidor, com o preço guardado.
- **C-15.** O valor do Pix só é preenchido sozinho ao confirmar, e só se estiver vazio: o desconto que o feirante já pôs nunca é trocado.
- **C-16.** Se um item não tem preço em número, o sistema não preenche o valor do Pix: a soma ficaria menor que o total. O feirante soma e digita.
- **C-17.** O preço fica guardado no item na hora do pedido: se o feirante mudar o preço depois, a reserva feita continua com o preço antigo.
- **C-18.** Preço em número é opcional. Produto sem preço continua como antes, com a quantidade em texto livre.
- **C-19.** Quilo e litro aceitam até 3 casas depois da vírgula (0,250 kg); as outras unidades, só número inteiro. Até 999 de qualquer unidade.
- **C-20.** Cada subtotal é arredondado para o centavo mais próximo (meio centavo sobe); a soma é a dos subtotais.
- **C-21.** Reservas feitas antes desta etapa e itens com quantidade só em texto ficam sem preço e sem soma.
- **C-22.** O texto livre de preço continua e aparece depois do preço em número, para ofertas como "3 por R$ 10,00".

### 11.7 Decisão que muda o PRD
O PRD dizia que o preço era só informativo, em texto livre, sem cálculo (PM-7), e que a quantidade da reserva era livre (PM-9). O usuário pediu a soma com desconto ("O sistema calcula sozinho podendo o feirante dar um desconto", 14/12) e disse "Sim" às duas etapas. O plano do contador de vendas (`claude/plano-contador-de-vendas`, DC-3) sugeria manter o preço em texto; esta etapa segue o pedido mais novo do usuário. O PRD e a arquitetura receberam uma nota apontando para esta seção.

### 11.8 Riscos
- Preço errado no cadastro vira soma errada. O feirante vê a soma antes de confirmar e pode trocar o valor.
- Promoções do tipo "3 por R$ 10,00" não entram na soma; ficam no texto livre, e o feirante ajusta o valor.

