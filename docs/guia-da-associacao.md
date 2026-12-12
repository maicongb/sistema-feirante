# Guia da Associação (Diretoria)

Como administrar o sistema da feira. Funciona no computador (recomendado) e no celular. Versão 1.2 (F2-S10: quem leu o comunicado, seção 5). Versão 1.1: F2-S6, documento em PDF no comunicado, seção 5.

## 1. Entrar

Abra o endereço do app, vá em **Sou da Diretoria** (ou `/diretoria/entrar`), digite **e-mail** e **senha** e toque em **Entrar**. O menu tem: **Associados, Setores e boxes, Cobrança, Comunicados, Dias de feira, Categorias**.

## 2. Montar a feira (faça nesta ordem, uma vez)

1. **Setores e boxes:** crie os setores ("Nome do novo setor") e depois os boxes, cada um dentro de um setor. Setor só sai se não tiver boxes. É aqui também que você pode definir um **valor próprio para um box** (zero isenta o box; vale para as próximas mensalidades).
2. **Dias de feira:** marque os dias e os horários de **Abre** e **Fecha** e toque em **Salvar dias de feira**. O fechamento precisa ser depois da abertura.
3. **Categorias:** as categorias dos produtos (hortifrúti etc.). Dá para criar, renomear e remover; categoria em uso não sai.
4. **Cobrança, Configuração de cobrança:** valor padrão por box, dia do vencimento (1 a 28), tolerância em dias, **chave Pix** e **WhatsApp** da associação, **nome do recebedor** e **cidade** (ligam o Pix com valor para o feirante; veja a seção 12 do manual da Diretoria), e o limite de reservas pendentes por telefone e banca.

## 3. Associados

**Cadastrar:** Associados, **Novo associado**: nome, telefone e **PIN inicial** (o sistema gera, ou você digita). Toque em **Cadastrar associado**.
- O PIN aparece **uma única vez** ("Este PIN só aparece agora. Anote e entregue ao associado"). Entregue pessoalmente. O sistema **não envia** o PIN por mensagem.

**Lista:** mostra nome, telefone, status, valor em aberto e vencido. Etiquetas: **Em atraso** e **Pagamento informado** (o feirante avisou que pagou).

**Ficha do associado** (toque na linha):
- **Salvar dados:** altera nome e telefone (o telefone novo passa a ser o login).
- **Suspender associado** (com motivo opcional) e **Reativar associado**. Suspenso some da vitrine e não recebe reservas.
- **Vincular box:** escolha um box livre. **Desvincular** libera o box; o histórico fica guardado.
- **Redefinir PIN:** quando o feirante esquece o PIN ou a conta bloqueia. Gera um PIN novo (também mostrado uma vez) e derruba as sessões abertas dele.
- Histórico de mudanças de status e atalho **Ver lançamentos**.

## 4. Cobrança

**Cobrança** lista os lançamentos (mensalidades e taxas), com filtros por mês e situação.
- **Gerar mensalidades:** escolha o **mês**, veja a **prévia** (quem entra e quem fica de fora e por quê) e confirme. Gerar de novo o mesmo mês não duplica.
- **Dar baixa:** quando o dinheiro chegou, informe a data e a forma de pagamento. **Estornar** desfaz a baixa. **Cancelar** cancela um lançamento.
- **Nova taxa:** taxa avulsa para um associado.
- **Pagamento informado:** lançamentos em que o feirante já avisou. Confira o Pix e dê a baixa.
- **Inadimplência:** passou do vencimento, o associado fica inadimplente; depois da **tolerância** em dias, a banca sai da vitrine até regularizar (a baixa a traz de volta).

## 5. Comunicados

**Novo comunicado:** título, texto e **validade** (opcional). Há a opção de **mostrar na vitrine**; ao marcá-la, o sistema pede confirmação, porque qualquer pessoa verá. Dá para **Editar** e **Retirar**. Quem já abriu o app pode continuar vendo o comunicado retirado sem internet até a próxima atualização da lista.

**Documento em PDF (opcional):** um PDF de até 5 MB por comunicado (ata, regulamento). Quem pode ler o comunicado vê **Baixar documento**; num comunicado para todo mundo, qualquer pessoa baixa pela vitrine, então não anexe documento com dado pessoal. Retirar apaga o PDF; no comunicado vencido ninguém baixa. Passo a passo no `manual-diretoria.md`, seção 10.

**Quem leu:** num comunicado **Só associados**, **Ver quem não leu** mostra "Lido por N de M associados" e a lista de quem ainda não abriu, com **Chamar no WhatsApp** (abre o seu WhatsApp com a mensagem pronta; o sistema não envia nada). "Lido" quer dizer que a pessoa abriu o comunicado, não que entendeu. Passo a passo no `manual-diretoria.md`, seção 13.

## 6. Rotinas automáticas (você não precisa fazer nada)

- Reservas pendentes **expiram** sozinhas quando a feira fecha.
- Nome, telefone e observação do cliente são **apagados após 30 dias** (LGPD). Itens, estado e datas ficam.
- O cliente acompanha a reserva pelo **link com o código** que aparece depois de reservar (`/reserva/CODIGO`). A página mostra o estado, a banca, os itens e o horário, nunca o nome nem o telefone, e funciona por 30 dias. Ninguém recebe aviso automático: o feirante continua podendo avisar pelo WhatsApp.
- Inadimplência e visibilidade da vitrine são reavaliadas todo dia.

## 7. Boas práticas

- Entregue o PIN pessoalmente e peça ao feirante que o troque no primeiro acesso.
- Gere as mensalidades no início do mês e dê a baixa assim que conferir o Pix.
- A Diretoria trabalha **com conexão**: as ações dela não ficam em fila offline.
- Instalação, atualização e uso sem sinal: `docs/manual-diretoria.md`. Servidor, backup e restauração: `docs/operacao.md`.
