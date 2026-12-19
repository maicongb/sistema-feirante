# Manual da Diretoria (piloto)

Texto para quem usa o sistema no dia a dia. Sem termos técnicos. Versão 1.23 (resumo do mês e planilha pelo mês em que o dinheiro entrou, com o mês de referência de cada pagamento, seção 11). Versão 1.22 (Minhas reservas no celular do cliente, seção 4). Versão 1.21 (usa primeiro, paga depois: a mensalidade de um mês vence no mês seguinte; quando gerar, o aviso do mês que ainda não terminou e o resumo do mês, seções 11, 18, 19 e 20). Versão 1.20 (cartaz com uma folha por lugar; imprimir os cartazes de uma feira e o de um feirante que pedir, seções 7 e 15). Versão 1.19 (preço em número e soma da reserva, seção 4). Versão 1.18 (Pix da banca: o cliente paga a reserva direto na conta do feirante, seção 4). Versão 1.17 (segurança: senha para mudar o Pix e o WhatsApp e aviso de 7 dias, seção 4; senha errada muitas vezes, seção 6; quem sai da associação e celular perdido, seção 19). Versão 1.16 (mensalidade por dia no valor exato, sem arredondar: R$ 162,50 em mês de 5 quintas, seção 18). Versão 1.15 (telas do sistema junto dos passos, com dados de exemplo fictícios). Versão 1.14 (feira itinerante completa: o lugar de cada box no cartaz, seção 7). Versão 1.13: FI-S5, cobrança por dia de feira e conta detalhada, seção 18. Versão 1.12: FI-S4, vitrine e reservas por dia, com o lugar, seção 17. Versão 1.11: FI-S3, dias na feira de cada associado e datas sem ir, seção 16. Versão 1.10: FI-S2, setores e boxes de cada lugar, seção 15. Versão 1.9: FI-S1, feira itinerante: lugares da feira e mudanças por data, seção 14. Versão 1.8: F2-S10, quem leu o comunicado, seção 13. Versão 1.7: F2-S8, Pix com valor, seção 12. Versão 1.6: F2-S7, resumo do mês e planilha, seção 11. Versão 1.5: F2-S6, documentos no mural, seção 10. Versão 1.4: F2-S5, foto na carteirinha, seção 9. Versão 1.3: F2-S4, comprovante do pagamento, seção 8. Versão 1.2: F2-S1, contas da Diretoria, seção 6; F2-S2, cartazes das bancas, seção 7.

## 1. Instalar o app no celular

- **Android (Chrome):** ao abrir o app, aparece uma faixa "Instale o app para abrir direto da tela inicial". Toque em **Instalar**. Se tocar em "Agora não", a faixa não volta naquele aparelho; para instalar depois, abra o menu do Chrome e escolha "Instalar app".
- **iPhone (Safari):** o aviso não aparece. Toque no botão de compartilhar e em **Adicionar à Tela de Início**.
- Depois de instalado, abre como um aplicativo. A Carteirinha continua aparecendo sem internet, com o horário da última atualização.

## 2. "Há uma versão nova do app"

Quando a Diretoria publica uma atualização, quem está com o app aberto vê a faixa **Atualizar**. Toque nela quando terminar o que estava fazendo: o app recarrega e passa a usar a versão nova.

## 3. Pendências: ações feitas sem internet

Quando o feirante muda a disponibilidade de um produto, confirma ou recusa uma reserva, avisa um pagamento ou marca um comunicado como lido **sem sinal**, o app guarda a ação e envia quando a conexão volta. A faixa no alto diz "N aguardando" e leva à tela **Pendências**.

<img src="imagens/guias/feirante-pendencias.png" alt="Tela Pendências no celular do feirante" width="216" height="384">

- **O envio só acontece com o app aberto.** Se o feirante fechar o app, as ações esperam no celular até ele abrir de novo.
- Cada ação mostra o que é e o estado: **Pendente de envio** (vai tentar de novo sozinha) ou **Falhou** (com o motivo, por exemplo "Esta reserva expirou").
- Numa ação que falhou: **Tentar de novo** ou **Descartar**. Descartar pergunta antes e diz o que acontece (por exemplo, "o cliente não é avisado por aqui").
- Ao **Sair** do app com ação pendente, o app avisa que ela será perdida.
- A Diretoria trabalha com conexão: as ações dela não passam por Pendências.

## 4. Pontos de atenção

- **Retirar um comunicado:** quem já abriu o app e viu o comunicado pode continuar vendo-o sem internet até a próxima atualização da lista (a cópia no aparelho é renovada quando ele volta a ter conexão).
- **Chave Pix da associação:** configurada em Cobrança, Configuração; o feirante a vê e copia em Mensalidades. Com o nome do recebedor e a cidade, ele também copia o Pix já com o valor (seção 12).
- **Mudar a chave Pix, o recebedor, a cidade ou o WhatsApp:** o sistema pede a **sua senha** para salvar. Depois, **todas as contas da Diretoria** veem, por 7 dias, um aviso no alto de todas as telas dizendo o que mudou e quando. O aviso não tem botão de fechar. Se ninguém da Diretoria combinou a mudança, troque as senhas das contas e corrija a chave na hora.
- **PIN inicial:** mostrado uma única vez, na tela depois do cadastro; entregue ao feirante pessoalmente. Se perder, a Diretoria redefine o PIN na ficha do associado.
- **Dados de clientes de reservas:** o nome e o telefone do cliente somem sozinhos 30 dias depois da reserva (LGPD); o histórico de produtos e datas fica. Backups guardam esses dados por até 14 dias a mais.
- **Link da reserva para o cliente:** depois de reservar, o cliente vê um link `/reserva/CODIGO` para acompanhar se o feirante confirmou. Quem tiver o link vê o estado, a banca, os itens e o horário (nunca o nome nem o telefone). O link para de funcionar 30 dias depois da reserva e mostra "Reserva não encontrada". Se um cliente perguntar, ele pode digitar o endereço do app seguido de `/reserva/` e o código.
- **Minhas reservas (no celular do cliente):** o cliente acha as reservas que fez naquele celular em **Minhas reservas**, por 6 meses, sem nome nem telefone. Tudo fica só no celular dele: se ele tirar uma reserva da lista ou limpar o histórico, a reserva **não é cancelada** e continua com o feirante. Se o cliente perdeu o código, o feirante vê a reserva em **Reservas** e pode dizer o código. Se um cliente pedir para apagar os dados dele antes dos 30 dias, é um pedido à associação, como qualquer outro pedido de dados pessoais.
- **Pix da banca:** o feirante que cadastrou a chave Pix dele (em **Banca**, com o PIN) recebe o pagamento da reserva direto na conta dele. O cliente só vê a chave no link da reserva confirmada. Quem diz que recebeu é o feirante, pelo extrato. Se um cliente disser que pagou e a banca não marcou, oriente o cliente a falar com o feirante: a associação não vê esse dinheiro. Se um feirante disser que a chave dele mudou sem ele mexer, toque em **Redefinir PIN** na ficha dele e peça para ele conferir a chave.
- **Preço em número e soma da reserva:** o feirante pode pôr o preço do produto em número com a unidade (quilo, unidade, maço, dúzia, bandeja, pacote ou litro). O cliente pede na unidade e o app soma; ao confirmar, a soma vai para o valor do Pix, e o feirante pode dar desconto. Se um cliente reclamar do total, quem ajusta é o feirante. O preço fica guardado na reserva, então mudar o preço depois não muda reserva já feita.

## 5. Roteiro de 10 minutos para testar sem sinal (celular real)

1. Abra o app instalado, entre como feirante e abra **Produtos**.
2. No Chrome do celular, ligue o **modo avião** por 1 minuto, mude 3 produtos para indisponível e veja "3 aguardando" na faixa.

   <img src="imagens/guias/feirante-sem-conexao.png" alt="Sem conexão: ação aguardando envio" width="216" height="384">

3. Desligue o modo avião e espere até 1 minuto: os produtos devem aparecer como **Enviado** e a faixa some.
4. Repita ligando e desligando a rede a cada 20 segundos. Anote qualquer ação que fique em **Falhou** sem motivo claro.
5. Abra **Carteirinha** sem sinal: deve aparecer com "Atualizado em".

## 6. Contas da Diretoria e senha

- **Uma conta por pessoa.** Cada pessoa da Diretoria entra com o próprio e-mail e a própria senha. Assim o sistema registra quem fez cada coisa. Não empreste a sua senha.
- **Tenha pelo menos duas contas ativas.** Se uma pessoa esquecer a senha, a outra redefine. Com uma conta só, quem esquece a senha fica sem acesso e só a ajuda técnica resolve (`docs/operacao.md`, seção 9).
- **Trocar a sua senha:** toque em **Minha conta**, no alto da tela. Digite a senha atual, a nova duas vezes e toque em **Trocar senha**. A senha precisa ter pelo menos 10 caracteres; uma frase curta, como "feira de domingo cedo", é uma boa senha. No primeiro acesso da conta inicial (a de quem instalou o sistema), o sistema leva direto a **Minha conta** e só libera o resto depois da troca.

  <img src="imagens/guias/diretoria-minha-conta.png" alt="Tela Minha conta" width="614" height="460">

- **Criar a conta de outra pessoa:** **Contas**, **Nova conta**. Informe nome e e-mail. Deixe **Gerar senha** escolhido: o sistema mostra a senha **uma única vez**. Passe a senha pessoalmente; o sistema não envia para ninguém. No primeiro acesso, a pessoa é levada a **Minha conta** e só usa o resto do sistema depois de trocar a senha.

  <img src="imagens/guias/diretoria-contas.png" alt="Tela Contas da Diretoria" width="614" height="460">

- **Alguém esqueceu a senha:** em **Contas**, toque em **Redefinir senha** na conta da pessoa. A senha antiga para de valer na hora, a pessoa sai do sistema, e a senha nova aparece uma única vez, como na criação.
- **Senha errada muitas vezes:** depois de 5 erros seguidos, aquele computador ou celular espera 15 minutos para tentar de novo. Se a pessoa não entra nem com a senha certa (alguém pode estar errando a senha dela de propósito, de vários lugares), outra conta toca em **Redefinir senha** e o acesso volta na hora.
- **Alguém saiu da Diretoria:** em **Contas**, toque em **Desativar**. A pessoa perde o acesso na hora, mesmo se estiver com o sistema aberto. O histórico do que ela fez continua. Se ela voltar, toque em **Reativar**: a senha continua a mesma.
- **O que o sistema não deixa fazer:** ninguém desativa a própria conta, e a última conta ativa não pode ser desativada. Trocar o e-mail de uma conta também não é possível: crie uma conta nova e desative a antiga.

## 7. Cartazes das bancas

- **Uma folha por lugar:** cada banca tem uma folha A4 para cada lugar onde vai, com o nome da banca, os dias e o lugar ("Quintas · Estacionamento de Samambaia"), o box e o setor de lá e o QR Code da página da banca na vitrine (o mesmo em todas as folhas). Em letra pequena, os outros lugares da banca. Banca com um lugar só tem uma folha, como antes.
- **Os cartazes de uma feira:** em **Associados**, toque em **Cartazes das bancas**, escolha o lugar em **Lugar** (por exemplo, Estacionamento de Samambaia) e toque em **Imprimir**. Sai a folha de lá de cada banca que vai lá, uma por página: é o pacote para levar àquela feira.
- **Todas as bancas de uma vez:** deixe **Todos os lugares** e toque em **Imprimir**. As folhas vêm agrupadas por lugar; as bancas sem box nem dia marcado ficam no fim.

  <img src="imagens/guias/diretoria-cartazes.png" alt="Cartazes das bancas" width="614" height="460">

- **Uma banca só (para o feirante que pedir):** abra a ficha do associado e toque em **Cartaz da banca**. Saem as folhas dele, uma por lugar, iguais às que ele vê no app; em **Lugar** dá para escolher uma só. O feirante também pode imprimir ou salvar em PDF pelo próprio app.
- **Quando o dia ou o box mudar,** a folha antiga fica errada: imprima de novo e troque na banca. Mudanças de uma data só (feira cancelada, outro lugar naquele dia) não vão para o papel; aparecem na página que o QR abre.
- **Só aparecem bancas que já existem.** A banca nasce quando o feirante abre **Minha banca** no app pela primeira vez. Antes disso, a ficha mostra que o cartaz ainda não existe.
- **Banca fora da vitrine** (sem produto, suspensa ou com pendência além da tolerância): o cartaz pode ser impresso, mas a tela avisa que quem ler o QR vai ver "Banca não encontrada" até a banca voltar. O aviso não sai no papel.
- **Imprima sempre pelo endereço oficial do sistema** (o domínio da associação). O QR leva para o endereço por onde o sistema foi aberto: impresso a partir de outro endereço, o QR leva para lá.
- Para guardar os cartazes num arquivo, escolha **Salvar como PDF** na tela de impressão. Precisa de internet.

## 8. Comprovante do pagamento

O feirante pode anexar o print do pagamento a uma cobrança em aberto. É opcional: quem não manda print continua informando como antes.
- Em **Cobrança**, a cobrança com print mostra o selo **Com comprovante**. Use o filtro **Pagamento informado** para ver quem avisou que pagou.
- Ao tocar em **Dar baixa**, o print aparece ampliado no próprio diálogo. Confira valor, data e quem recebeu, e só então confirme a baixa. Se o print não bastar, peça pelo WhatsApp, como antes.

  <img src="imagens/guias/diretoria-dar-baixa.png" alt="Dar baixa com o comprovante ampliado" width="614" height="779">

- Depois da baixa ou do cancelamento, o print fica disponível por **90 dias** no botão **Ver comprovante** e depois é apagado sozinho. A baixa continua registrada.
- Se a baixa for estornada, o print volta a ficar guardado sem prazo, até a próxima baixa ou o cancelamento.
- Só o próprio feirante e a Diretoria veem o print. Ele pode ter dados bancários de quem pagou: não encaminhe para fora da associação.

## 9. Foto na carteirinha

A foto ajuda a reconhecer o associado na feira. É opcional, e só a Diretoria coloca, troca ou tira.
- Abra **Associados**, toque no associado e vá até **Foto do associado** (logo abaixo de **Dados**).
- Toque em **Tirar ou escolher foto**. No celular, dá para usar a câmera na hora ou uma foto da galeria. Confira a prévia e toque em **Salvar foto**. Precisa de internet.

  <img src="imagens/guias/diretoria-ficha-foto.png" alt="Foto do associado na ficha" width="160" height="292">

- Para trocar, faça o mesmo com outra foto: a antiga é apagada. Para tirar, toque em **Remover foto**.
- A foto aparece só na carteirinha do próprio associado e na ficha dele. Nunca aparece na vitrine nem nos cartazes.
- O feirante vê a foto nova na próxima vez que abrir a carteirinha com internet. Sem internet, ele vê a última que o celular guardou. Ao sair do app, a foto é apagada do celular dele.
- Peça licença antes de fotografar e use uma foto do rosto, de frente, sem mais ninguém.

## 10. Documento no comunicado (PDF)

Dá para anexar um PDF a um comunicado, como a ata da assembleia ou o regulamento da feira. É opcional, e só a Diretoria anexa.
- Em **Comunicados**, abra **Novo comunicado** (ou **Editar**) e vá até **Documento em PDF (opcional)**. Toque em **Escolher PDF**, confira o nome e o tamanho e toque em **Publicar** (ou **Salvar**). Precisa de internet.
- Só PDF, até 5 MB. Um arquivo que não é PDF, ou maior, é recusado na hora, com o motivo.
- Um documento por comunicado. Para trocar, escolha outro PDF e salve: o antigo é apagado. Para tirar, toque em **Remover documento** e salve (**Manter documento** desfaz antes de salvar).
- Se o texto foi salvo e o PDF não subiu (sinal fraco), aparece **"O comunicado foi salvo, mas o documento não foi enviado."** Toque em **Salvar** de novo: o comunicado não é publicado duas vezes.
- Quem pode ler o comunicado baixa o PDF pelo botão **Baixar documento**: num comunicado **Só associados**, os associados; num **Todo mundo**, qualquer pessoa na vitrine. Não anexe documento com dado pessoal (CPF, endereço, telefone) em comunicado para todo mundo.

  <img src="imagens/guias/diretoria-comunicados.png" alt="Comunicados com Baixar documento" width="614" height="460">

- Ao **Retirar** o comunicado, o PDF é apagado na hora. Num comunicado **Vencido**, o PDF fica guardado, mas ninguém baixa, nem a Diretoria; se você estender a validade, ele volta.
- O arquivo baixado se chama `comunicado-` e o número do comunicado. O PDF não fica guardado no celular de ninguém: para baixar de novo, é preciso internet.

## 11. Resumo do mês e planilha para o contador

Mostra quanto a feira esperava receber num mês, quanto entrou e quanto falta. Sem gráfico e sem contabilidade.
- Em **Cobrança**, toque em **Resumo do mês**. A tela abre no mês de hoje; para ver outro, escolha em **Mês** (até 12 meses atrás).

  <img src="imagens/guias/diretoria-resumo-do-mes.png" alt="Resumo do mês" width="614" height="839">

- **O que conta no mês:** o dinheiro que **entrou** naquele mês, pela data do pagamento que você põe na baixa, e o que **vence** nele e ainda não foi pago. Cada pagamento mostra o mês a que se refere: quem trabalhou em dezembro paga em janeiro, e esse dinheiro aparece no resumo de **janeiro**, referente a dezembro. Quem trabalhou em janeiro paga em fevereiro, com referência a janeiro.
- Ex.: 3 feirantes de R$ 162,50 em dezembro (vence em 10/01), dois pagam em 08/01 e um paga em 03/02. Em 15/01 o resumo de janeiro mostra recebido R$ 325,00 (referente a 12/2026) e R$ 162,50 em aberto e vencido. Em 03/02 o resumo de fevereiro mostra os R$ 162,50 recebidos, referente a 12/2026, e o de janeiro fica com os R$ 325,00 recebidos e nada em aberto. O resumo de dezembro não mostra essas mensalidades.
- Se você der baixa hoje com a data do pagamento de um mês que já passou, o valor entra no resumo daquele mês. Use a data em que o dinheiro entrou de verdade.
- **Previsto** é o recebido mais o em aberto. **Dos quais vencido** é a parte do em aberto que já passou do vencimento, olhando para hoje. **Cancelados** são os que venciam no mês; aparecem à parte e não entram no previsto.
- **Recebido por mês de referência** separa o que entrou por mês de serviço (por exemplo "Referente a 12/2026", ou um mês mais antigo de quem pagou atrasado) e as taxas.
- **Recebido por forma de pagamento** soma as baixas de Pix, dinheiro, boleto e outro. Um estorno tira o valor do recebido e o devolve para o em aberto do mês do vencimento.
- **Inadimplentes e suspensos (hoje)** mostra quem está assim agora, com o total em aberto de todos os meses. Toque no nome para abrir a ficha. Num mês antigo, a lista continua sendo a de hoje.
- **Baixar planilha** baixa o arquivo `cobranca-` com o ano e o mês (por exemplo `cobranca-2026-11.csv`). Ele abre no Excel ou no Google Planilhas, com uma linha por pagamento que entrou no mês e uma por cobrança que vence no mês e não foi paga: nome, box, tipo, descrição, **Referente a** (o mês do serviço da mensalidade; vazio na taxa), vencimento, valor, situação, data e forma da baixa. Somando as linhas "Pago", o contador tem o dinheiro que entrou no mês.
- A planilha não leva telefone nem a observação da baixa, mas tem nomes e valores. Guarde e envie só para quem precisa, como o contador. Cada download fica registrado.
- Precisa de internet. Nada do resumo fica guardado no celular.

## 12. Pix com valor (Pix Copia e Cola)

O feirante copia, em cada cobrança em aberto, um Pix que já vem com o valor. No app do banco ele escolhe **Pix Copia e Cola**, cola e só confere. Não há banco no meio: o dinheiro cai na conta da chave, como hoje.
- Em **Cobrança**, **Configuração**, na parte **Pagamento**, preencha **Nome do recebedor (como no banco)** (até 25 letras) e **Cidade do recebedor** (até 15 letras). Use o nome como aparece no banco da associação. Acentos podem ser digitados; no código eles vão sem acento.
- A chave precisa estar num formato do Pix: chave aleatória, e-mail, CPF, CNPJ ou celular com **+55** na frente (por exemplo +55 61 98765-4321). Um celular sem o +55 não liga o Pix com valor, porque pode ser confundido com CPF.
- Depois de salvar, a linha **Pix com valor** diz se está ligado e como a chave vai no código, ou o que falta.

  <img src="imagens/guias/diretoria-configuracao-pagamento.png" alt="Configuração: Pagamento e Pix com valor" width="336" height="427">

- Copiar o Pix **não** informa o pagamento nem dá baixa. O feirante continua tocando em **Informar pagamento**, e a Diretoria continua conferindo no extrato e dando a baixa. O código traz o identificador do lançamento (por exemplo `LANC123`), que alguns bancos mostram no extrato.
- Cobrança vencida continua com o valor original no código. Juros e multa ficam de fora.
- Antes de avisar os feirantes, teste com um pagamento pequeno em pelo menos dois apps de banco (está no gate de piloto).

## 13. Quem leu o comunicado

Num comunicado **Só associados**, a lista mostra "Lido por N de M associados". Para ver quem ainda não abriu e chamar essas pessoas:
- Em **Comunicados**, no comunicado, toque em **Ver quem não leu**. Aparecem o número de leituras, os nomes de quem ainda não abriu (por ordem alfabética) e o telefone de cada um. **Fechar a leitura** esconde a lista. Precisa de internet.

  <img src="imagens/guias/diretoria-quem-nao-leu.png" alt="Quem ainda não leu o comunicado" width="614" height="660">

- **Chamar no WhatsApp** abre o seu WhatsApp com uma mensagem pronta para aquela pessoa, com o título do comunicado. Confira e envie você mesmo: o sistema não manda nada e não guarda quem foi chamado. O botão aparece até para telefone fixo; se o número não tiver WhatsApp, o próprio WhatsApp avisa.
- "Lido" quer dizer que a pessoa **abriu** o comunicado no app, não que entendeu ou concordou. Quem abriu sem internet só aparece como lido quando o celular volta a se conectar. Para atualizar a lista, toque em **Atualizar**.
- O total (M) conta todos os associados cadastrados, inclusive suspensos e quem entrou depois da publicação.
- Comunicado **Todo mundo** não tem essa lista, porque visitante não tem login. Num comunicado vencido ou retirado, a lista ainda abre, mas sem o botão do WhatsApp, porque o comunicado não aparece mais no app dos associados.

## 14. Lugares da feira e mudanças por data

A feira pode acontecer cada dia num lugar (por exemplo, segunda no estacionamento do estádio, quarta na praça do Riacho Fundo). O sistema guarda o lugar de costume de cada dia e deixa marcar quando uma data muda.

- **Primeiro passo:** o sistema começa com um lugar chamado "Local da feira", já ligado a todos os dias que existiam. Em **Lugares**, toque em **Editar** e troque pelo nome do lugar de verdade.
- **Cadastrar os lugares:** no menu, **Lugares**. Em **Novo lugar**, escreva o nome e, se quiser, o endereço, e toque em **Adicionar lugar**. Com o endereço, a vitrine mostra o botão **Ver no mapa**, que abre o mapa no celular de quem toca. Confira o endereço tocando em **Ver no mapa** na própria lista.

  <img src="imagens/guias/diretoria-lugares.png" alt="Tela Lugares" width="595" height="592">

- **Lugar de cada dia:** em **Dias de feira**, cada dia marcado tem o campo **Lugar**. Escolha e toque em **Salvar dias de feira**. Um dia novo começa no primeiro lugar da lista; troque se precisar.

  <img src="imagens/guias/diretoria-dias-de-feira.png" alt="Tela Dias de feira com o lugar de cada dia" width="614" height="839">

- **Feira cancelada numa data** (chuva forte, evento no local): em **Lugares**, **Nova mudança**, escolha a **Data**, marque **Feira cancelada** e toque em **Marcar mudança**. A vitrine mostra "não tem feira" nessa data, e a próxima feira passa a ser a seguinte. Na cobrança por dia, feira cancelada não é cobrada (seção 18).
- **Feira em outro lugar numa data:** mesma coisa, marcando **Feira em outro lugar** e escolhendo o **Lugar desta data**. Se o lugar ainda não existe, cadastre antes. Nas outras semanas, o dia volta ao lugar de costume sozinho.

  <img src="imagens/guias/diretoria-mudancas.png" alt="Mudanças por data" width="595" height="482">

- O **Motivo** é opcional e só a Diretoria vê. A vitrine mostra as mudanças dos próximos 60 dias.
- Só dá para marcar hoje ou datas futuras, e só em dia da semana que tem feira. Uma mudança por data: para trocar, **Apagar** a que existe e marcar de novo.
- **Desativar** tira o lugar das escolhas. Um lugar que é de costume de algum dia, ou que está numa mudança marcada, não pode ser desativado: troque o lugar antes.
- Avise os feirantes e os clientes também pelo grupo de sempre: o sistema mostra a mudança, mas não manda mensagem para ninguém.

## 15. Setores e boxes de cada lugar

Quando a feira muda de lugar, muda também o box e o setor de cada feirante. Por isso cada lugar tem os seus setores e boxes.

- **Escolher o lugar:** em **Setores e boxes**, o campo **Lugar** fica no alto. A tela mostra só os setores e boxes do lugar escolhido. Quem tinha setores e boxes antes dos lugares encontra todos no primeiro lugar (o antigo "Local da feira").

  <img src="imagens/guias/diretoria-setores-e-boxes.png" alt="Setores e boxes com o lugar escolhido" width="614" height="839">

- **Criar no lugar certo:** escolha o lugar primeiro e depois crie o setor e os boxes. O setor fica no lugar em que foi criado, e o box fica no lugar do seu setor.
- **Mesmo número em outro lugar:** o box 12 de Samambaia e o box 12 do Estádio são boxes diferentes. No mesmo lugar, o número não se repete, e o nome do setor também não.
- **Trocar o box de setor:** em **Alterar**, só aparecem os setores do mesmo lugar. Um box não muda de lugar: para outro lugar, crie um box novo lá.
- **Feirante em vários lugares:** na ficha do associado, **Vincular box** mostra os boxes livres separados por lugar. Vincule um box em cada lugar onde ele vai. A vitrine mostra "Box 12 · Setor B · Samambaia"; o cartaz sai com uma folha por lugar, cada uma com o dia e o box de lá (seção 7). A carteirinha mostra o lugar quando o feirante tem boxes em mais de um lugar.

  <img src="imagens/guias/diretoria-ficha-boxes.png" alt="Boxes de lugares diferentes na ficha" width="595" height="235">

- **Posição do box no mapa:** o botão **Posição** de cada box abre dois campos, **Latitude** e **Longitude** (vírgula ou ponto; as duas em branco apagam). O feirante dono do box também pode marcar pelo celular dele, em **Minha banca**. O cliente passa a ver **Ver o box no mapa** na banca e na reserva. A posição fica no box: se ele trocar de dono, continua.
- **Cobrança:** na cobrança mensal por box, cada box conta, como antes: quem tem um box em cada um de 4 lugares paga 4 boxes. Para cobrar uma taxa só, deixe o valor dos boxes extras em zero (botão **Valor** do box).

## 16. Dias na feira de cada associado

Nem todo feirante vai a todos os dias. Na ficha do associado, a seção **Dias na feira** diz em quais dias da semana a banca dele vai. Só a Diretoria marca e desmarca; o feirante vê os dias na carteirinha.

<img src="imagens/guias/diretoria-ficha-dias.png" alt="Dias na feira na ficha do associado" width="595" height="563">

- **Quem já estava no sistema:** quem tinha box quando a feira passou a ter dias da banca ficou marcado em todos os dias de feira, desde o dia 1º daquele mês. Desmarque os dias em que ele não vai.
- **Marcar um dia:** em **Dia da semana**, escolha o dia (aparece com o lugar de costume, como "Quinta · Estacionamento de Samambaia"). Em **A partir de**, deixe hoje ou escolha outra data. Toque em **Marcar dia**. Um dia já marcado não aparece de novo na escolha.
- **Tirar um dia:** toque em **Encerrar** ao lado do dia e informe **Até**, o último dia em que ele vai. A tela explica o que vai acontecer antes de confirmar. O **último dia ainda vale**: quem encerra em 15/12 ainda vai no dia 15 e deixa de ir a partir do dia 16, saindo da carteirinha, da vitrine nesse dia e da cobrança por dia. Depois da última data, o período fica guardado em **Dias encerrados**.
- **Marcou o encerramento errado:** enquanto o último dia ainda não passou (hoje ou depois), o dia aparece com o selo vermelho **Encerrado** e o botão **Desfazer encerramento**. Ao confirmar, o dia volta a valer sem data final. Não dá para desfazer se o dia já foi marcado de novo depois do fim (a tela diz a partir de quando) nem depois que o último dia passou; nesses casos, marque o dia de novo com uma data depois do fim.
- **Mudança no meio do mês:** marque o dia novo com **A partir de** na data em que ele começa. Ex.: a Maria vai às quintas e, a partir de 19/04, também às segundas: marque **Segunda** a partir de 19/04.
- **Associado novo:** ao cadastrar e vincular o box, marque também os dias dele. Sem dias marcados, a ficha avisa "Sem dias marcados".
- **Não vai numa data:** quando o feirante avisa que não vai, em **Não vai nestas datas** escolha a **Data em que não vai** e toque em **Adicionar data**. Só dá para marcar hoje ou datas futuras em que ele vai. Para desfazer, toque em **Tirar** ao lado da data. A falta continua paga: a banca só sai da vitrine daquela data, e as reservas novas vão para a data seguinte dela.

## 17. Vitrine e reservas por dia

A vitrine e as reservas seguem os dias de cada banca e o lugar de cada data.

- **Na vitrine:** o cliente escolhe a data, como "Qui 15/04 · Samambaia", e vê só as bancas que vão naquele dia, com o box daquele lugar. **Todas as bancas** continua sendo o padrão. Se a feira da data for em outro lugar, a banca aparece sem box.

  <img src="imagens/guias/cliente-vitrine-por-data.png" alt="Vitrine com uma data escolhida" width="216" height="600">

- **Na página da banca:** **Onde encontrar** mostra cada dia da banca, com o lugar, o box e o **Ver no mapa**, e a próxima feira dela.

  <img src="imagens/guias/cliente-banca.png" alt="Página da banca com Onde encontrar" width="216" height="780">

- **Reserva:** vai para a próxima data em que a banca vai, pulando as datas sem ir e as feiras canceladas. A reserva guarda o lugar, e a confirmação no WhatsApp diz onde retirar ("Local: Estacionamento de Samambaia, QS 1").

  <img src="imagens/guias/cliente-reservar.png" alt="Reservar com a data e o lugar da retirada" width="216" height="750">

- **Box na página "Sua reserva":** o link que o cliente recebe (`/reserva/CODIGO`) mostra a linha **Box**, com o número do box da banca no lugar da retirada. O sistema olha os boxes vinculados à banca **hoje**: se a Diretoria trocar o box antes da feira, o cliente vê o novo. Se a banca tiver mais de um box no lugar, aparecem todos ("Boxes: 1, 2"). Se a banca não tiver box nesse lugar, ou a feira daquela data foi para outro lugar, a linha não aparece. Reservas antigas, sem lugar, também não mostram o box.
- **Banca sem dias marcados:** aparece em todas as datas e reserva para a próxima feira, como antes.
- **Feira cancelada com reservas:** ao marcar a data como cancelada, a mensagem diz quantas reservas aquela data tinha. Nada muda nelas sozinho: o feirante vê o aviso em cada reserva para avisar o cliente, e o cliente vê "A feira deste dia foi cancelada" no link da reserva.

## 18. Cobrança por dia de feira

A mensalidade pode ser calculada de três jeitos. Escolha em **Cobrança**, **Configuração de cobrança**, em **Como a mensalidade é calculada?**, e toque em **Salvar configuração**. A troca vale para as próximas mensalidades geradas; as já geradas não mudam.

<img src="imagens/guias/diretoria-configuracao-mensalidade.png" alt="Como a mensalidade é calculada" width="336" height="463">

- **Mensal por box:** como antes. Cada box do associado conta o seu valor (ou o **Valor padrão por box**).
- **Por dia de feira:** informe o **Valor por feira (R$)**. Cada associado paga as datas do mês em que a banca dele estava marcada (seção 16). Ex.: a Maria vai às quintas; em abril de 2027 são 5 quintas: 5 × R$ 32,50 = R$ 162,50. Em mês de 4 quintas, R$ 130,00. O valor é cobrado exato, com os centavos.
- **Por dia e por lugar:** igual, mas cada lugar pode ter o seu valor. Em **Lugares**, toque em **Editar** e preencha **Valor por feira neste lugar**. Lugar sem valor usa o **Valor por feira** da configuração.
- **Mais de um lugar:** quem vai a mais de um lugar recebe uma mensalidade só no mês, com a soma de todos os lugares. A conta mostra uma linha para cada lugar.
- **O que conta:** feira cancelada não conta. "Não vai nesta data" conta (a falta é paga). Quem começou ou parou no meio do mês paga só as datas em que estava marcado. Associado com todos os boxes em zero continua isento.
- **Quem fica de fora:** associado sem nenhuma data marcada no mês não recebe mensalidade. A prévia mostra quantos ("sem feira no mês").
- **Gerar:** em **Cobranças**, **Gerar mensalidades**, depois que o mês termina (seção 20). A prévia diz o vencimento, a regra em uso e o total. Cada mensalidade tem **Como a conta foi feita**, com as datas de cada dia e as feiras canceladas. O feirante vê o mesmo na tela de mensalidades.

  <img src="imagens/guias/diretoria-gerar-mensalidades.png" alt="Gerar mensalidades com a prévia" width="288" height="393">

  <img src="imagens/guias/diretoria-como-a-conta.png" alt="Como a conta foi feita" width="595" height="185">

- **Cancelou uma data depois de gerar:** ao marcar a data como cancelada em **Lugares**, a mensagem diz quantas mensalidades daquele mês estão em aberto e quais já foram pagas. As em aberto você cancela em **Cobranças** e gera de novo: a nova conta já tira a data. As pagas você acerta com o feirante (por exemplo, com desconto no mês seguinte). Nada muda sozinho.
- **Mudar dias ou lugares depois de gerar:** vale o mesmo. A mensalidade gerada guarda a conta do dia em que foi gerada.

## 19. Quem sai da associação e celular perdido

- **Feirante saiu ou foi afastado:** na ficha do associado, em **Acesso ao app**, toque em **Desligar acesso**, escreva o motivo se quiser e confirme. Ele sai do app na hora e não consegue entrar de novo. O associado fica **suspenso**: a banca some da vitrine e a mensalidade deixa de ser gerada. O cadastro e as cobranças ficam guardados, porque o contador pode precisar deles. **Antes de desligar, gere as mensalidades do último mês que ele usou** (seção 20): quem está suspenso no dia da geração fica sem a mensalidade. Se esqueceu, lance uma **Nova taxa** para ele.
- **Voltou:** toque em **Religar acesso**. Ele entra com o mesmo PIN. O status continua suspenso: quando a banca puder voltar à vitrine, toque em **Reativar associado**.
- **Pediu para apagar os dados (LGPD):** o sistema ainda não faz isso sozinho. Anote o pedido, desligue o acesso e combine com quem cuida do servidor.
- **Celular perdido ou roubado:** toque em **Redefinir PIN**. Na próxima vez que o celular perdido falar com o servidor, o app sai sozinho e apaga a banca, as reservas, a cobrança e os comunicados guardados. Sem internet, o app pede para entrar de novo depois de 7 dias.

## 20. Usa primeiro, paga depois: quando gerar e quando vence

A associação cobra depois do uso: o feirante usa a feira em dezembro e paga em janeiro. Por isso a mensalidade de um mês **vence no mês seguinte**, no **Dia do vencimento, no mês seguinte** da **Configuração de cobrança**.

- **Exemplo com o dia 10 e tolerância de 15 dias:** a **Mensalidade 12/2026** vence em **10/01/2027**. Em dezembro ninguém fica inadimplente por ela. Em 11/01, quem não pagou fica inadimplente e recebe o aviso no celular. Em 26/01, quem ainda não pagou tem a banca fora da vitrine (o último dia visível é 25/01). A baixa traz a banca de volta na hora.
- **Quando gerar:** depois que o mês termina, nos primeiros dias do mês seguinte e antes do vencimento. Com o dia 10, gere dezembro entre 1º e 9 de janeiro. Ao abrir **Gerar mensalidades**, o mês que acabou de terminar já vem escolhido. A prévia mostra **Mensalidade 12/2026, vence em 10/01/2027**.
- **Gerar o mês atual:** dá para gerar, mas a prévia avisa, por exemplo, **"Dezembro ainda não terminou. Feira cancelada ou dia mudado depois de gerar não muda a mensalidade."** Nesse caso, se cancelar uma data depois, cancele as em aberto e gere de novo (seção 18). O mês que vem não aparece na lista.

  <img src="imagens/guias/diretoria-gerar-mensalidades.png" alt="Gerar mensalidades do mês atual, com o vencimento no mês seguinte e o aviso de mês não terminado" width="288" height="393">

- **Gerou depois do vencimento:** se você gerar dezembro em 15/01, as mensalidades já nascem vencidas e quem não pagou fica inadimplente na hora. A prévia avisa antes.
- **Gere antes de mudar dias e lugares:** a conta usa os dias de feira, o lugar de costume e os boxes do dia em que você gera. Mudou um dia ou um lugar em janeiro antes de gerar dezembro? A conta de dezembro sai com a mudança. Confira na prévia e em **Como a conta foi feita**.
- **Suspensos:** quem está suspenso no dia da geração fica de fora. A prévia mostra quantos e lembra: **"Se algum usou a feira no mês, lance uma taxa."**
- **Primeiro mês no sistema:** se a associação começar a usar o sistema em fevereiro, a primeira mensalidade de fevereiro vence em março. Para receber pelo sistema já em fevereiro, gere também **janeiro** (a lista aceita até 12 meses atrás).
- **Mensalidades geradas antes desta mudança** continuam com o vencimento antigo. Para o vencimento novo, cancele e gere de novo.
- **O que o feirante vê:** em **Mensalidades**, "Mensalidade 12/2026" com **Vence em 10/01/2027**. O guia do feirante explica que não está atrasada. Vale avisar no comunicado de início.
