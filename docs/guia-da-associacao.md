# Guia da Associação (Diretoria)

Como administrar o sistema da feira. Funciona no computador (recomendado) e no celular. Versão 1.19 (resumo do mês pelo mês em que o dinheiro entrou, com o mês de referência, seção 4). Versão 1.18 (Minhas reservas: o cliente vê no próprio celular as reservas que fez, seção 6). Versão 1.17 (usa primeiro, paga depois: a mensalidade de um mês vence no mês seguinte e é gerada depois que o mês termina; gere antes de suspender quem sai, seções 2, 3, 4 e 7). Versão 1.16 (cartaz com uma folha por lugar e escolha de lugar para imprimir os cartazes de uma feira, seção 3). Versão 1.15 (montagem da feira em passos na ordem do menu, com exemplos: lugares, dias de feira, setores e boxes, associados, categorias, cobrança e conferência, seção 2; menu na ordem de cadastro, seção 1; desfazer encerramento de dia e box na página da reserva, seções 3 e 6). Versão 1.14 (preço em número no produto e soma da reserva, seção 6). Versão 1.13 (Pix da banca: o feirante pode receber o pagamento da reserva por Pix na própria conta, seção 6). Versão 1.12 (segurança: troca da senha da conta inicial no primeiro acesso, seção 1; senha para mudar o Pix e aviso de 7 dias, seção 2; desligar e religar o acesso, seção 3). Versão 1.11 (mensalidade por dia no valor exato, sem arredondar, seção 4). Versão 1.10 (telas do sistema junto dos passos, com dados de exemplo fictícios). Versão 1.9 (feira itinerante completa: ordem da montagem com os lugares primeiro e o primeiro passo de renomear "Local da feira", seção 2; box por lugar e dias do associado novo, seção 3; vitrine e reservas por data, seção 6). Versão 1.8: FI-S5, cobrança por dia de feira, seções 2 e 4. Versão 1.7: FI-S4, vitrine e reservas por dia, seção 2. Versão 1.6: FI-S3, dias na feira de cada associado, seção 3. Versão 1.5: FI-S2, setores e boxes de cada lugar, seção 2. Versão 1.4: FI-S1, lugares da feira e mudanças por data, seção 2. Versão 1.3 (Fase 2 completa: contas da Diretoria e Minha conta, seção 1; cartaz da banca e foto na carteirinha, seção 3; comprovante na baixa e resumo do mês, seção 4). Versão 1.2: F2-S10, quem leu o comunicado, seção 5. Versão 1.1: F2-S6, documento em PDF no comunicado, seção 5.

## 1. Entrar

Abra o endereço do app, vá em **Sou da Diretoria** (ou `/diretoria/entrar`), digite **e-mail** e **senha** e toque em **Entrar**. O menu está na ordem em que você cadastra: **Lugares, Dias de feira, Setores e boxes, Associados, Cobrança, Comunicados, Categorias, Contas**. No alto ficam **Minha conta** e **Sair**. Na primeira vez, siga a seção 2, passo a passo.

<img src="imagens/guias/diretoria-entrar.png" alt="Entrada da Diretoria" width="614" height="460">

**Contas da Diretoria:** uma conta por pessoa, com o próprio e-mail e a própria senha, para o sistema registrar quem fez cada coisa. Tenha pelo menos duas contas ativas: se alguém esquecer a senha, a outra pessoa redefine.
- **Trocar a sua senha:** **Minha conta**, senha atual, a nova duas vezes e **Trocar senha** (pelo menos 10 caracteres). A conta inicial (a de quem instalou o sistema) é levada a **Minha conta** no primeiro acesso e só usa o resto depois de trocar a senha.

  <img src="imagens/guias/diretoria-minha-conta.png" alt="Tela Minha conta" width="614" height="460">

- **Criar a conta de outra pessoa:** **Contas**, **Nova conta**, nome e e-mail, com **Gerar senha** escolhido. A senha aparece **uma única vez**: entregue pessoalmente. No primeiro acesso, a pessoa precisa trocar a senha antes de usar o resto.

  <img src="imagens/guias/diretoria-contas.png" alt="Tela Contas da Diretoria" width="614" height="460">

- **Esqueceu a senha:** em **Contas**, **Redefinir senha**. **Saiu da Diretoria:** **Desativar** (o histórico fica; **Reativar** traz de volta). Ninguém desativa a própria conta nem a última ativa.
- Passo a passo no `manual-diretoria.md`, seção 6.

## 2. Montar a feira (faça nesta ordem, uma vez)

A ordem é a do menu, da esquerda para a direita: **Lugares**, **Dias de feira**, **Setores e boxes** e **Associados**. Cada passo depende do anterior: o dia de feira usa o lugar, o box usa o lugar, e o associado usa o box e os dias. Os exemplos abaixo são fictícios; troque pelos dados da sua feira. No fim, o passo 7 diz como conferir.

**O exemplo:** uma feira que acontece na **segunda** em Samambaia e na **terça** no Riacho Fundo I, com a banca da Maria no box 1 de Samambaia e no box 5 do Riacho Fundo I.

### Passo 1. Lugares

O sistema já começa com um lugar chamado **"Local da feira"**. Use-o para o primeiro lugar e cadastre os outros.

1. **Lugares**, no "Local da feira", toque em **Editar**. Nome: `Feira de Samambaia`. Endereço: `QS 1, Samambaia, DF`. Salve.
2. Em **Novo lugar**: nome `Riacho Fundo I`, endereço `QN 5, Riacho Fundo I, DF`. Toque em **Adicionar lugar**.
3. O endereço é opcional, mas com ele a vitrine mostra o botão **Ver no mapa**. Confira tocando em **Ver no mapa** na própria lista.

<img src="imagens/guias/diretoria-lugares.png" alt="Tela Lugares" width="595" height="592">

### Passo 2. Dias de feira

1. **Dias de feira**: marque **Segunda**, com **Abre** `07:00`, **Fecha** `13:00` e **Lugar** `Feira de Samambaia`.
2. Marque **Terça**, com `07:00`, `13:00` e **Lugar** `Riacho Fundo I`.
3. Toque em **Salvar dias de feira**. O fechamento precisa ser depois da abertura.
4. Depois, quando uma data for cancelada ou mudar de lugar, marque em **Lugares**, **Nova mudança** (`manual-diretoria.md`, seção 14). Ao cancelar, a mensagem diz quantas reservas a data tinha.

### Passo 3. Setores e boxes

Aqui é fácil errar: o setor e o box ficam **no lugar que estiver escolhido** no campo **Lugar**, no alto da tela. Escolha o lugar **antes** de criar. Um box não muda de lugar depois de criado.

1. **Setores e boxes**, **Lugar**: `Feira de Samambaia`. Crie o setor `Hortifrúti` e, dentro dele, o box `1`.
2. Troque o **Lugar** para `Riacho Fundo I`. Crie o setor `Hortifrúti` (o mesmo nome pode existir em outro lugar) e o box `5`.
3. No mesmo lugar, o número do box e o nome do setor não se repetem. O box `1` de Samambaia e o box `1` do Riacho Fundo I são boxes diferentes.
4. Setor só sai se não tiver boxes. Aqui também dá para definir um **valor próprio para um box** (zero isenta o box; vale para as próximas mensalidades).

<img src="imagens/guias/diretoria-setores-e-boxes.png" alt="Tela Setores e boxes com o lugar escolhido" width="614" height="839">

### Passo 4. Associados

Detalhes na seção 3. Resumo com o exemplo:

1. **Associados**, **Novo associado**: nome `Maria da Silva`, telefone `(61) 98765-4321`. Toque em **Cadastrar associado** e **anote o PIN**: ele aparece uma única vez.
2. Na ficha, **Vincular box**: escolha `Box 1 · Hortifrúti · Feira de Samambaia`, depois `Box 5 · Hortifrúti · Riacho Fundo I`. Confira que o último nome de cada linha é o **lugar certo**.
3. Em **Dias na feira**: **Dia da semana** `Segunda · Feira de Samambaia` e **Marcar dia**; depois `Terça · Riacho Fundo I`. Sem dias marcados, a banca aparece em todas as datas da vitrine e, na cobrança por dia, fica sem mensalidade.

### Passo 5. Categorias

O sistema já traz Alimentos, Hortifrúti, Cosméticos, Roupas, Utilidades e Outros. Em **Categorias**, crie só o que faltar (por exemplo, `Frutas`). Dá para renomear e remover; categoria em uso não sai.

<img src="imagens/guias/diretoria-categorias.png" alt="Tela Categorias" width="614" height="588">

### Passo 6. Configuração de cobrança

**Cobrança**, **Configuração de cobrança**. Exemplo:

- **Como a mensalidade é calculada:** `Por dia de feira`, **Valor por feira** `R$ 32,50` (outras regras: **Mensal por box** e **Por dia e por lugar**; veja a seção 4).
- **Dia do vencimento, no mês seguinte** `10` (de 1 a 28) e **tolerância** `15` dias. Com o dia 10, a mensalidade de dezembro vence em 10 de janeiro: a associação cobra depois do uso.
- **Chave Pix** e **WhatsApp** da associação, **nome do recebedor** e **cidade** (ligam o Pix com valor para o feirante; `manual-diretoria.md`, seção 12) e o limite de reservas pendentes por telefone e banca.
- Mudar a chave Pix, o recebedor, a cidade ou o WhatsApp pede a sua senha e deixa um aviso por 7 dias para todas as contas da Diretoria.

<img src="imagens/guias/diretoria-configuracao-mensalidade.png" alt="Configuração: como a mensalidade é calculada" width="336" height="463">

### Passo 7. Conferir

1. Abra a vitrine (o endereço do app, sem entrar). O aviso "Próxima feira" deve mostrar o dia, o horário e o lugar.
2. Escolha a data de uma segunda: a banca da Maria só aparece se ela tiver **produto** (o feirante cadastra, depois de abrir **Minha banca**) e deve mostrar `Box 1 · Hortifrúti · Feira de Samambaia`. Numa terça: `Box 5 · Hortifrúti · Riacho Fundo I`.
3. A vitrine só oferece as datas dos **próximos 7 dias**. Numa quarta não há feira, então nenhuma banca aparece.
4. Se a banca aparecer sem box, o box foi criado no lugar errado: desvincule, crie o box no lugar certo (Passo 3) e vincule de novo.

## 3. Associados

**Cadastrar:** Associados, **Novo associado**: nome, telefone e **PIN inicial** (o sistema gera, ou você digita). Toque em **Cadastrar associado**.

<img src="imagens/guias/diretoria-novo-associado.png" alt="Tela Novo associado" width="614" height="460">

- O PIN aparece **uma única vez** ("Este PIN só aparece agora. Anote e entregue ao associado"). Entregue pessoalmente. O sistema **não envia** o PIN por mensagem.

  <img src="imagens/guias/diretoria-pin-gerado.png" alt="PIN gerado, mostrado uma única vez" width="614" height="460">

**Lista:** mostra nome, telefone, status, valor em aberto e vencido. Etiquetas: **Em atraso** e **Pagamento informado** (o feirante avisou que pagou).

<img src="imagens/guias/diretoria-associados.png" alt="Lista de associados" width="614" height="460">

**Ficha do associado** (toque na linha):

<img src="imagens/guias/diretoria-ficha.png" alt="Ficha do associado" width="614" height="460">

- **Salvar dados:** altera nome e telefone (o telefone novo passa a ser o login).
- **Suspender associado** (com motivo opcional) e **Reativar associado**. Suspenso some da vitrine e não recebe reservas.
- **Vincular box:** escolha um box livre. A lista separa os boxes por lugar; quem vai a mais de um lugar recebe um box em cada um. **Desvincular** libera o box; o histórico fica guardado.

  <img src="imagens/guias/diretoria-ficha-boxes.png" alt="Boxes na ficha do associado" width="595" height="235">

- **Dias na feira:** marque em quais dias da semana a banca vai (**Dia da semana**, **A partir de** e **Marcar dia**) e, quando ele avisar, as datas em que não vai (**Adicionar data**). **Encerrar** tira um dia guardando o histórico: o **último dia ainda vale** (quem encerra em 15/12 ainda vai no dia 15 e deixa de ir a partir do dia 16), e a tela explica isso antes de confirmar. Se marcou errado, enquanto o último dia não passou o dia mostra o selo vermelho **Encerrado** e o botão **Desfazer encerramento**. Passo a passo no `manual-diretoria.md`, seção 16. **Associado novo começa sem dias marcados:** marque os dias dele. Sem dias, a banca aparece em todas as datas da vitrine e, na cobrança por dia, fica sem mensalidade ("sem feira no mês").

  <img src="imagens/guias/diretoria-ficha-dias.png" alt="Dias na feira na ficha do associado" width="595" height="563">

- **Redefinir PIN:** quando o feirante esquece o PIN, o celular some ou ele não consegue entrar mesmo com o PIN certo (alguém pode estar errando o PIN dele de propósito; o PIN novo libera na hora). Gera um PIN novo (também mostrado uma vez) e derruba as sessões abertas dele.
- **Desligar acesso:** para quem saiu ou foi afastado da associação. O feirante sai do app na hora e não entra mais; o associado fica suspenso (some da vitrine e a mensalidade deixa de ser gerada). Gere antes as mensalidades do último mês que ele usou, senão ele fica sem a desse mês. O cadastro e as cobranças ficam guardados. **Religar acesso** devolve a entrada com o mesmo PIN; para a banca voltar, reative o associado. Passo a passo no `manual-diretoria.md`, seção 19.
- Histórico de mudanças de status e atalho **Ver lançamentos**.
- **Foto do associado** (logo abaixo de **Dados**, opcional): **Tirar ou escolher foto**, confira a prévia e **Salvar foto**. **Remover foto** tira. Ela aparece só na carteirinha dele e na ficha, nunca na vitrine nem no cartaz. Peça licença antes de fotografar. Passo a passo no `manual-diretoria.md`, seção 9.

  <img src="imagens/guias/diretoria-ficha-foto.png" alt="Foto do associado na ficha" width="160" height="292">

- **Cartaz da banca:** imprime o cartaz daquela banca, uma folha por lugar onde ela vai, com o QR Code da página dela na vitrine. É o que o feirante vê no app; use para quem pedir ou não tiver impressora.

**Cartazes das bancas:** em **Associados**, **Cartazes das bancas** e **Imprimir** sai uma folha A4 por lugar de cada banca (nome da banca, os dias e o box dela naquele lugar e QR Code). Para levar a uma feira, escolha o lugar em **Lugar** (por exemplo, Estacionamento de Samambaia): saem só as folhas de lá, uma de cada banca que vai lá, com o box de lá. Em **Todos os lugares**, as folhas vêm agrupadas por lugar. Só aparecem bancas que já existem: a banca nasce quando o feirante abre **Minha banca** pela primeira vez. Banca fora da vitrine imprime, mas o QR mostra "Banca não encontrada" até ela voltar. Imprima sempre pelo endereço oficial do sistema, porque o QR leva para o endereço por onde ele foi aberto. Passo a passo no `manual-diretoria.md`, seção 7.

<img src="imagens/guias/diretoria-cartazes.png" alt="Cartazes das bancas" width="614" height="460">

## 4. Cobrança

**Cobrança** lista os lançamentos (mensalidades e taxas), com filtros por mês e situação.

<img src="imagens/guias/diretoria-cobrancas.png" alt="Tela Cobranças" width="614" height="460">

- **Gerar mensalidades:** escolha o **mês que a feira usou**, veja a **prévia** (o vencimento, a regra em uso, quem entra e quem fica de fora e por quê) e confirme. Gerar de novo o mesmo mês não duplica.
  - **Quando gerar:** depois que o mês termina, nos primeiros dias do mês seguinte e antes do vencimento. Exemplo com o dia 10: gere dezembro entre 1º e 9 de janeiro. A prévia mostra **Mensalidade 12/2026, vence em 10/01/2027**. Assim as feiras canceladas e os dias mudados de dezembro já entram na conta.
  - **Mês atual:** dá para gerar, mas a prévia avisa que ele ainda não terminou: feira cancelada ou dia mudado depois de gerar não muda a mensalidade. O mês que vem não aparece na lista.
  - **Suspensos** no dia da geração ficam de fora. Se algum usou a feira no mês, lance uma **Nova taxa** para ele.
  - **Primeiro mês no sistema:** se a associação começar a usar o sistema em fevereiro, gere também **janeiro**, para ter o que receber em fevereiro.

  <img src="imagens/guias/diretoria-gerar-mensalidades.png" alt="Gerar mensalidades com a prévia" width="288" height="393">

- **Regra da mensalidade:** **Mensal por box** soma os boxes, como antes. **Por dia de feira** cobra o valor por feira vezes as datas do mês em que a banca estava marcada (feira cancelada não conta; falta conta), no valor exato: com R$ 32,50 por feira, R$ 130,00 em mês de 4 quintas e R$ 162,50 em mês de 5. **Por dia e por lugar** usa o valor de cada lugar (em **Lugares**, **Editar**); quem vai a mais de um lugar paga a soma, numa mensalidade só no mês. Cada mensalidade mostra **Como a conta foi feita**. Se você cancelar uma data depois de gerar, cancele as em aberto e gere de novo, e acerte as pagas com o feirante. Passo a passo no `manual-diretoria.md`, seção 18.

  <img src="imagens/guias/diretoria-como-a-conta.png" alt="Cobrança aberta em Como a conta foi feita" width="595" height="185">

- **Dar baixa:** quando o dinheiro chegou, informe a data e a forma de pagamento. **Estornar** desfaz a baixa. **Cancelar** cancela um lançamento.
- **Nova taxa:** taxa avulsa para um associado.
- **Pagamento informado:** lançamentos em que o feirante já avisou. Confira o Pix e dê a baixa.
- **Comprovante:** se o feirante mandou o print, a cobrança mostra **Com comprovante** e o print aparece ampliado no diálogo de **Dar baixa**. Confira valor, data e quem recebeu antes de confirmar. Depois da baixa, ele fica 90 dias em **Ver comprovante** e é apagado sozinho. Não encaminhe o print para fora da associação. Passo a passo no `manual-diretoria.md`, seção 8.

  <img src="imagens/guias/diretoria-dar-baixa.png" alt="Dar baixa com o comprovante ampliado" width="614" height="779">

- **Resumo do mês:** previsto, recebido, em aberto e vencido do mês, o recebido por forma de pagamento e quem está inadimplente ou suspenso hoje. **Baixar planilha** gera o arquivo para o contador (tem nomes e valores: envie só para quem precisa). Um pagamento conta no mês em que o dinheiro entrou, pela data do pagamento da baixa, e mostra o mês a que se refere: o que entra em janeiro pela mensalidade de dezembro aparece no resumo de janeiro, referente a dezembro. O que ainda não foi pago conta no mês do vencimento. A planilha tem a coluna **Referente a**. Passo a passo no `manual-diretoria.md`, seção 11.

  <img src="imagens/guias/diretoria-resumo-do-mes.png" alt="Resumo do mês" width="614" height="839">

- **Inadimplência:** passou do vencimento, o associado fica inadimplente; depois da **tolerância** em dias, a banca sai da vitrine até regularizar (a baixa a traz de volta). Exemplo com o dia 10 e tolerância 15: a mensalidade de dezembro deixa o associado inadimplente a partir de 11/01, e a banca sai da vitrine em 26/01. Em dezembro ninguém fica inadimplente por ela.

## 5. Comunicados

**Novo comunicado:** título, texto e **validade** (opcional). Há a opção de **mostrar na vitrine**; ao marcá-la, o sistema pede confirmação, porque qualquer pessoa verá. Dá para **Editar** e **Retirar**. Quem já abriu o app pode continuar vendo o comunicado retirado sem internet até a próxima atualização da lista.

<img src="imagens/guias/diretoria-novo-comunicado.png" alt="Novo comunicado" width="614" height="779">

**Documento em PDF (opcional):** um PDF de até 5 MB por comunicado (ata, regulamento). Quem pode ler o comunicado vê **Baixar documento**; num comunicado para todo mundo, qualquer pessoa baixa pela vitrine, então não anexe documento com dado pessoal. Retirar apaga o PDF; no comunicado vencido ninguém baixa. Passo a passo no `manual-diretoria.md`, seção 10.

**Quem leu:** num comunicado **Só associados**, **Ver quem não leu** mostra "Lido por N de M associados" e a lista de quem ainda não abriu, com **Chamar no WhatsApp** (abre o seu WhatsApp com a mensagem pronta; o sistema não envia nada). "Lido" quer dizer que a pessoa abriu o comunicado, não que entendeu. Passo a passo no `manual-diretoria.md`, seção 13.

<img src="imagens/guias/diretoria-quem-nao-leu.png" alt="Quem ainda não leu o comunicado" width="614" height="660">

## 6. Rotinas automáticas (você não precisa fazer nada)

- Reservas pendentes **expiram** sozinhas quando a feira fecha.
- Nome, telefone e observação do cliente são **apagados após 30 dias** (LGPD). Itens, estado e datas ficam.
- O cliente acompanha a reserva pelo **link com o código** que aparece depois de reservar (`/reserva/CODIGO`). A página mostra o estado, a banca, o lugar, o **box**, os itens e o horário, nunca o nome nem o telefone, e funciona por 30 dias. Ninguém recebe aviso automático: o feirante continua podendo avisar pelo WhatsApp.
- **Minhas reservas:** as reservas que o cliente faz ficam guardadas no celular dele, na tela **Minhas reservas** (link no topo da vitrine), por 6 meses, sem nome nem telefone, e sem conta de cliente. Ele também pode mandar o link para si mesmo pelo WhatsApp. Apagar dessa lista não cancela a reserva. Se ele trocar de celular, o histórico não vai junto: o link que ele mandou para si mesmo continua valendo por 30 dias.
- **Pix da banca:** cada feirante pode cadastrar a própria chave Pix (com o PIN dele). Na reserva confirmada, o cliente copia a chave ou o Pix com o valor que o feirante pôs e paga direto na conta do feirante; o feirante confere o extrato e marca como paga. A associação não recebe, não guarda e não confere esse dinheiro, e a chave da banca não aparece na vitrine.
- **Preço em número:** o feirante pode pôr no produto o preço em número com a unidade (ex.: R$ 8,50 o kg). O cliente pede na unidade, o app soma a reserva e, ao confirmar, põe a soma no valor do Pix; o feirante pode dar desconto. O preço em texto continua para ofertas como "2 por R$ 5,00".
- Inadimplência e visibilidade da vitrine são reavaliadas todo dia.
- **Vitrine por data:** o cliente escolhe a data da feira e vê as bancas que vão naquela data, com o lugar e o **Ver no mapa**. A reserva vai para a próxima data em que a banca vai. Feira cancelada e data em que o feirante não vai tiram a banca daquela data, e as reservas já feitas mostram o aviso para o feirante e para o cliente (`manual-diretoria.md`, seção 17).

  <img src="imagens/guias/cliente-vitrine-por-data.png" alt="Vitrine com uma data escolhida" width="216" height="600">

## 7. Boas práticas

- Entregue o PIN pessoalmente e peça ao feirante que o troque no primeiro acesso.
- Gere as mensalidades do mês que terminou nos primeiros dias do mês seguinte, antes do vencimento, e dê a baixa assim que conferir o Pix. Gere antes de mudar dias de feira e lugares de costume e antes de suspender quem saiu: a conta usa os dias, os lugares e o status do dia em que você gera.
- Marque as mudanças de lugar e os cancelamentos em **Lugares** assim que souber, e as datas em que o feirante não vai na ficha dele: a vitrine e as reservas seguem essas marcações. Na cobrança por dia, faça isso antes de gerar as mensalidades do mês.
- A Diretoria trabalha **com conexão**: as ações dela não ficam em fila offline.
- Instalação, atualização e uso sem sinal: `docs/manual-diretoria.md`. Servidor, backup e restauração: `docs/operacao.md`.
