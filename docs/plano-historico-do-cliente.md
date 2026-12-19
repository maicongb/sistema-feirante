# Plano: o cliente não perder o código da reserva e ver um pequeno histórico

Estado: **construído em 19/12/2026 na branch `claude/historico-do-cliente`** (pedido dele: "Construir o histórico"),
fora da `main` até ele dizer. Como foi feito e as escolhas da construção (CH-1 a CH-17) estão na seção 11.
**Decidido por ele em 18/12/2026 (seção 5):** caminho A com B, histórico de 6 meses no celular do cliente, e o
histórico mostra o valor e se o pagamento foi recebido. Ele disse "Pode fazer o que sugeriu" (18/12/2026, 21:49 no
horário dele), respondendo à recomendação dessas três decisões. Construir e levar à `main` só com o pedido dele.
**Pedido dele em 19/12/2026:** "Inclua a possibilidade do cliente limpar ou excluir registro de histórico". Como
fica está na seção 10 (HC-11 a HC-18).
Escrito em 18/12/2026 sobre a main em `fe98f34`, a pedido dele ("planejamento de uma proposta para que me desse
sugestão para o cliente não perder o código do pedido e tivesse um pequeno histórico das compras e box que efetuou o
pedido"). No sistema, o "pedido" do cliente é a **reserva**; o plano usa esse nome.

Código lido: `reservar.ts` (tela "Reserva enviada", rascunho na aba, link do WhatsApp), `acompanhar-reserva.ts`
(página "Sua reserva", cópia guardada no aparelho), `api.service.ts` (`ReservaCriada`, `AcompanhamentoDaReserva`),
`app.routes.ts`, `application.yml` (limite de consulta), e os planos `f2-s9-acompanhamento-da-reserva.md`,
`reservas-ao-vivo.md`, `pix-da-banca.md`, `s5-expiracao-anonimizacao.md`, `plano-aviso-no-celular.md` e
`fase-2-plano.md` (DF-12, DF-14, DF-16).

Convenção: **HC-n** = decisão deste plano (recomendação, a confirmar por ele) · **P-n** = pergunta que só ele responde.

---

## 1. O que acontece hoje (conferido no código)

- **O código aparece uma vez, na tela "Reserva enviada".** A tela mostra o código grande, o link
  `https://.../reserva/CODIGO` escrito por extenso com "Guarde este link para ver se o feirante confirmou:", o botão
  **Acompanhar a reserva** e o botão **Falar no WhatsApp** (com a banca).
- **Se o cliente fechar essa tela sem tocar em nada, o código some do aparelho.** O formulário da reserva fica só na
  aba (`sessionStorage`) e é apagado depois do envio. Nada do código vai para armazenamento durável nessa hora.
- **O aparelho só guarda a reserva se o cliente abrir a página "Sua reserva".** Aí a última leitura fica no
  `localStorage` (`feira:acompanhamento:CODIGO`), sem nome nem telefone, e é apagada quando passa de
  `disponivelAte` (30 dias da reserva). Mas **não existe tela que liste essas cópias**: para ver de novo, o cliente
  precisa do link.
- **A mensagem do "Falar no WhatsApp" já leva o código** ("Olá! Fiz a reserva CODIGO na banca ..."), mas não o link.
  Quem tocou nesse botão tem o código na conversa com a banca.
- **O servidor responde o link por 30 dias.** Depois disso o nome, o telefone e a observação são apagados
  (anonimização, RN-RES-10) e a página diz "Reserva não encontrada". A reserva em si (código, banca, data, itens)
  continua no banco, sem dados da pessoa.
- **A página "Sua reserva" já mostra** o estado, a banca, o dia e horário, o lugar, os **boxes da banca naquele lugar
  hoje**, os itens com a soma, o Pix da banca e se o pagamento foi recebido. Consulta limitada a 20 por minuto por IP.
- **Não há conta de cliente** (DF-16: "ainda não", para a Fase 3, depois de ouvir a associação no piloto). O cliente
  é anônimo para o sistema.

**O buraco:** o cliente que não abre o link, ou que perde o link, fica sem o código. E mesmo quem guarda não tem uma
lista do que já reservou.

---

## 2. As opções

| | A. Guardar no aparelho + "Minhas reservas" | B. Mandar o link para si mesmo | C. Recuperar pelo telefone | D. Conta opcional do cliente |
|---|---|---|---|---|
| O cliente faz | Nada (fica sozinho no aparelho) | Toca em "Enviar para mim" | Digita o telefone e um código recebido por SMS | Cria conta e entra |
| Histórico | Sim, no aparelho | Não (só as mensagens) | Só dos últimos 30 dias | Sim, em qualquer aparelho |
| Troca de celular | Perde | Mantém (no WhatsApp) | Mantém | Mantém |
| Custo mensal | Zero | Zero | Pago por SMS ou WhatsApp oficial | Envio de e-mail e suporte |
| Mudança no servidor | Nenhuma | Nenhuma | Grande | Muito grande |
| Privacidade | Nada novo sai do aparelho | O link fica na conversa | Telefone vira chave de busca | Novos dados guardados por mais tempo |

### 2.1 Opção A: guardar no aparelho e tela "Minhas reservas" (escolhida, junto com a B)

- **Na hora do envio**, a tela "Reserva enviada" já grava no aparelho um resumo da reserva: código, banca (id e
  nome), dia e horário de retirada, lugar, **o box da banca naquele dia** (o que veio na resposta da reserva), os
  itens com quantidade e a soma quando houver. **Sem nome, telefone nem observação** (HC-2).
- **Tela nova "Minhas reservas"** (`/minhas-reservas`), sem login. Lista da mais nova para a mais antiga, uma linha
  por reserva: data, banca, lugar e box, estado e o código. Tocar abre "Sua reserva" enquanto o link vale.
- **Abertas atualizam sozinhas.** Ao abrir a lista, o app consulta só as reservas que ainda podem mudar
  (aguardando, confirmada antes da feira) pelo endpoint que já existe. As terminadas (recusada, expirada, retirada,
  encerrada) não mudam mais e não gastam consulta (HC-5). Com 20 consultas por minuto por IP, isso cabe.
- **Depois dos 30 dias** o link para de funcionar, mas a linha continua no aparelho como histórico, com
  "Link vencido" no lugar do botão, até o prazo do histórico (P-2).
- **Onde aparece:** um link "Minhas reservas" no topo da vitrine e da página da banca, só quando o aparelho tem
  alguma reserva guardada; e um aviso na tela "Reserva enviada": "Esta reserva fica em Minhas reservas neste
  celular."
- **Reservas antigas entram na lista:** as cópias que já existem (`feira:acompanhamento:*`, de quem abriu o link)
  são trazidas para o histórico na primeira vez (HC-6).
- **Apagar:** cada linha tem "Tirar da lista" e a tela tem "Limpar o histórico" (HC-7, detalhado na seção 10).

**Custo:** cliente nenhum; feirante nenhum; Diretoria nenhum (só os guias mudam). Só tela: **sem migration, sem
endpoint novo, sem dado novo no servidor.**
**Privacidade e segurança:** nada novo sai do aparelho e nenhum endereço novo fica aberto a adivinhação. O
histórico mora no navegador do próprio cliente. Num celular emprestado, quem pegar o aparelho vê o histórico (por
isso não guarda nome nem telefone, e tem o "Apagar").
**Limites:** some se o cliente limpar os dados do navegador, trocar de celular ou usar outro navegador. No iPhone,
o Safari apaga os dados de um site que a pessoa não abre há 7 dias, **a não ser que o app esteja na tela de início**
(R-1). Por isso a A sozinha não basta, e a B entra junto.

### 2.2 Opção B: mandar o link para si mesmo (escolhida, junto com a A)

- Na tela "Reserva enviada" e na "Sua reserva", três botões: **Copiar link**, **Enviar pelo WhatsApp** (abre o
  WhatsApp com o texto "Minha reserva CODIGO na banca X, dia dd/mm às hh:mm: LINK" para a pessoa escolher a quem
  mandar, inclusive para ela mesma) e **Compartilhar** (o menu do próprio celular, onde houver).
- A mensagem do **Falar no WhatsApp** com a banca passa a levar também o link, além do código (HC-4).

**Custo:** zero. **Ganho:** o link sobrevive à troca de celular e à limpeza do navegador, porque fica na conversa.
**Privacidade:** quem receber o link vê o estado, a banca e os itens daquela reserva, nunca o nome nem o telefone (o
mesmo risco R-1 da F2-S9). Não guarda nada novo no servidor.
**Limite:** não forma uma lista; o cliente acha as reservas procurando nas conversas.

### 2.3 Opção C: recuperar pelo telefone mais um código (não recomendada agora)

- O cliente digita o telefone que usou; o sistema manda um código por SMS ou WhatsApp; com o código certo, mostra as
  reservas dos últimos 30 dias daquele número.
- **Sem o código por SMS, não dá:** qualquer pessoa que soubesse um número veria onde e o que a outra comprou. Isso
  abre o telefone como chave de busca de dados pessoais.
- **Com o código, custa dinheiro e quebra regras atuais:** SMS ou WhatsApp oficial são pagos por mensagem; o sistema
  hoje proíbe envio para fora (a regra de arquitetura que protege o PIN, DF-14); precisa de limite contra abuso
  (alguém disparando SMS para números de outros). E o histórico só cobre 30 dias, porque o telefone é apagado na
  anonimização.

### 2.4 Opção D: conta opcional do cliente (Fase 3, se a associação quiser)

- Cliente cria conta (e-mail com link de entrada, por exemplo) e vê todas as reservas em qualquer aparelho.
- É a solução completa, mas é a maior: login novo, envio de e-mail (serviço pago ou configuração de servidor de
  e-mail), recuperação de acesso, regra nova de LGPD (consentimento, prazo de guarda, exclusão a pedido), e muda a
  anonimização de 30 dias, que hoje vale para todas as reservas. Também esbarra na DF-16, que deixou conta de cliente
  para depois de ouvir a associação no piloto.

### 2.5 O que já resolve hoje, sem construir nada

Quem perdeu o código pode **pedir à banca**: o feirante vê a reserva na lista dele, com nome e telefone, por 30
dias, e pode dizer o código. Vale pôr isso nos guias junto com a mudança (seção 6).

---

## 3. Recomendação (escolhida por ele em 18/12/2026)

**A com B, numa fatia só de tela.** O cliente não precisa fazer nada para o código ficar guardado, ganha a lista
"Minhas reservas" com banca, lugar, box e itens, e tem como mandar o link para si mesmo para não perder ao trocar de
celular. Custo zero, sem mudança no servidor e sem dado pessoal novo. C e D ficam registradas para a Fase 3, depois
do piloto.

---

## 4. Decisões do plano (recomendações, a confirmar)

| # | Assunto | Recomendação |
|---|---|---|
| **HC-1** | Quando gravar no aparelho | **Na hora em que a reserva é aceita**, na tela "Reserva enviada", sem o cliente tocar em nada. Também ao abrir "Sua reserva" (atualiza a linha) |
| **HC-2** | O que gravar | Código, banca (id e nome), dia, horário, lugar, boxes daquele dia, itens (nome e quantidade), soma, valor que o feirante pôs, se o pagamento foi recebido (P-3), estado e quando foi atualizado. **Nunca** nome, telefone, observação nem a chave Pix (a chave pode mudar; o Pix só aparece com a página aberta, como hoje) |
| **HC-3** | Qual box mostrar | **O box do dia da reserva**, gravado na hora, com o texto "Box no dia da reserva". Enquanto o link vale, a página "Sua reserva" continua mostrando o box de hoje, como já faz |
| **HC-4** | Mensagem do "Falar no WhatsApp" | Passa a levar o link além do código |
| **HC-5** | Atualização da lista | Só as reservas que ainda podem mudar, uma consulta cada, ao abrir a lista e ao tocar em "Atualizar". Sem endpoint novo de várias reservas de uma vez |
| **HC-6** | Reservas de antes da mudança | As cópias que já estão no aparelho (de quem abriu o link) entram na lista na primeira vez |
| **HC-7** | Apagar | "Tirar da lista" em cada linha e "Limpar o histórico" na tela. Detalhes na seção 10 (HC-11 a HC-18) |
| **HC-8** | Nome na tela | **"Minhas reservas"**, para combinar com "reserva" no resto do sistema e nos guias |
| **HC-9** | iPhone | Na "Minhas reservas", no Safari fora da tela de início, uma linha: "No iPhone, adicione o app à tela de início para não perder este histórico." |
| **HC-10** | Quantidade guardada | Até 50 reservas; acima disso sai a mais antiga |

---

## 5. Perguntas para ele (respondidas em 18/12/2026)

Resposta dele: "Pode fazer o que sugeriu". Valem as três recomendações abaixo.

- **P-1. Qual caminho?** **Decidido: A com B.** Recomendei **A com B** (lista no celular e enviar o link para si mesmo). As outras: só B
  (mais simples, sem lista), C (pelo telefone, pago por SMS) ou D (conta, Fase 3).
- **P-2. Por quanto tempo o histórico fica no celular do cliente?** O link só funciona 30 dias. Recomendo **6
  meses** no aparelho, para o cliente lembrar de banca e box de uma feira para outra. Outras: 30 dias (igual ao
  link) ou 1 ano. **Decidido: 6 meses**, contados da data da reserva, e no máximo 50 reservas (HC-10).
- **P-3. Mostrar o valor no histórico?** Recomendo **sim**: a soma dos itens ou o valor que o feirante pôs, e
  "Pagamento recebido" quando ele marcou. Fica só no celular do cliente. A alternativa é mostrar só itens e
  quantidades. **Decidido: sim**, mostrar o valor e "Pagamento recebido".

---

## 6. O que muda por dentro (para A com B)

| Peça | Mudança |
|---|---|
| Servidor | **Nenhuma.** Sem migration, sem endpoint novo. O `POST` da reserva já devolve código, dia, horário, lugar, boxes e itens; a consulta pública já existe |
| `reservar.ts` | Grava o resumo ao receber `ReservaCriada`; aviso "Fica em Minhas reservas"; botões Copiar, Enviar pelo WhatsApp e Compartilhar; link na mensagem para a banca |
| `acompanhar-reserva.ts` | Atualiza a linha do histórico a cada leitura; mesmos três botões de enviar |
| Novo `core/historico/historico-do-cliente.ts` | Ler, gravar, migrar as cópias antigas (HC-6), limite de 50 (HC-10), prazo (P-2), tirar uma, limpar tudo ou só as terminadas, desfazer (seção 10) |
| Nova tela `features/vitrine/minhas-reservas.ts` e rota `/minhas-reservas` | Carregada sob demanda; o JS inicial não muda |
| `vitrine.ts` e `banca-publica.ts` | Link "Minhas reservas" quando houver alguma guardada |

### Testes previstos
- Unidade: o histórico grava sem nome, telefone, observação e chave Pix; migra as cópias antigas; corta em 50;
  apaga as vencidas pelo prazo; funciona sem `localStorage` (navegador bloqueado) sem quebrar a reserva.
- Tela: "Reserva enviada" grava e mostra o aviso; "Minhas reservas" lista em ordem, consulta só as abertas, mostra
  "Link vencido" depois dos 30 dias; o texto do WhatsApp leva o link.
- Apagar (seção 10): tirar uma terminada sai na hora com "Desfazer"; tirar uma aberta pede confirmação com o código;
  "Limpar o histórico" com reservas abertas oferece "Só as terminadas" e "Tudo"; apagar também tira a cópia
  `feira:acompanhamento:CODIGO` e ela não volta sozinha na migração (HC-6); "Desfazer" devolve a linha igual;
  nenhuma chamada ao servidor ao apagar; funciona sem internet; com a lista vazia, o link "Minhas reservas" some
  da vitrine.
- E2E: reservar, fechar a tela sem tocar em nada, abrir a vitrine, tocar em "Minhas reservas", ver a reserva com
  banca, lugar e box; o feirante confirma; a lista mostra "Confirmada". Acessibilidade (axe) e 360 px sem rolagem
  lateral.

### Documentos
- `guia-do-feirante.md`: o cliente acha a reserva em "Minhas reservas"; se perdeu o código, o feirante pode dizer.
- `guia-da-associacao.md` e `manual-diretoria.md`: uma linha sobre o histórico no celular do cliente.
- `gate-de-piloto.md`: no Android com Chrome e no iPhone com Safari, reservar, fechar, voltar no dia seguinte e
  achar a reserva; no iPhone, com e sem o app na tela de início.
- `prd.md` e `fase-2-plano.md`: nota de que a lista no aparelho entrou e a conta de cliente (DF-16) continua para
  depois.

---

## 7. Riscos

- **R-1, iPhone apaga o histórico:** o Safari apaga os dados de um site não aberto há 7 dias, se o app não estiver na
  tela de início. Mitigação: a B (link no WhatsApp) e o aviso HC-9. Conferir no gate.
- **R-2, link aberto dentro de outro app:** o navegador interno de alguns apps (Instagram, por exemplo) guarda os
  dados separado do navegador normal; a reserva feita ali não aparece no Chrome. Mitigação: a B.
- **R-3, celular emprestado ou da família:** quem usar o aparelho vê o histórico. Mitigação: sem nome nem telefone,
  e "Limpar o histórico" (seção 10).
- **R-5, cliente apaga achando que cancela:** a reserva continua na banca. Mitigação: o texto da confirmação diz isso
  com todas as letras (HC-13).
- **R-6, cliente apaga sem querer uma reserva aberta e perde o código:** Mitigação: a confirmação mostra o código e o
  botão "Copiar link", e há "Desfazer" (HC-12, HC-15). Se ainda assim perder, a banca vê o código na lista dela.
- **R-4, link repassado:** quem receber o link vê o estado, a banca e os itens daquela reserva por 30 dias, nunca
  nome nem telefone (já é assim desde a F2-S9).

---

## 8. Fora deste plano

Conta de cliente (D), recuperação por telefone (C), aviso automático ao cliente quando o feirante confirmar (DF-14
segue só para o feirante), levar o histórico de um celular para outro, "pedir de novo" a partir do histórico e
favoritos de banca.

## 9. Próximos passos

1. ~~Ele responde P-1 a P-3.~~ Respondidas em 18/12/2026: A com B, 6 meses, mostrar valor e pagamento.
2. Com o sim dele, o plano vai para a `main`.
3. Quando ele pedir, a fatia é construída (só tela), com testes, guias e PDFs. As HC-1 a HC-10 ficam como
   recomendadas, a revisar por ele se quiser.

---

## 10. Limpar ou excluir do histórico (pedido dele, 19/12/2026)

Ele pediu: "Inclua a possibilidade do cliente limpar ou excluir registro de histórico". As decisões abaixo seguem a
mesma linha do resto do plano: tudo acontece **só no celular do cliente**, sem login e sem falar com o servidor.

### 10.1 Como o cliente usa

- **Tirar uma reserva da lista:** cada linha de "Minhas reservas" tem o botão **"Tirar da lista"**.
  - **Reserva terminada** (recusada, expirada, retirada, encerrada ou com o link vencido): sai na hora, e aparece
    embaixo a faixa "Reserva tirada da lista." com o botão **"Desfazer"**.
  - **Reserva ainda aberta** (aguardando resposta, ou confirmada e a feira ainda não passou): antes de tirar, o app
    pergunta: "Tirar a reserva CODIGO da lista? Ela continua valendo na banca. Sem a lista, você só acha a reserva
    pelo código ou pelo link." Botões: **"Copiar link"**, **"Tirar da lista"** e **"Voltar"**.
- **Limpar o histórico inteiro:** no fim da lista, o botão **"Limpar o histórico"**. O app pergunta antes:
  - Sem reserva aberta: "Apagar as N reservas deste celular? Isso não cancela nenhuma reserva." Botões:
    **"Apagar tudo"** e **"Voltar"**.
  - Com reserva aberta: "Você tem N reservas ainda abertas. Apagar só as terminadas ou tudo?" Botões:
    **"Só as terminadas"**, **"Apagar tudo"** e **"Voltar"**.
  - Depois de apagar, a faixa "Histórico apagado." com **"Desfazer"**.
- **Na página "Sua reserva"** não há botão de apagar: ela é a reserva em si, e o link continua funcionando. O lugar de
  apagar é a lista.

### 10.2 Decisões

| # | Assunto | Recomendação |
|---|---|---|
| **HC-11** | O que "apagar" apaga | **Só o que está no celular:** a linha do histórico e a cópia guardada da página "Sua reserva" (`feira:acompanhamento:CODIGO`). Se a cópia ficasse, a migração (HC-6) traria a reserva de volta sozinha |
| **HC-12** | Reserva aberta | Pede confirmação com o código à vista e o botão "Copiar link", para o cliente não perder o único jeito de voltar à reserva. A terminada sai sem perguntar, com "Desfazer" |
| **HC-13** | O que acontece no servidor | **Nada.** Apagar não cancela a reserva, não avisa a banca e não apaga os dados no servidor. A reserva continua com o feirante, e o nome e o telefone do cliente saem do servidor aos 30 dias, como hoje (anonimização). Para cancelar, o cliente fala com a banca (C-10 da F2-S9) |
| **HC-14** | Limpar com reservas abertas | Oferece "Só as terminadas" além de "Apagar tudo", porque o caso mais comum é querer tirar o que já passou e manter o que ainda vai buscar |
| **HC-15** | Desfazer | Por 10 segundos depois de tirar uma ou limpar, a faixa mostra "Desfazer", que devolve exatamente o que saiu. Depois disso não volta |
| **HC-16** | Se o cliente abrir o link de novo | A reserva volta para a lista, porque abrir o link é sinal de que ele quer acompanhar (HC-1). O que foi apagado não volta de outro jeito |
| **HC-17** | Sem internet | Apagar funciona sem internet: não depende do servidor |
| **HC-18** | Lista vazia | Depois de limpar tudo, o link "Minhas reservas" some da vitrine e da página da banca até a próxima reserva (como na seção 2.1) |

### 10.3 Privacidade e segurança

- Não há endpoint novo nem chamada ao servidor ao apagar, então não abre caminho para apagar a reserva de outra
  pessoa nem para adivinhar códigos.
- O histórico só guarda o que já não identifica a pessoa (sem nome, telefone nem observação, HC-2). "Limpar o
  histórico" serve sobretudo para celular emprestado ou da família (R-3).
- **Dados no servidor:** apagar no celular não é o pedido de exclusão da LGPD. O nome e o telefone do cliente já saem
  do servidor aos 30 dias. Se um cliente pedir para apagar antes disso, o pedido vai à associação, como qualquer
  outro pedido de dados pessoais. Isso fica fora deste plano.

### 10.4 O que muda no resto do plano

- HC-7 aponta para esta seção; a peça `historico-do-cliente.ts` ganha tirar uma, limpar tudo ou só as terminadas e
  desfazer; os testes da seção 6 ganham os casos de apagar; R-5 e R-6 entram nos riscos.
- `guia-do-feirante.md`: uma linha dizendo que o cliente pode apagar a lista no celular dele, e que isso não cancela
  a reserva nem some da lista do feirante.
- `gate-de-piloto.md`: no celular do cliente, tirar uma reserva aberta, conferir que o feirante ainda a vê, e abrir
  o link de novo para ela voltar.

---

## 11. Construção (19/12/2026)

Pedido dele em 19/12/2026: "Construir o histórico". Construída a opção A com B e a seção 10, só tela: **sem
migration, sem endpoint novo e sem dado novo no servidor.**

### 11.1 O que entrou

| Peça | O que faz |
|---|---|
| `core/historico/historico-do-cliente.ts` | Ler, gravar (lista branca de campos, HC-2), migrar as cópias antigas uma vez (HC-6), corte em 50 (HC-10) e em 6 meses (P-2), tirar, limpar tudo ou só as terminadas, desfazer (seção 10), texto para mandar a si mesmo |
| `features/vitrine/minhas-reservas.ts`, rota `/minhas-reservas` | A lista, carregada sob demanda. Atualizar, Tirar da lista, Limpar o histórico, Desfazer, aviso do iPhone |
| `features/vitrine/enviar-link.ts` | Copiar link, Enviar pelo WhatsApp e Compartilhar, nas telas "Reserva enviada" e "Sua reserva" |
| `reservar.ts` | Grava na hora do envio (HC-1), aviso "Esta reserva fica em Minhas reservas neste celular.", link na mensagem para a banca (HC-4) |
| `acompanhar-reserva.ts` | Cada leitura atualiza a linha (HC-1) ou devolve a reserva tirada (HC-16); botão **Minhas reservas** |
| `vitrine.ts`, `banca-publica.ts` | Link **Minhas reservas** só com reserva guardada (HC-18) |

JS inicial: 87,1 KB comprimido (+0,1 KB, a rota nova); a tela nova é um pedaço à parte.

### 11.2 Escolhas da construção (CH-n, a revisar por ele se quiser)

| # | Assunto | Escolha |
|---|---|---|
| **CH-1** | Onde guardar | `localStorage`, numa chave só (`feira:historico`), como a cópia da F2-S9. É pouco dado e lido na hora; o IndexedDB fica com os dados do feirante |
| **CH-2** | Migração (HC-6) | Uma vez só, marcada no próprio histórico. A cópia antiga fica como está; a data da reserva dela é o fim do link menos 30 dias |
| **CH-3** | Data da reserva gravada no envio | O relógio do celular; o fim do link é essa hora mais 30 dias. A primeira leitura de "Sua reserva" corrige pelo servidor |
| **CH-4** | Ordem da lista | Pela data da feira, a mais nova primeiro; no mesmo dia, a reserva feita por último primeiro |
| **CH-5** | Aberta e "pode mudar" | **Aberta** (pede confirmação para tirar, fica em "Só as terminadas"): aguardando resposta, ou confirmada com a feira hoje ou depois, com o link valendo. **Consulta ao abrir:** aguardando ou confirmada com o link valendo, mesmo de feira que passou (ainda pode virar "Retirada" ou "Encerrada"); no máximo **10 por vez**, as mais novas primeiro, para sobrar consulta (o limite é 20 por minuto por IP) |
| **CH-6** | Servidor não acha a reserva | A linha fica, com "Link vencido" |
| **CH-7** | Box do dia de reserva que entrou pelo link (não foi feita neste celular) | O box de hoje só vale como "box do dia" se a feira ainda não passou; senão a linha fica sem box |
| **CH-8** | Valor na linha (P-3) | "Valor combinado" (o último valor do Pix que o feirante pôs) quando há; senão a soma, com o mesmo rótulo das outras telas ("Total estimado" ou "Soma dos itens com preço") |
| **CH-9** | Itens na linha | Numa linha só: "2 kg de Tomate, 1 maço de Alface" |
| **CH-10** | Texto do "Limpar o histórico" | Sempre diz "Isso não cancela nenhuma reserva" (também com reserva aberta, R-5). Se todas estão abertas, não há "Só as terminadas" e a pergunta é "Apagar tudo mesmo assim?" |
| **CH-11** | "Desfazer" (HC-15) | Devolve a linha **e** a cópia da página "Sua reserva", como estavam |
| **CH-12** | "Enviar pelo WhatsApp" | Abre o WhatsApp sem número, com o texto da seção 2.2; "Compartilhar" só aparece onde o celular tem o menu de compartilhar |
| **CH-13** | Onde fica o link "Minhas reservas" | No topo da vitrine, logo abaixo do cabeçalho (no cabeçalho escuro não cabe em 360 px junto de "Sou feirante"); na página da banca, abaixo de "Voltar para a vitrine"; na "Reserva enviada", dentro do aviso; e um botão na "Sua reserva" |
| **CH-14** | Navegador que não deixa guardar | A reserva sai igual; só não aparece o aviso "Esta reserva fica em Minhas reservas" |
| **CH-15** | Lista ao vivo | Não: a lista consulta ao abrir e ao tocar em "Atualizar" (HC-5). A página "Sua reserva" continua ao vivo |
| **CH-16** | Sem internet | A tela é "local" na matriz offline: mostra o que está guardado e avisa "Sem conexão. A lista mostra a última situação guardada." |
| **CH-17** | Quem vê o aviso do iPhone (HC-9) | iPhone e iPad em qualquer navegador (todos usam o motor do Safari e a mesma regra dos 7 dias), fora do app na tela de início |

### 11.3 Testes

- Unidade (`historico-do-cliente.spec.ts`): sem nome, telefone, observação, chave Pix nem WhatsApp da banca; box do
  dia mantido; valor e pagamento; migração uma vez; corte em 50 e em 6 meses; sem `localStorage`; aberta, terminada e
  link vencido; tirar apaga a cópia e não volta pela migração; desfazer igual; limpar só as terminadas; abrir o link
  devolve.
- Tela (`minhas-reservas.spec.ts`, `reservar.spec.ts`, `acompanhar-reserva.spec.ts`, `vitrine.spec.ts`): ordem e
  conteúdo da linha; consulta só as abertas; sem internet; link vencido; lista vazia; tirar terminada com Desfazer
  sem chamar o servidor; Desfazer some em 10 s; tirar aberta com a pergunta, Copiar link e Voltar; limpar com e sem
  abertas; aviso do iPhone; reserva grava e mostra o aviso; WhatsApp da banca com o link; botões de mandar o link;
  sem `localStorage` a reserva sai igual; link na vitrine e na banca só com reserva guardada. Acessibilidade (axe)
  da lista, da lista vazia e do diálogo de limpar.
- E2E (`e2e/testes/minhas-reservas.spec.ts`): reservar, fechar sem tocar em nada, achar pela vitrine com banca, box
  do dia e itens, sem nome nem telefone; o feirante confirma e a lista mostra; tirar uma aberta com a pergunta,
  Desfazer, a reserva continua com o feirante, o link a devolve; limpar e o link some da vitrine; 360 px sem
  rolagem lateral. A auditoria axe no navegador real passou a incluir `/minhas-reservas`.

### 11.4 Documentos

Guia do feirante 1.20 (seção 6), guia da associação 1.17 (seção 6), manual da Diretoria 1.21 (seção 4), gate de
piloto 1.6 (linha "Minhas reservas" na seção 3), nota no `prd.md` e na DF-16 do `fase-2-plano.md`.
Telas novas nos guias: `cliente-minhas-reservas.png` e `cliente-acompanhar-reserva.png` (agora com os botões de
mandar o link). O script das telas (`e2e/telas-dos-guias`) esperava a rede parar, o que não acontece mais desde as
telas ao vivo; passou a esperar no máximo 3 s. PDFs dos três guias refeitos.

### 11.5 Conferido

Testes do frontend: 731 passando (35 novos). E2E completo contra a stack do Docker Compose: 197 passando, nenhuma
falha. JS inicial 87,1 KB. Nada foi para a `main`.
