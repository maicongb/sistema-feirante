# Gate de Piloto: roteiro de execução

| Campo | Valor |
|---|---|
| Versão | 1.0 (2026-12-11) |
| Base | `docs/operacao.md`, `docs/manual-diretoria.md`, `docs/s9-pendencias-e-operacao.md` (1.4, 6.5, 8, 9, 13), `docs/roadmap-fases.md` |
| Natureza | Checklist de operação. Nenhum código novo. Marque cada item com data e responsável. |

## 0. Antes de começar: pendências de integração (verificadas no repositório)

| # | Achado | Ação |
|---|---|---|
| 0.1 | A S9 está commitada na branch `claude/s9-planejamento-detalhado-c2c5d9` (`7fcbfc0`), **mas a `main` ainda está em `c9073c6` (S8)**. O servidor clona a `main`. | Abrir o PR, ver o job `operacao` verde na CI, mergear |
| 0.2 | O `docs/roadmap-fases.md` ainda diz "S9 construída, sem commit". | Ajustar para "na `main`" depois do merge |
| 0.3 | Os scripts de `deploy/` estão no Git com modo **644** (sem bit de execução). Num clone no servidor, `./scripts/implantar.sh` dá "Permission denied". A CI contorna com `chmod +x`. | No servidor: `chmod +x deploy/scripts/*.sh`. Para corrigir na origem: `git update-index --chmod=+x deploy/scripts/*.sh deploy/testes/*.sh` e commitar |
| 0.4 | Na cópia de trabalho Windows, `lib.sh`, `verificar.sh` e `backup-restore.sh` estão com CRLF; no índice estão LF e o `.gitattributes` força LF, então um clone no Linux sai correto. | Nunca copie scripts da máquina Windows para o servidor; sempre `git clone`/`git pull` |
| 0.5 | O job `operacao` **nunca rodou no GitHub**; foi provado só no Docker local. | Conferir o primeiro run no PR. Exige Docker Compose 2.24+ (`ports: !reset`), presente no `ubuntu-latest` |
| 0.6 | `ci.yml` está correto: `mvn -B verify -Duser.timezone=UTC`, jobs `backend`, `frontend`, `imagens`, `e2e` e `operacao` (backup/restauração, depois a fumaça, nesta ordem por causa do limite de login). | Sem ajuste pendente |

## 1. Servidor, domínio e TLS

1. Servidor Linux com Docker e Compose v2.24+, `curl`, relógio sincronizado (NTP). Dimensionar com a medição de capacidade (`node e2e/desempenho/capacidade.mjs`: p95 de 68 a 244 ms com 100 simultâneas, num computador de desenvolvimento).
2. Domínio com registro A/AAAA para o IP do servidor. Portas **80 e 443 abertas** (a 80 é necessária ao certificado automático). Nenhuma outra porta pública (o PostgreSQL não publica porta).
3. `git clone` do repositório (já com a S9 na `main`) e `chmod +x deploy/scripts/*.sh`.
4. `cd deploy && cp .env.example .env && chmod 600 .env`. Preencher, **sem copiar valores para chat, e-mail ou repositório**:
   - `FEIRA_DB_SENHA`, `FEIRA_JWT_SEGREDO` (≥ 32 caracteres), `FEIRA_PEPPER_PIN` (diferente do JWT), gerados aleatoriamente no servidor (`head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n'`).
   - `FEIRA_DIRETORIA_EMAIL` e `FEIRA_DIRETORIA_SENHA` (conta inicial). No primeiro acesso, troque a senha da conta inicial em **Minha conta** (F2-S1) e crie uma segunda conta ativa da Diretoria, uma por pessoa (`docs/manual-diretoria.md`, seção 6). Depois da troca, a senha do `.env` não vale mais para entrar; ela só servia para criar a primeira conta.
   - `FEIRA_DOMINIO`, `FEIRA_PORTA_HTTP=80`, `FEIRA_PORTA_HTTPS=443`, `FEIRA_HSTS=false` por enquanto, `FEIRA_BACKUP_DIR`, `FEIRA_BACKUP_RETENCAO_DIAS=14`.
5. `./scripts/implantar.sh`. Deve terminar com "Tudo certo." do `verificar.sh` (HTTPS, redirecionamento, CSP, saúde 204, API 401, cache, banco sem porta, relógio, log sem telefone, IP real).
6. Com o HTTPS funcionando no domínio: `FEIRA_HSTS=true` e `./scripts/implantar.sh` de novo. O `verificar.sh` passa a exigir HSTS.
7. **Guardar uma cópia do `.env` fora do servidor e separada dos backups.** Perder `FEIRA_PEPPER_PIN` invalida todos os PINs.

## 2. Operador de alertas, backup e restauração

1. **Definir a pessoa responsável pelos alertas** (decisão sua; ainda não existe) e o canal. Configurar `FEIRA_ALERTA_COMANDO` no `.env` (recebe o texto do alerta em `$1`). Testar: `FEIRA_ALERTA_COMANDO='...' sh -c 'echo teste'` no canal escolhido. Sem isso, falha de backup só aparece no log e no código de saída do `cron`.
2. **Cópia de backup fora do servidor:** definir `FEIRA_BACKUP_COPIA_COMANDO` (já criptografada; recebe o `.dump` em `$1`). Sem isso, um disco perdido leva os backups junto.
3. Agendar no `cron` do servidor (horário do servidor; o relógio da rotina de anonimização é `America/Sao_Paulo`):
   - **03:30**: anonimização LGPD (já é automática, dentro do backend; nada a agendar).
   - **04:30**: `./scripts/backup.sh` (`pg_dump -Fc`, SHA-256, permissão 600, retenção de 14 dias).
   - **04:45**: `./scripts/verificar-lgpd.sh` (zero violações = rotinas em dia; senão alerta).
4. Monitor externo de `GET https://<domínio>/api/v1/public/saude` a cada 5 minutos (serviço de sua escolha), avisando o mesmo operador.
5. **Ensaio de restauração antes de abrir o piloto** (obrigatório, Arquitetura 4.6): num servidor ou máquina de teste, `./scripts/restaurar.sh --confirmo <backup>`. Conferir: tráfego só abre ao final, `verificar-lgpd.sql` em 0, login da Diretoria funciona. Anotar data e duração.
6. Disparar um backup manual e uma falha proposital (por exemplo, `FEIRA_BACKUP_DIR` sem permissão) para ver o alerta chegar.

## 3. Carga inicial e validação no celular real

**Carga (Diretoria, um a um; não existe importação):**
1. Cadastrar setores e boxes (Diretoria, Setores), definir dias e horários da feira, categorias.
2. Em Cobrança, Configuração: valor padrão do box, dia de vencimento, tolerância, **chave Pix e WhatsApp reais** da associação (insumos externos) e, para o Pix com valor (F2-S8), o **nome do recebedor como aparece no banco** e a **cidade**.
3. Cadastrar os associados (nome, telefone, PIN inicial mostrado **uma vez**), vincular boxes, entregar o PIN pessoalmente. Começar por **5 a 10** associados do piloto, não os 100 a 200 de uma vez.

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
| Comunicados | Diretoria publica um interno e um público; feirante vê a faixa e marca como lido; visitante vê o público |
| Fotos (F2-S3) | No celular real, em 4G: tirar a foto de um produto pela câmera e outra da galeria; conferir que não chega deitada, que a vitrine mostra a miniatura e a página da banca a foto grande. Com o Chrome em Slow 4G, a vitrine com fotos abre com LCP ≤ 3 s. Ligar o modo avião no meio do envio: aparece "Foto não enviada." e a foto anterior continua |
| Comprovante (F2-S4) | No celular real: informar o pagamento de uma cobrança e anexar o print do comprovante de dois bancos diferentes; conferir o aviso de privacidade e o selo "Comprovante enviado". No computador da Diretoria, o print fica legível no diálogo "Dar baixa" (valor, data e nome). Ligar o modo avião antes de enviar: o botão fica desabilitado e o "Informar pagamento" continua indo pela fila |
| Foto na carteirinha (F2-S5) | No celular real da Diretoria: abrir a ficha de um associado, tirar a foto pela câmera e salvar. No celular do feirante: abrir a carteirinha com internet (foto ao lado do nome, sem rolar), ligar o modo avião e abrir de novo (foto e "Atualizado em"). Conferir que a foto não aparece na vitrine nem no cartaz. Tocar em **Sair** e entrar de novo sem internet: a carteirinha não abre (a foto saiu do aparelho) |
| Documento no mural (F2-S6) | No computador da Diretoria: anexar a ata em PDF a um comunicado interno e o regulamento a um público. No celular real do feirante (Android e iPhone): tocar em **Baixar documento** e abrir o PDF no leitor do aparelho; conferir que o comunicado não ficou marcado como lido. No celular de um visitante: baixar o regulamento pela vitrine e conferir que a ata não aparece. Ligar o modo avião e tocar em **Baixar documento**: aparece o aviso de que é preciso internet. Retirar o comunicado e tentar baixar de novo: "O documento não está mais disponível." |
| Resumo do mês e planilha (F2-S7) | No computador da Diretoria: em **Cobrança > Resumo do mês**, escolher o último mês fechado e conferir os totais com o caderno ou o extrato. Baixar a planilha e abrir no Excel e no Google Planilhas: acentos certos, uma coluna por campo, valores somáveis. Mandar ao contador e perguntar se o recorte por mês da cobrança serve ou se ele precisa pelo dia do pagamento (R-1 de `docs/f2-s7-relatorio-financeiro-simples.md`). No celular da Diretoria: a tela cabe sem rolar para o lado e, no modo avião, avisa que é preciso internet |
| Pix com valor (F2-S8) | Com a chave, o nome do recebedor e a cidade reais: no celular real do feirante, numa cobrança pequena em aberto (por exemplo uma taxa de R$ 1,00), tocar em **Copiar Pix com valor** e colar em **Pix Copia e Cola** em **pelo menos dois apps de banco diferentes**. Conferir que o app abre com o valor certo e o nome da associação, pagar e ver o dinheiro na conta da associação. Conferir que a cobrança só fica paga depois da baixa da Diretoria. Se um banco recusar o código, anotar o banco e a mensagem (R-1 de `docs/f2-s8-pix-copia-e-cola.md`) |
| Acompanhar a reserva (F2-S9) | No celular de um cliente, sem login, em 4G: reservar e tocar em **Acompanhar a reserva**; ver "Aguardando resposta". No celular do feirante, confirmar. No do cliente, tocar em **Atualizar**: "Confirmada". Conferir que a página não mostra o nome nem o telefone. Ligar o modo avião e tocar em **Atualizar**: continua o último estado, com "Atualizado em". Abrir o link num navegador sem o app (por exemplo mandado pelo WhatsApp) e conferir que abre |
| Quem leu o comunicado (F2-S10) | Diretoria publica um comunicado **Só associados**. No celular de um feirante, abrir o comunicado; no de outro, não. No celular da Diretoria, tocar em **Ver quem não leu**: "Lido por" subiu um e só o segundo feirante está na lista. Tocar em **Chamar no WhatsApp**: abre o WhatsApp da Diretoria na conversa certa, com a mensagem e o título; enviar. Abrir o comunicado no celular do feirante em modo avião, voltar a rede e tocar em **Atualizar** na Diretoria: ele sai da lista. Conferir que o feirante não vê nada disso |
| Cartaz e QR (F2-S2) | Imprimir o cartaz de uma banca **pelo domínio oficial**; ler o QR impresso com a câmera de outro celular (Android e iPhone): abre a página da banca. Ler também com a folha a 1 m de distância e com pouca luz |
| Usabilidade (RNF-USA-06) | **≥ 80%** dos feirantes convidados concluem "marcar um produto como indisponível" sem ajuda |

Anotar tudo o que falhar com aparelho, versão do navegador e passo.

## 4. Critério de entrada em piloto

Todos os itens das seções 0 a 3 marcados, `verificar.sh` verde no servidor real, ensaio de restauração feito, operador de alertas definido e cópia externa de backup funcionando.

## 5. O que NÃO ativar nem prometer durante o piloto (Fase 2+)

Segundo `docs/roadmap-fases.md` (1.3 e seções 2 a 4) e `docs/s9-pendencias-e-operacao.md` (1.4):

- **Envio com o app fechado** (Background Sync), notificações de qualquer tipo (push, SMS, e-mail, "a fila terminou"), **modo offline completo** e aplicativo nativo. No piloto, ações offline só saem com o app aberto.
- **Upload de qualquer arquivo**: comprovante de pagamento, fotos de produto, banca ou carteirinha, documentos no mural.
- **Pagamento online, Pix dinâmico e cobrança automática**, relatórios financeiros, estoque, carrinho multi-banca, conta de cliente, página de acompanhamento da reserva.
- **Recuperação de PIN por SMS** (quem perde o PIN pede à Diretoria) e **multiassociação**.
- **Importação de associados** (a carga é manual), painel de leitura de comunicados e segmentação de comunicados.
- **QR Code da banca**, mapa da feira e ocorrências e manutenção.
- **Observabilidade completa** (Prometheus, Grafana, tracing), alta disponibilidade, mais de uma instância, Kubernetes e autoescala. O piloto tem um servidor, monitor externo de saúde e as verificações diárias.
- Qualquer evolução de reserva, cobrança, comunicados ou vitrine além do que as fatias S4 a S8 entregam.

Se um feirante ou a Diretoria pedir algo dessa lista, registre como pedido para a Fase 2 e diga que ainda não existe.
