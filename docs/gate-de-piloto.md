# Gate de Piloto: roteiro de execução

| Campo | Valor |
|---|---|
| Versão | 1.8 (2026-12-19: linha do resumo do mês pelo mês em que o dinheiro entrou, seção 3, `docs/plano-cobranca-pos-paga.md` seção 11). Versão 1.7 (2026-12-19: linha de Minhas reservas na seção 3, `docs/plano-historico-do-cliente.md`). Versão 1.6 (2026-12-19: cobrança "usa primeiro, paga depois": dia do vencimento no mês seguinte no passo 2 da carga, passo 4 novo para gerar o mês anterior ao início e linha das mensalidades com as datas da inadimplência, `docs/plano-cobranca-pos-paga.md`). Versão 1.5 (2026-12-17: linha do cartaz na seção 3 com a banca em 2 lugares, uma folha por lugar). Versão 1.4 (2026-12-16: passos 1.1, 1.2 e 2.3 apontam para `scripts/preparar-servidor.sh`, seção 0 de `docs/operacao.md`). Versão 1.3 (2026-12-14: seção 5 sem a frase de que o preço é só informativo, desatualizada desde a etapa 2 do Pix da banca). Versão 1.2 (2026-12-14: linha do teste do contador de vendas na seção 3, DC-1 de `docs/plano-contador-de-vendas.md`). Versão 1.1 (2026-12-12): seção 0 conferida de novo e seção 5 ajustada à Fase 2 completa |
| Base | `docs/operacao.md`, `docs/manual-diretoria.md`, `docs/s9-pendencias-e-operacao.md` (1.4, 6.5, 8, 9, 13), `docs/roadmap-fases.md` |
| Natureza | Checklist de operação. Nenhum código novo. Marque cada item com data e responsável. |

## 0. Antes de começar: pendências de integração (conferidas de novo em 2026-12-12)

As pendências da versão 1.0 estão resolvidas na `main`:

| # | Achado da versão 1.0 | Situação em 2026-12-12 |
|---|---|---|
| 0.1 | A S9 não estava na `main` | Resolvido: S1 a S9 e as 10 fatias da Fase 2 (F2-S1 a F2-S10) estão na `main` |
| 0.2 | O `docs/roadmap-fases.md` dizia "S9 construída, sem commit" | Resolvido: o roadmap já diz que S1 a S9 e a Fase 2 estão na `main` |
| 0.3 | Scripts de `deploy/` sem bit de execução | Resolvido: os scripts estão no Git com modo 755. O `chmod +x` do passo 1.3 fica só como garantia |
| 0.4 | Scripts com CRLF na cópia de trabalho Windows | Continua valendo: nunca copie scripts da máquina Windows para o servidor; sempre `git clone`/`git pull` |
| 0.5 | O job `operacao` nunca tinha rodado no GitHub | Resolvido: o job roda em toda integração na `main` (alarme falso do `verificar.sh` corrigido em `1ab2199`) |
| 0.6 | `ci.yml` com os jobs `backend`, `frontend`, `imagens`, `e2e` e `operacao` | Sem ajuste pendente |

## 1. Servidor, domínio e TLS

1. Servidor Linux com Docker e Compose v2.24+, `curl`, relógio sincronizado (NTP). Num VPS novo, `scripts/preparar-servidor.sh preparar` e `fechar-ssh` fazem isso, mais firewall, SSH só com chave e atualizações automáticas (`docs/operacao.md`, seção 0). Dimensionar com a medição de capacidade (`node e2e/desempenho/capacidade.mjs`: p95 de 68 a 244 ms com 100 simultâneas, num computador de desenvolvimento).
2. Domínio com registro A para o IP do servidor (AAAA só depois de ligar o IPv6 na rede do Docker, ver INC-01). Portas **80 e 443 abertas** (a 80 é necessária ao certificado automático). Nenhuma outra porta pública (o PostgreSQL não publica porta).
3. `git clone` do repositório e, por garantia, `chmod +x deploy/scripts/*.sh`.
4. `cd deploy && cp .env.example .env && chmod 600 .env`. Preencher, **sem copiar valores para chat, e-mail ou repositório**:
   - `FEIRA_DB_SENHA`, `FEIRA_JWT_SEGREDO` (≥ 32 caracteres), `FEIRA_PEPPER_PIN` (diferente do JWT), gerados aleatoriamente no servidor (`head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n'`).
   - `FEIRA_DIRETORIA_EMAIL` e `FEIRA_DIRETORIA_SENHA` (conta inicial). No primeiro acesso, o sistema obriga a trocar a senha da conta inicial em **Minha conta** (F2-S1, SEG-01) e crie uma segunda conta ativa da Diretoria, uma por pessoa (`docs/manual-diretoria.md`, seção 6). Depois da troca, a senha do `.env` não vale mais para entrar; ela só servia para criar a primeira conta. **Apague então a linha `FEIRA_DIRETORIA_SENHA` do `.env` e rode `./scripts/implantar.sh`** (SEG-14); enquanto ela estiver lá, o `implantar.sh` lembra.
   - `FEIRA_DOMINIO`, `FEIRA_PORTA_HTTP=80`, `FEIRA_PORTA_HTTPS=443`, `FEIRA_HSTS=false` por enquanto, `FEIRA_BACKUP_DIR`, `FEIRA_BACKUP_RETENCAO_DIAS=14`.
5. `./scripts/implantar.sh`. Deve terminar com "Tudo certo." do `verificar.sh` (HTTPS, redirecionamento, CSP, saúde 204, API 401, cache, banco sem porta, relógio, log sem telefone, IP real).
6. Com o HTTPS funcionando no domínio: `FEIRA_HSTS=true` e `./scripts/implantar.sh` de novo. O `verificar.sh` passa a exigir HSTS.
7. **Guardar uma cópia do `.env` fora do servidor e separada dos backups.** Perder `FEIRA_PEPPER_PIN` invalida todos os PINs.
8. **Conferências que a revisão de segurança deixou para o servidor real** (INC-01 a INC-03, `docs/correcoes-revisao-seguranca.md`, seção 5.4):
   - **INC-01, IP real por IPv6:** de um celular numa rede com IPv6, abra o site; em `docker compose logs --tail 20 web`, o primeiro campo da linha desse acesso deve ser o endereço IPv6 do celular, não um endereço da rede do Docker (como `172.28.0.1`). Se vier o do Docker, é preciso ligar o IPv6 na rede do Docker do servidor e conferir de novo. Sem isso, o limite por IP trata todo mundo que chega por IPv6 como uma pessoa só.
   - **INC-02, falhas conhecidas nas dependências:** em GitHub, Security, Dependabot alerts, nenhum alerta alto ou crítico aberto no dia de abrir o piloto.
   - **INC-03, servidor:** além do SSH (de preferência só com chave), só as portas 80 e 443 abertas para fora (`ss -tlnp` no servidor e um teste de fora), `.env` com permissão 600, segredos gerados no próprio servidor e o DNS apontando só para ele.

## 2. Operador de alertas, backup e restauração

1. **Definir a pessoa responsável pelos alertas** (decisão sua; ainda não existe) e o canal. Configurar `FEIRA_ALERTA_COMANDO` no `.env` (recebe o texto do alerta em `$1`). Testar: `FEIRA_ALERTA_COMANDO='...' sh -c 'echo teste'` no canal escolhido. Sem isso, falha de backup só aparece no log e no código de saída do `cron`.
2. **Cópia de backup fora do servidor:** criar a chave GPG **fora do servidor** e levar só a parte pública (`docs/operacao.md`, seção 3), definir `FEIRA_BACKUP_CHAVE_PUBLICA` e `FEIRA_BACKUP_COPIA_COMANDO` (recebe o `.dump.gpg` em `$1`). Sem a chave, a cópia não sai e vem o alerta. Testar uma vez abrindo uma cópia com `gpg --decrypt` no computador que tem a chave privada. Sem cópia externa, um disco perdido leva os backups junto.
3. Agendar no `cron` do servidor com `sudo sh deploy/scripts/preparar-servidor.sh agendar operador` (horário do servidor, que o `preparar` acerta para `America/Sao_Paulo`, o mesmo relógio da rotina de anonimização):
   - **03:30**: anonimização LGPD (já é automática, dentro do backend; nada a agendar).
   - **04:30**: `./scripts/backup.sh` (`pg_dump -Fc`, SHA-256, permissão 600, retenção de 14 dias).
   - **04:45**: `./scripts/verificar-lgpd.sh` (zero violações = rotinas em dia; senão alerta).
4. Monitor externo de `GET https://<domínio>/api/v1/public/saude` a cada 5 minutos (serviço de sua escolha), avisando o mesmo operador.
5. **Ensaio de restauração antes de abrir o piloto** (obrigatório, Arquitetura 4.6): num servidor ou máquina de teste, `./scripts/restaurar.sh --confirmo <backup>`. Conferir: tráfego só abre ao final, `verificar-lgpd.sql` em 0, login da Diretoria funciona. Anotar data e duração.
6. Disparar um backup manual e uma falha proposital (por exemplo, `FEIRA_BACKUP_DIR` sem permissão) para ver o alerta chegar.

## 3. Carga inicial e validação no celular real

**Carga (Diretoria, um a um; não existe importação):**
1. Cadastrar setores e boxes (Diretoria, Setores), definir dias e horários da feira, categorias.
2. Em Cobrança, Configuração: valor padrão do box, dia de vencimento (**do mês seguinte**: com 10, a mensalidade de dezembro vence em 10 de janeiro), tolerância, **chave Pix e WhatsApp reais** da associação (insumos externos) e, para o Pix com valor (F2-S8), o **nome do recebedor como aparece no banco** e a **cidade**.
3. Cadastrar os associados (nome, telefone, PIN inicial mostrado **uma vez**), vincular boxes, entregar o PIN pessoalmente. Começar por **5 a 10** associados do piloto, não os 100 a 200 de uma vez.
4. **Gerar o mês anterior ao início** (PP-13 de `docs/plano-cobranca-pos-paga.md`): se o piloto começa em fevereiro, a mensalidade de fevereiro só vence em março. Para ter o que receber pelo sistema em fevereiro, gerar também **janeiro** (a geração aceita até 12 meses atrás). Combinar com a Diretoria se janeiro já foi cobrado fora do sistema.

**Roteiro em Android com Chrome (e iPhone com Safari, se houver):**
| Passo | Esperado |
|---|---|
| Instalação PWA | Android: faixa "Instalar" e depois ícone na tela inicial. iPhone: "Adicionar à Tela de Início" (manual, 1) |
| Primeiro acesso | Login, troca obrigatória do PIN, Carteirinha |
| Carteirinha sem sinal | Modo avião: aparece com "Atualizado em" |
| Offline e reconexão | 3 trocas de disponibilidade em modo avião: "3 aguardando"; ao voltar a rede, **Enviado em até cerca de 1 minuto** (primeira conferência de conexão em 5 s) e faixa some |
| Rede intermitente | Ligar/desligar a rede a cada 20 s por alguns minutos: nenhuma ação em "Falhou" sem motivo |
| Pendências | Tela mostra a ação, o estado e o texto "o envio só acontece com o app aberto" |
| Versão nova | Depois de uma atualização do servidor, o app aberto mostra "Há uma versão nova do app. Atualizar" |
| Vitrine e reserva | Outro celular, sem login: achar a banca, reservar (código mostrado); o feirante confirma/recusa; banca de associado inadimplente além da tolerância some |
| Mensalidades e Pix | Diretoria gera mensalidades; o feirante vê, copia o Pix, "Informar pagamento" abre o WhatsApp; Diretoria dá a baixa |
| Usa primeiro, paga depois | A prévia mostra "Mensalidade MM/AAAA, vence em" uma data do mês seguinte; gerar o mês atual mostra o aviso de mês não terminado e o mês que vem não aparece. No piloto, **ninguém fica inadimplente antes do vencimento** no mês seguinte; no dia seguinte ao vencimento quem não pagou fica inadimplente, e a banca só some depois da tolerância. O feirante entende "Vence em" no mês seguinte sem achar que está atrasado |
| Comunicados | Diretoria publica um interno e um público; feirante vê a faixa e marca como lido; visitante vê o público |
| Fotos (F2-S3) | No celular real, em 4G: tirar a foto de um produto pela câmera e outra da galeria; conferir que não chega deitada, que a vitrine mostra a miniatura e a página da banca a foto grande. Com o Chrome em Slow 4G, a vitrine com fotos abre com LCP ≤ 3 s. Ligar o modo avião no meio do envio: aparece "Foto não enviada." e a foto anterior continua |
| Comprovante (F2-S4) | No celular real: informar o pagamento de uma cobrança e anexar o print do comprovante de dois bancos diferentes; conferir o aviso de privacidade e o selo "Comprovante enviado". No computador da Diretoria, o print fica legível no diálogo "Dar baixa" (valor, data e nome). Ligar o modo avião antes de enviar: o botão fica desabilitado e o "Informar pagamento" continua indo pela fila |
| Foto na carteirinha (F2-S5) | No celular real da Diretoria: abrir a ficha de um associado, tirar a foto pela câmera e salvar. No celular do feirante: abrir a carteirinha com internet (foto ao lado do nome, sem rolar), ligar o modo avião e abrir de novo (foto e "Atualizado em"). Conferir que a foto não aparece na vitrine nem no cartaz. Tocar em **Sair** e entrar de novo sem internet: a carteirinha não abre (a foto saiu do aparelho) |
| Documento no mural (F2-S6) | No computador da Diretoria: anexar a ata em PDF a um comunicado interno e o regulamento a um público. No celular real do feirante (Android e iPhone): tocar em **Baixar documento** e abrir o PDF no leitor do aparelho; conferir que o comunicado não ficou marcado como lido. No celular de um visitante: baixar o regulamento pela vitrine e conferir que a ata não aparece. Ligar o modo avião e tocar em **Baixar documento**: aparece o aviso de que é preciso internet. Retirar o comunicado e tentar baixar de novo: "O documento não está mais disponível." |
| Resumo do mês e planilha (F2-S7) | No computador da Diretoria: em **Cobrança > Resumo do mês**, escolher o último mês fechado e conferir os totais com o caderno ou o extrato. Baixar a planilha e abrir no Excel e no Google Planilhas: acentos certos, uma coluna por campo, valores somáveis. Conferir que o resumo de um mês mostra o dinheiro que entrou nele, com o mês de referência de cada pagamento (a mensalidade de dezembro paga em janeiro aparece em janeiro, referente a 12/AAAA). Mandar a planilha ao contador e conferir com ele que a soma das linhas "Pago" bate com o extrato do mês e que a coluna "Referente a" serve para ele. No celular da Diretoria: a tela cabe sem rolar para o lado e, no modo avião, avisa que é preciso internet |
| Pix com valor (F2-S8) | Com a chave, o nome do recebedor e a cidade reais: no celular real do feirante, numa cobrança pequena em aberto (por exemplo uma taxa de R$ 1,00), tocar em **Copiar Pix com valor** e colar em **Pix Copia e Cola** em **pelo menos dois apps de banco diferentes**. Conferir que o app abre com o valor certo e o nome da associação, pagar e ver o dinheiro na conta da associação. Conferir que a cobrança só fica paga depois da baixa da Diretoria. Se um banco recusar o código, anotar o banco e a mensagem (R-1 de `docs/f2-s8-pix-copia-e-cola.md`) |
| Acompanhar a reserva (F2-S9) | No celular de um cliente, sem login, em 4G: reservar e tocar em **Acompanhar a reserva**; ver "Aguardando resposta". No celular do feirante, confirmar. No do cliente, tocar em **Atualizar**: "Confirmada". Conferir que a página não mostra o nome nem o telefone. Ligar o modo avião e tocar em **Atualizar**: continua o último estado, com "Atualizado em". Abrir o link num navegador sem o app (por exemplo mandado pelo WhatsApp) e conferir que abre |
| Minhas reservas (histórico do cliente) | **Android com Chrome** e **iPhone com Safari**, sem login: reservar, fechar a tela sem tocar em nada e fechar o navegador. **No dia seguinte**, abrir a vitrine: aparece **Minhas reservas** no topo, e a reserva está lá com a banca, o lugar, o box do dia, os itens e o código, sem nome nem telefone. O feirante confirma: na lista, tocar em **Atualizar** mostra "Confirmada". No iPhone, repetir **com e sem o app na tela de início** e anotar se o histórico sumiu depois de 7 dias sem abrir (R-1 do plano). Tocar em **Enviar pelo WhatsApp**, mandar para si mesmo e abrir o link pela conversa. **Tirar da lista** uma reserva aberta: aparece a pergunta com o código; tirar; conferir no celular do feirante que a reserva continua lá; abrir o link de novo e ver a reserva voltar para a lista. **Limpar o histórico** e conferir que o link some da vitrine. Testar também uma reserva feita pelo navegador de dentro do Instagram e anotar se aparece no Chrome (R-2 do plano) |
| Quem leu o comunicado (F2-S10) | Diretoria publica um comunicado **Só associados**. No celular de um feirante, abrir o comunicado; no de outro, não. No celular da Diretoria, tocar em **Ver quem não leu**: "Lido por" subiu um e só o segundo feirante está na lista. Tocar em **Chamar no WhatsApp**: abre o WhatsApp da Diretoria na conversa certa, com a mensagem e o título; enviar. Abrir o comunicado no celular do feirante em modo avião, voltar a rede e tocar em **Atualizar** na Diretoria: ele sai da lista. Conferir que o feirante não vê nada disso |
| Cartaz e QR (F2-S2) | Imprimir o cartaz de uma banca **pelo domínio oficial**; ler o QR impresso com a câmera de outro celular (Android e iPhone): abre a página da banca. Ler também com a folha a 1 m de distância e com pouca luz. Com uma banca em 2 lugares: conferir que saem 2 folhas, cada uma com o dia e o box do lugar dela e o QR inteiro, e ler os 2 QR. Na Diretoria, escolher um lugar em **Cartazes das bancas** e conferir que saem só as folhas de lá |
| Contador de vendas (teste antes de construir, DC-1 de `docs/plano-contador-de-vendas.md`) | Com 5 feirantes de tipos diferentes (bolo ou torta, pastel ou salgado, brinquedo ou artesanato, frutas, cosmético ou utilidade): mostrar o protótipo do botão "-1", fazer as 6 perguntas da seção 10 do plano e, durante uma hora de feira real, anotar cada venda num caderno ao lado. Anotar as respostas e a diferença entre o caderno e o que o feirante contaria. **Nada do contador existe no app**: é só conversa e protótipo. Seguir para construir só se 3 dos 4 feirantes de produto contável disserem que usariam e a contagem ficar a no máximo 10% do caderno |
| Produtos e Minha banca em dois aparelhos | **Celular e tablet com a mesma conta**, os dois em **Produtos**. Marcar um produto "indisponível" num: no outro muda em poucos segundos, sem recarregar. Em **Minha banca**, trocar a foto ou a chave Pix num e ver no outro. Digitar um nome novo num aparelho sem salvar e mudar o nome no outro: o digitado fica e aparece "Estes dados mudaram em outro aparelho". Bloquear o 4G de um deles: volta a se atualizar em até 10 s |
| Aviso de reserva nova no celular | **Android com Chrome** e **iPhone com o app instalado na tela inicial** (iOS 16.4+). Em Minha banca, Ativar avisos e Enviar aviso de teste: a notificação chega. **Feche o app e bloqueie a tela**; faça uma reserva como cliente em outro aparelho: chega "Reserva nova" **sem nome, telefone nem item**, e o toque abre as reservas. Várias reservas em 10 s viram uma notificação só. Com o app aberto na tela de reservas: bipe e vibração (Android) e o botão "Som e vibração" silencia. **Celular compartilhado:** o feirante A sai, o B entra e ativa; uma reserva da banca de A não chega no celular. Gerar as chaves com `deploy/scripts/gerar-chaves-push.sh` e conferir que o servidor sobe com elas |
| Vitrine ao vivo (preço, produto, banca) | Em 4G, dois celulares: um de cliente com a **página da banca** aberta e outro com o formulário de **reserva** com quantidades digitadas; no do feirante, mudar o preço de um produto pedido, criar e apagar um produto e mudar o nome da banca. No do cliente, cada mudança aparece **sem recarregar**, a faixa diz o preço novo, o total se refaz e o que foi digitado fica; o leitor de tela anuncia a mudança. A Diretoria suspende o feirante: a página do cliente passa a dizer "Banca não encontrada". Com o canal bloqueado (modo avião e volta), a tela volta a se atualizar em até 30 s |
| Usabilidade (RNF-USA-06) | **≥ 80%** dos feirantes convidados concluem "marcar um produto como indisponível" sem ajuda |

Anotar tudo o que falhar com aparelho, versão do navegador e passo.

## 4. Critério de entrada em piloto

Todos os itens das seções 0 a 3 marcados, `verificar.sh` verde no servidor real, ensaio de restauração feito, operador de alertas definido e cópia externa de backup funcionando.

## 5. O que NÃO ativar nem prometer durante o piloto (Fase 3 ou depois)

A Fase 2 inteira (F2-S1 a F2-S10) está na `main` e entra no piloto: contas da Diretoria, cartaz com QR Code, fotos de produto e banca, comprovante no "Informar pagamento", foto na carteirinha, documentos no mural, resumo do mês e planilha, Pix Copia e Cola com valor, acompanhamento da reserva e painel de leitura dos comunicados. Cada uma tem a sua linha no roteiro da seção 3, menos as contas da Diretoria (F2-S1), que estão no passo 4 da seção 1.

Continua fora, segundo a seção 5 de `docs/fase-2-plano.md`:

- **Pagamento online:** Pix dinâmico, PSP, conciliação automática, cobrança automática e régua de cobrança. A baixa continua manual.
- **Avisos automáticos:** notificações push, SMS, e-mail e WhatsApp oficial (API paga), e recuperação de PIN por SMS. Quem perde o PIN pede à Diretoria; o WhatsApp é só o link que abre a conversa.
- **Envio com o app fechado** (Background Sync), modo offline completo e aplicativo nativo. No piloto, ações offline só saem com o app aberto.
- **Conta de cliente**, favoritos, avaliações, fiado e fidelidade. O cliente continua anônimo.
- **Estoque**, carrinho, PDV e reposição. A disponibilidade continua sim ou não. O preço em número com unidade e a soma da reserva já existem (etapa 2 de `docs/pix-da-banca.md`), mas o sistema não baixa estoque nem registra vendas.
- **Entrega:** a reserva é sempre retirada na banca.
- **Presença e ocorrências**, mapa da feira (F2-S11 só se houver planta).
- **Comunicados avançados:** segmentação, agendamento, fixar, ciência, enquete e texto formatado. Ajustes pequenos de tela dos comunicados entram só quando o piloto mostrar a necessidade.
- **Recibo, juros, multa, desconto e parcelamento.**
- **Importação de associados** (a carga é manual), rodízio de boxes, autocadastro, compras coletivas, CPF ou login social e multiassociação.
- **Observabilidade completa** (Prometheus, Grafana, tracing), alta disponibilidade, mais de uma instância, Kubernetes e autoescala. O piloto tem um servidor, monitor externo de saúde e as verificações diárias.

Se um feirante ou a Diretoria pedir algo dessa lista, registre como pedido para a Fase 3 e diga que ainda não existe.
