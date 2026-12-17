# Plano: anonimizar o associado que pede exclusão (LGPD)

Estado: **plano, nada construído.** Escrito em 14/12/2026 sobre a main em f906b12, como o passo seguinte da revisão de
segurança (`docs/correcoes-revisao-seguranca.md`, seção 4, e CR-5). As quatro perguntas foram respondidas por ele em
14/12/2026 (seção 7); falta só confirmar com o contador o prazo do nome.

## 1. O que existe hoje

- **Cliente da reserva:** nome, telefone e observação já são apagados aos 30 dias por rotina (US-36), conferida pelo
  `verificar-lgpd.sql` e reaplicada pelo `restaurar.sh`.
- **Comprovante:** apagado 90 dias depois da baixa ou do cancelamento (RN-ARQ-06).
- **Associado que sai:** a Diretoria pode **Desligar acesso** (SEG-04): o login para na hora e o associado fica suspenso,
  fora da vitrine e sem mensalidade nova. Mas nome, telefone, foto, banca, Pix e fotos dos produtos continuam no banco
  para sempre. É isso que falta: quando a pessoa pede, apagar o que não precisa ficar.

## 2. Onde estão os dados pessoais de um associado e o que acontece com cada um

| Dado | Onde | Na anonimização |
|---|---|---|
| Nome | `associado.nome` | **Fica** nos pagamentos por um prazo (P-1) e depois é trocado por "Associado nº {id}" por rotina |
| Telefone | `associado.telefone` (único, obrigatório) | Apagado. A coluna passa a aceitar vazio só quando `anonimizado_em` está preenchido, como na `reserva` |
| Foto da carteirinha | `associado.foto_arquivo_id`, `arquivo` | Arquivo apagado e referência limpa |
| Login | `usuario.login` (telefone), `senha_hash`, `nome` | Login trocado por um valor sem sentido e único, senha que não serve para entrar, `ativo = false`, `versao_token` + 1 (o token antigo para na hora) |
| Banca | `banca.nome`, `descricao`, `whatsapp_comercial`, `foto_arquivo_id` | Nome vira "Banca nº {id}" (o nome da banca muitas vezes é o da pessoa), descrição e WhatsApp apagados, foto apagada |
| Pix da banca | `banca.pix_chave`, `pix_titular`, `pix_cidade` | Apagados (a chave é CPF, telefone ou e-mail da pessoa) |
| Produtos | `produto.foto_arquivo_id`, `descricao_curta` | Fotos apagadas (podem mostrar a pessoa), produtos inativos. Nome e preço ficam (não são da pessoa) |
| Leitura de comunicados | `comunicado_leitura` | Linhas apagadas (não servem para nada depois) |
| Aparelhos do aviso no celular | `inscricao_push` (V21, `docs/plano-aviso-no-celular.md`) | Linhas apagadas (o endereço do serviço de push identifica o aparelho). A rotina de anonimização, quando for feita, precisa incluir este `DELETE`; a linha também some com o associado (`ON DELETE CASCADE`) |
| Motivo de mudança de status | `associado_status_hist.motivo` | Texto apagado; a linha (data, status, quem mudou) fica como auditoria |
| Cobrança | `lancamento`, `lancamento_item` | **Fica** (seção 3). O comprovante segue a regra dos 90 dias |
| Dias, boxes e faltas | `box_vinculo`, participação e ausência | Ficam: só têm o número do associado e explicam como cada mensalidade foi calculada |
| Reservas da banca | `reserva` | Ficam: os dados do cliente já somem aos 30 dias e a reserva não tem dado do feirante |
| Auditoria | `auditoria.detalhe` | Fica: conferido que as ações do associado guardam só campos, status e origem, e o Pix da banca vai mascarado |

## 3. O que precisa ficar por obrigação contábil

A associação presta contas do que recebeu. Ficam, ligados ao número do associado: cada lançamento (tipo, competência,
valor, vencimento, estado, data e forma de pagamento, quem deu a baixa), os itens da conta e o relatório financeiro.
O nome também fica (P-1, decidido): o relatório continua mostrando quem pagou, sem telefone, foto, banca nem Pix.
No fim do prazo, contado da data da exclusão, uma rotina diária troca o nome por "Associado nº {id}". A descrição e a observação do lançamento são texto
escrito pela Diretoria e também ficam; o manual passa a pedir que não se escreva ali nada sobre a vida da pessoa.

## 4. Como a Diretoria usa

1. A pessoa pede a exclusão (por escrito, de preferência). A Diretoria desliga o acesso, se ainda não desligou.
2. Na ficha do associado, abaixo de **Religar acesso**, aparece **Apagar dados pessoais**, só para associado com acesso
   desligado.
3. A tela explica o que some e o que fica (seção 2 e 3, em palavras simples), avisa que **não tem volta** e pede a
   senha de quem está fazendo, como na mudança do Pix (SEG-02).
4. Com a senha certa, tudo da seção 2 acontece numa transação só. A ficha passa a mostrar só o nome, "Dados pessoais apagados em
   {data}" e a data em que o nome também sai; as contas antigas continuam no relatório com o nome.
5. A auditoria grava `ASSOCIADO_ANONIMIZADO` com quem fez e quando, sem nenhum dado da pessoa.

Bloqueio (P-2, decidido): não deixa apagar enquanto houver cobrança em aberto (mensalidade ou taxa, vencida ou não), para a dívida não
ficar sem dono. A tela diz quantas cobranças estão em aberto e que a Diretoria precisa receber ou cancelar antes.

## 5. Como fica por dentro

- **Migration:** `associado.anonimizado_em timestamptz null` e `associado.nome_apagar_em date null` (data da exclusão
  mais o prazo, que fica na configuração); telefone pode ficar vazio só com `anonimizado_em`
  preenchido (CHECK igual ao da `reserva`). O `UNIQUE` do telefone continua valendo para quem tem telefone.
- **Serviço:** `AnonimizacaoDeAssociado` no módulo `associacao`, chamando os outros módulos só pelos pacotes `api`
  (`arquivo.api.Arquivos` já existe). Como `feirante` já depende de `associacao`, a limpeza da banca e dos produtos
  fica numa interface em `associacao.api` que o `feirante` implementa, sem ciclo novo (o teste de arquitetura confere).
- **Rota:** `POST /api/v1/admin/associados/{id}/anonimizar` com a senha no corpo, só para a Diretoria. Repetir não faz
  nada (idempotente).
- **Backup e restauração:** os backups guardam os dados por até 14 dias depois do pedido (mesma regra já aceita para
  as reservas). O `restaurar.sh`, **antes** de apagar o banco atual, guarda a lista de números já anonimizados (só os
  números) e, depois de restaurar, reaplica a anonimização a eles. Se o banco atual estiver perdido, a lista não
  existe; nesse caso o backup é do mesmo dia ou de poucos dias e o `restaurar.sh` avisa para conferir pedidos recentes.
- **Rotina do nome:** diária, junto das outras rotinas LGPD da madrugada: troca o nome por "Associado nº {id}" quando
  `nome_apagar_em` passou e limpa a data. Repetir não faz nada. O `restaurar.sh` a roda na partida, como as outras.
- **Conferência:** `verificar-lgpd.sql` ganha a invariante "associado anonimizado com dado pessoal" (telefone, foto,
  login ativo, banca com WhatsApp, Pix ou foto).
- **Aparelho do feirante:** nada novo. O token para na hora e o app já apaga os dados guardados ao receber 401 (SEG-03).

## 6. Testes previstos

- `AnonimizacaoDeAssociadoIT`: some tudo da seção 2, ficam os lançamentos e o relatório com o nome; depois
  do prazo, a rotina troca o nome por "Associado nº {id}", senha
  errada não apaga, associado com acesso ligado não apaga, repetir não quebra.
- `RestauracaoDeBackupIT`: backup de antes do pedido, restaurado, volta anonimizado.
- `InvariantesDeRotinasIT`: a nova invariante acusa um associado anonimizado com telefone.
- Frontend: botão só aparece com acesso desligado; confirmação com senha; ficha depois do apagamento.
- E2E: Diretoria desliga, apaga e vê o relatório com o número.

Tamanho estimado: uma fatia (migration, serviço, rota, tela, `restaurar.sh`, `verificar-lgpd.sql`, guias e manual).

## 7. Perguntas e decisões

- **P-1. Nome nos registros de pagamento.** Decidido em 14/12/2026: **guardar o nome** nos pagamentos por um prazo,
  e o sistema apaga depois. O prazo ainda vai ser confirmado com o contador; até lá o plano usa **5 anos** contados da
  exclusão, como valor da configuração. Pergunta para o contador: "Quando um associado sai e pede para apagar os dados
  dele, por quanto tempo a associação precisa guardar o nome dele nos recebimentos de mensalidade?"
- **P-2. Dívida em aberto.** Decidido em 14/12/2026: **não pode apagar** os dados de quem tem cobrança em aberto. A
  Diretoria recebe ou cancela antes (seção 4).
- **P-3. Apagar sem pedido.** Decidido em 14/12/2026: **só por pedido** da pessoa nesta primeira versão.
- **P-4. Contas da Diretoria.** Decidido em 14/12/2026: **fica para depois**; hoje a conta desativada já não entra.
