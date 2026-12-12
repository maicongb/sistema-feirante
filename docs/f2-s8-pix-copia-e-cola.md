# Plano Detalhado da Fatia F2-S8 — Pix "Copia e Cola" com valor

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-12 |
| Autoria | Registro a pedido do usuário ("Pode, direto na main", 2026-12-12) |
| Base | `docs/fase-2-plano.md` (v1.1, aprovado: seção 4.2 F2-S8, seção 4.3, DF-11, R-F2-7), `docs/prd.md` v2.0 (US-48, D2, RN-MEN-08, US-18), `docs/architecture.md` v2.0 (módulos `associacao` e `cobranca`, tabela `configuracao_associacao`, AR-10), `docs/s6-cobranca-diretoria.md` (configuração, baixa manual), `docs/s7-cobranca-feirante-e-inadimplencia.md` (T-F9, "Copiar chave Pix", cópia no aparelho) |
| Código lido | `main` em `6882881`: `ConfiguracaoDaAssociacao`, `LeituraDaConfiguracao`, `ConfiguracaoService`, `ConfiguracaoAdminController`, `CobrancaDoFeirante`, `CobrancaFeiranteController`, `shared.util.Telefone`, `ArquiteturaTest`, `MigracaoIT`, `ConfiguracaoCobrancaIT`, `V4__cobranca.sql`; no frontend `api.service.ts`, `configuracao-cobranca.ts`, `mensalidades.ts`, `cobranca-feirante.ts`, `cobranca.spec.ts`, `mensalidades.spec.ts`; no E2E `cobranca-feirante.spec.ts`, `cobranca-diretoria.spec.ts`, `ajudas.ts` |
| Decisões aplicadas | **DF-11**: Pix Copia e Cola com valor, com dois campos novos na configuração (nome do recebedor e cidade), sem banco no meio e com baixa manual |
| Estado | **Na `main`**, como o usuário pediu para esta fatia. As escolhas que o plano deixava em aberto foram feitas pela opção mais conservadora (seção 10.2, C-1 a C-12) e ficam registradas para a revisão do usuário |
| Convenção | **[Premissa]** = escolha de mecânica onde os documentos não decidem · **C-n** = escolha de produto feita por mim pela opção mais conservadora, a confirmar |

---

## 1. Objetivo e escopo

### 1.1 Jornada
Na tela **Mensalidades** (T-F9), cada cobrança em aberto ganha o botão **"Copiar Pix com valor"**. O feirante toca, abre o app do banco, escolhe **Pix Copia e Cola** e cola. O banco abre o pagamento já com o valor da cobrança e o identificador do lançamento; o feirante só confere e confirma. Depois, como hoje, toca em **"Informar pagamento"**, e a Diretoria dá a baixa quando conferir.

O "Copiar chave Pix" do topo da tela (US-18) continua igual. Se a Diretoria não preencheu o nome do recebedor e a cidade, ou se a chave não está num formato que o padrão do Pix aceita, o botão novo não aparece e a tela fica como antes.

Na **Configuração de cobrança** (T-A8), a Diretoria preenche uma vez **"Nome do recebedor"** e **"Cidade do recebedor"**, e vê se o Pix com valor está ligado e como a chave vai dentro do código.

### 1.2 Histórias

| História | Na F2-S8 |
|---|---|
| US-48 Pix Copia e Cola com valor | Completa |

### 1.3 Pronto quando (plano da Fase 2)
1. O código gerado passa na validação do padrão (CRC) e abre com o valor certo em pelo menos dois apps de banco (o teste nos apps de banco é manual, no gate de piloto).
2. Sem os campos novos preenchidos, o botão não aparece e o "Copiar chave Pix" da S7 continua.
3. A baixa continua manual: o sistema não sabe se o Pix foi pago (D2).

### 1.4 Fora da F2-S8 (não construir agora)
- **Banco ou PSP no meio**, Pix dinâmico (com URL), conciliação ou baixa automática (plano, seção 5; PRD 5.2).
- **QR Code na tela.** O feirante paga no próprio celular, copiando e colando (plano 4.2).
- **Juros, multa ou desconto** no valor (o sistema não tem essas regras; S6 1.4).
- **Pix de várias cobranças juntas** (um código por cobrança).
- **Descrição para o pagador** dentro do código (campo opcional do padrão; C-5).
- **CNPJ alfanumérico** como chave (C-6).

### 1.5 O que muda no que já existe

| Assunto | Hoje | Com a F2-S8 |
|---|---|---|
| `db/migration` | `V1` a `V10` | **`V11__pix_copia_e_cola.sql`**: `pix_nome_recebedor` e `pix_cidade` em `configuracao_associacao` |
| `shared.util` | `Telefone` | Mais duas regras puras: `ChavePix` (reconhece o tipo da chave e a escreve como o padrão pede) e `TextoDoPix` (nome e cidade sem acento) |
| `associacao.api.ConfiguracaoDaAssociacao` | Valor, dia, tolerância, Pix, WhatsApp, limite | Mais `pixNomeRecebedor` e `pixCidade` |
| `GET/PUT /admin/configuracao` | Sem nome e cidade | Mais `pixNomeRecebedor`, `pixCidade` e, só na resposta, `pixComValor` (ligado ou não, e por quê) |
| Módulo `cobranca` | "Copiar chave Pix" só copia a chave | Regra pura nova `PixCopiaECola` (`cobranca.domain`); `GET /feirante/lancamentos` traz `pixCopiaECola` em cada cobrança em aberto |
| Tela T-A8 Configuração | Chave e WhatsApp | Mais "Nome do recebedor", "Cidade do recebedor" e a linha "Pix com valor" |
| Tela T-F9 Mensalidades | "Copiar chave Pix" no topo | Mais **"Copiar Pix com valor"** em cada cobrança em aberto |
| Auditoria | Pix e WhatsApp registrados só como "alterado" | Nome e cidade também só como "alterado" (C-12) |

---

## 2. Ordem interna de trabalho

| # | Passo | Verificação |
|---|---|---|
| 1 | **Regras puras:** `ChavePix`, `TextoDoPix` e `PixCopiaECola` (montagem e CRC) | `ChavePixTest`, `TextoDoPixTest`, `PixCopiaEColaTest` |
| 2 | **Migration `V11`** | `MigracaoIT` |
| 3 | **Configuração:** leitura, gravação, validação e `pixComValor` | `ConfiguracaoCobrancaIT` |
| 4 | **Cobrança do feirante:** `pixCopiaECola` na lista | `PixCopiaEColaIT` |
| 5 | **Frontend:** campos e linha em T-A8; botão em T-F9; tipos no `ApiService` | `cobranca.spec.ts`, `mensalidades.spec.ts` |
| 6 | **E2E:** a Diretoria preenche nome e cidade; o feirante copia o código, que confere com o CRC | `cobranca-diretoria.spec.ts`, `cobranca-feirante.spec.ts` |
| 7 | **Documentação** (seção 11) | Revisão por leitura |
| 8 | **Suítes completas** | CI da `main` |

---

## 3. Banco de dados
`V11__pix_copia_e_cola.sql`:

```sql
ALTER TABLE configuracao_associacao
    ADD COLUMN pix_nome_recebedor varchar(25),
    ADD COLUMN pix_cidade         varchar(15),
    ADD CONSTRAINT ck_configuracao_pix_nome CHECK (pix_nome_recebedor IS NULL OR btrim(pix_nome_recebedor) <> ''),
    ADD CONSTRAINT ck_configuracao_pix_cidade CHECK (pix_cidade IS NULL OR btrim(pix_cidade) <> '');
```

Os tamanhos são os do padrão do Pix (BR Code, campos 59 e 60: até 25 e até 15 caracteres). Nascem vazios: são dados reais da associação, como a chave (Q-3 da S6). O código **não é guardado**: é montado a cada leitura da lista, a partir da configuração e do lançamento [Premissa P-2].

---

## 4. Backend

### 4.1 A chave dentro do código (`shared.util.ChavePix`, C-6)
O padrão do Pix exige a chave escrita de um jeito só. A chave da configuração é texto livre (S6), então a regra reconhece o tipo e escreve a chave no formato do padrão. Se não reconhece, o Pix com valor fica desligado e a tela da configuração diz por quê.

| Tipo | Reconhece quando | Vai no código como |
|---|---|---|
| Aleatória | Formato `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` (hexadecimal) | Em minúsculas |
| E-mail | Tem `@`, e o resto é um e-mail simples (letras, números, `.`, `_`, `%`, `+`, `-`) | Em minúsculas |
| Telefone | Começa com `+` e é um telefone brasileiro válido (`Telefone.normalizar`) | `+55DDNNNNNNNNN` |
| CNPJ | Só números, `.`, `-`, `/` e espaço; 14 números com os dígitos verificadores certos | Só os 14 números |
| CPF | Só números, `.`, `-` e espaço; 11 números com os dígitos verificadores certos | Só os 11 números |

Telefone sem `+55` (por exemplo `(61) 99999-9999`) **não** é reconhecido: com 11 números ele se confunde com CPF. A tela pede para escrever com `+55`.

### 4.2 Nome e cidade (`shared.util.TextoDoPix`, C-7)
- Na gravação: depois de tirar espaços das pontas e juntar espaços repetidos, aceita só letras (com ou sem acento), números, espaço, ponto e hífen; até 25 (nome) e 15 (cidade) caracteres. Fora disso, `400` com a mensagem no campo.
- No código: acentos e cedilha saem (`São Paulo` vira `Sao Paulo`), porque o padrão usa só os caracteres básicos e há banco que recusa acento. O que a Diretoria digitou fica guardado como digitou.

### 4.3 O código (`cobranca.domain.PixCopiaECola`)
Regra pura, sem Spring. Segue o Manual do BR Code do Banco Central (padrão EMV de QR Code para pagamento), no modo **estático**. Cada campo é `ID` (2 dígitos) + tamanho (2 dígitos) + valor:

| ID | Campo | Valor |
|---|---|---|
| 00 | Versão do formato | `01` |
| 26 | Conta do recebedor | `00` = `br.gov.bcb.pix` e `01` = a chave (4.1) |
| 52 | Categoria do recebedor | `0000` |
| 53 | Moeda | `986` (real) |
| 54 | Valor | Valor do lançamento com ponto e duas casas (`150.00`) |
| 58 | País | `BR` |
| 59 | Nome do recebedor | Sem acento, até 25 |
| 60 | Cidade do recebedor | Sem acento, até 15 |
| 62 | Dados adicionais | `05` = identificador `LANC` + id do lançamento (C-4) |
| 63 | CRC | CRC16-CCITT (polinômio `0x1021`, início `0xFFFF`), em hexadecimal maiúsculo, calculado sobre todo o texto até `6304`, inclusive [Premissa P-1] |

O campo `01` (uso único) fica de fora (C-3). Com a chave mais longa possível (77 caracteres), o campo 26 chega a 99, o máximo do padrão; por isso não sobra espaço para a descrição (C-5).

### 4.4 Configuração
- `ConfiguracaoDaAssociacao.Configuracao` ganha `pixNomeRecebedor` e `pixCidade`; `LeituraDaConfiguracao` lê as colunas novas.
- `ConfiguracaoService.atualizar` valida e grava os dois campos como os outros (a configuração é gravada inteira, então o `PUT` que não manda os campos os apaga, como já acontece com a chave). Vazio vira nulo.
- A auditoria registra só que mudaram (`{"alterado": true}`), como a chave e o WhatsApp (C-12).
- A resposta do `GET` e do `PUT` traz `pixComValor`: `{ ativo, tipoChave?, chaveNoCodigo?, pendencias[] }`. `pendencias` usa os códigos `SEM_CHAVE`, `CHAVE_NAO_RECONHECIDA`, `SEM_NOME` e `SEM_CIDADE` (C-11).

### 4.5 Cobrança do feirante
`CobrancaDoFeirante.lancamentos` lê a configuração uma vez e, se o Pix com valor está ligado, monta o código de cada lançamento **em aberto** (vencido ou não, informado ou não; C-9, C-10). Pago e cancelado não têm código. O campo `pixCopiaECola` vem na lista e, como o resto da lista, fica guardado no aparelho para a tela abrir sem sinal (US-37).

Copiar o código não chama o servidor e não muda nada: o lançamento continua em aberto, sem "pagamento informado", até o feirante avisar e a Diretoria dar a baixa (C-8; pronto 3).

---

## 5. Contratos de API (prefixo `/api/v1`)

| Método e caminho | Perfil | Mudança |
|---|---|---|
| `GET /admin/configuracao` | DIRETORIA | Mais `pixNomeRecebedor`, `pixCidade` (ausentes se vazios) e `pixComValor: { ativo, tipoChave?, chaveNoCodigo?, pendencias }`; `tipoChave` é `ALEATORIA`, `EMAIL`, `TELEFONE`, `CPF` ou `CNPJ` |
| `PUT /admin/configuracao` | DIRETORIA | Aceita `pixNomeRecebedor` (até 25) e `pixCidade` (até 15); `400` com `campos.pixNomeRecebedor` ou `campos.pixCidade` para tamanho ou caractere fora da regra. Resposta como no `GET` |
| `GET /feirante/lancamentos` | FEIRANTE | Cada lançamento em aberto traz `pixCopiaECola` quando o Pix com valor está ligado; ausente nos outros casos |

`GET /feirante/pagamento` não muda.

---

## 6. Regras
- **Pronto 2:** sem nome, sem cidade, sem chave ou com chave não reconhecida, nenhum lançamento traz `pixCopiaECola`, e a tela mostra só o "Copiar chave Pix".
- **Pronto 3:** copiar não chama o servidor; a baixa é só da Diretoria (RN-MEN-07).
- **Sem rede:** o código vem da cópia da lista guardada no aparelho; copiar funciona sem sinal. Se a Diretoria mudar a chave, o nome ou a cidade, o código novo chega quando a lista for lida de novo com conexão [Premissa P-3].
- **Privacidade:** o código só leva dados da associação (chave, nome do recebedor, cidade) e o valor e o id do lançamento. Nada do associado (nome, telefone, box) vai dentro dele.

---

## 7. Interface

| Tela | O que muda |
|---|---|
| T-A8 Configuração de cobrança | Na seção "Pagamento": campos **"Nome do recebedor (como no banco)"** (dica "Até 25 letras. É o nome que o banco mostra a quem paga.") e **"Cidade do recebedor"** (dica "Até 15 letras."). Abaixo, a linha **"Pix com valor"**: ligado ("Ligado. A chave vai no código como e-mail: feira@associacao.org.") ou desligado com o que falta ("Desligado: falta o nome do recebedor." etc.). A dica da chave passa a dizer os formatos aceitos para o Pix com valor |
| T-F9 Mensalidades | Em cada cobrança em aberto com código: botão **"Copiar Pix com valor"** acima do "Informar pagamento". Ao copiar: "Pix com valor copiado. No app do banco, escolha Pix Copia e Cola e cole." (só depois de copiar de verdade). Se o aparelho não deixar copiar: "Não foi possível copiar. Toque e segure o código abaixo para copiar." e o código aparece para seleção |

---

## 8. Orçamento de bundle e acessibilidade
- O JS inicial ganha só algumas linhas na tela de mensalidades, que já é carregada sob demanda. Nada de biblioteca nova: o código vem pronto do servidor.
- O botão é um `button` com texto; a confirmação usa `role="status"`; o código, quando aparece, fica num bloco que quebra a linha e cabe em 360 px.

---

## 9. Critérios de aceite e onde são provados

| # | Critério | Teste |
|---|---|---|
| 1 | CRC: o vetor `123456789` dá `29B1`; o exemplo do Manual do BR Code (chave aleatória, Fulano de Tal, Brasília, sem valor, identificador `***`) dá exatamente o texto do manual, terminando em `1D3D` | `PixCopiaEColaTest` |
| 2 | Código com valor: campos na ordem, tamanhos certos, valor `150.00`, identificador `LANC` + id, nome e cidade sem acento e cortados em 25 e 15, CRC conferido de novo pelo próprio teste | `PixCopiaEColaTest` |
| 3 | Chave: aleatória, e-mail, telefone com `+55`, CPF e CNPJ válidos (com e sem máscara) são reconhecidos e escritos como o padrão pede; telefone sem `+55`, CPF ou CNPJ com dígito errado e texto qualquer não são | `ChavePixTest` |
| 4 | Nome e cidade: acento e cedilha saem; símbolo fora da regra é recusado | `TextoDoPixTest` |
| 5 | `V11` aplicada; nome e cidade em branco são recusados pelo banco | `MigracaoIT` |
| 6 | Configuração grava e lê nome e cidade; recusa tamanho e caractere fora da regra no campo; `pixComValor` ligado com tipo e chave, ou desligado com cada pendência | `ConfiguracaoCobrancaIT` |
| 7 | Auditoria registra nome e cidade só como "alterado" | `AuditoriaCobrancaIT` |
| 8 | Com tudo configurado, cada lançamento em aberto do feirante traz o código com o valor dele e o CRC certo; pago e cancelado não trazem | `PixCopiaEColaIT` |
| 9 | Sem nome, sem cidade ou com chave não reconhecida, nenhum lançamento traz código, e `/feirante/pagamento` continua com a chave | `PixCopiaEColaIT` |
| 10 | Ler a lista não muda o lançamento: continua em aberto e sem "pagamento informado" | `PixCopiaEColaIT` |
| 11 | T-A8: os campos aparecem preenchidos, vão no `PUT`, mostram a linha "Pix com valor" ligada ou desligada; tamanho fora da regra é recusado sem chamar a API | `cobranca.spec.ts` |
| 12 | T-F9: o botão só aparece na cobrança com código; copia o código daquela cobrança e só então diz "copiado"; sem permissão, mostra o código para selecionar; não chama o servidor | `mensalidades.spec.ts` |
| 13 | E2E: a Diretoria preenche nome e cidade na tela e vê "Pix com valor" ligado; o feirante, no celular, copia o Pix de uma taxa de R$ 40,00, e o texto copiado tem `br.gov.bcb.pix`, `540540.00`, o nome e a cidade sem acento e CRC certo; o lançamento continua em aberto | E2E `cobranca-diretoria.spec.ts`, `cobranca-feirante.spec.ts` |
| 14 | Regressão: suítes e E2E existentes (cobrança, "Informar pagamento", comprovante, fatias anteriores), arquitetura (AR-10) | CI da `main` |
| 15 | O código abre com o valor certo em pelo menos dois apps de banco | Manual, gate de piloto |

---

## 10. Premissas e escolhas

### 10.1 Premissas (mecânica)

| # | Escolha | Alternativa |
|---|---|---|
| P-1 | CRC16-CCITT-FALSE, como o manual do Banco Central, provado com o exemplo do próprio manual | Biblioteca de terceiros (dependência nova para 20 linhas) |
| P-2 | Código montado a cada leitura, sem coluna nova em `lancamento` | Guardar o código (ficaria velho quando a configuração mudar) |
| P-3 | O código vai junto da lista que já fica no aparelho | Montar no navegador (duas cópias da regra, uma em Java e outra em TypeScript) |

### 10.2 Escolhas de produto feitas pela opção mais conservadora (C-1 a C-12), a confirmar

| # | Pergunta | Escolha |
|---|---|---|
| **C-1** | Onde o código é montado | **No servidor**, uma regra só, testada com o exemplo do Banco Central; o aparelho só copia |
| **C-2** | Onde fica o botão | **Em cada cobrança em aberto**, porque o valor é de cada uma. O "Copiar chave Pix" do topo continua |
| **C-3** | Uso único (campo `01` = `12`) | **Não marca.** O exemplo do manual não marca, e é o formato que mais bancos aceitam. Colar o mesmo código duas vezes pagaria duas vezes; a tela não incentiva isso e a baixa é conferida pela Diretoria |
| **C-4** | Identificador do lançamento | **`LANC` + id** (só letras e números, como o padrão pede no Pix estático). Alguns bancos mostram esse texto no extrato de quem recebe, o que ajuda a Diretoria a conferir |
| **C-5** | Descrição para quem paga | **Não vai.** Com a chave mais longa não cabe, e o identificador já diz qual é a cobrança |
| **C-6** | Chaves aceitas no código | **Aleatória, e-mail, telefone com `+55`, CPF e CNPJ numérico com dígitos válidos.** Qualquer outra coisa desliga o Pix com valor e a configuração diz por quê. CNPJ alfanumérico fica para quando os bancos o aceitarem como chave |
| **C-7** | Acento no nome e na cidade | **Sai no código**, fica guardado como digitado. Símbolos fora de letra, número, espaço, ponto e hífen são recusados na gravação |
| **C-8** | Copiar avisa o pagamento | **Não.** Copiar não quer dizer pagar; o feirante continua tocando em "Informar pagamento" |
| **C-9** | Cobrança vencida | **Tem o botão, com o valor original.** O sistema não tem juros nem multa |
| **C-10** | Cobrança já informada (ainda em aberto) | **Mantém o botão**, porque o pagamento ainda não foi conferido |
| **C-11** | Mostrar à Diretoria como a chave vai no código | **Sim**, uma linha na configuração com o tipo e a chave, para ela conferir antes do piloto (risco R-F2-7) |
| **C-12** | Nome e cidade na auditoria | **Só "alterado"**, como a chave e o WhatsApp; o nome do recebedor pode ser de uma pessoa |

### 10.3 Riscos
- **R-1, banco recusa o código** (R-F2-7 do plano): nome ou cidade diferentes do cadastro no banco, ou um banco que não aceita o identificador. Mitigação: teste manual em dois bancos no gate; o botão só aparece com a configuração completa e reconhecida; o "Copiar chave Pix" continua como alternativa.
- **R-2, número lido como CPF:** um telefone de 11 números escrito sem `+55` que, por acaso, tenha dígitos de CPF válidos seria tratado como CPF. Mitigação: a configuração mostra "a chave vai no código como CPF", e o banco mostra o nome do recebedor antes de o feirante confirmar.
- **R-3, código velho no aparelho:** se a Diretoria trocar a chave, o feirante sem sinal ainda copia o código antigo até a lista ser lida de novo. Mitigação: a tela mostra "Atualizado em" quando vem do aparelho, como hoje.

---

## 11. Documentação a atualizar com o código
- `docs/architecture.md`: colunas novas, campos novos dos endpoints, regras puras novas e a linha "Copiar chave Pix" (seção 5).
- `docs/manual-diretoria.md`: como ligar o Pix com valor.
- `docs/guia-do-feirante.md` e `docs/guia-da-associacao.md`: o botão novo e os campos novos.
- `docs/gate-de-piloto.md`: pagar com o código em dois apps de banco e conferir valor e recebedor.
- `docs/fase-2-plano.md` e `docs/prd.md`: F2-S8 detalhada e na `main`.
- `_bmad-output/initiative-sistema-feirante-fase-2`: épico `epic-pix-copia-e-cola`.
- Este documento: resultado do código (seção 12).

---

## 12. Resultado do código

Integrada direto na `main` em 2026-12-12, a pedido do usuário: `a9cc3e7` (código, testes e documentos) e `1763e2c` (o teste da migração passou a listar as duas colunas novas). CI da `main` em `1763e2c` todo verde: servidor (515 testes, com `ChavePixTest`, `TextoDoPixTest`, `PixCopiaEColaTest`, `PixCopiaEColaIT` e os da configuração), tela, E2E (161, sem instáveis, incluindo a cópia do Pix no celular conferida pelo CRC), operação e imagens. Os critérios 1 a 14 estão provados; o 15 (dois apps de banco) fica no gate de piloto. As escolhas C-1 a C-12 ainda não foram revisadas pelo usuário.
