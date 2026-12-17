# Operação do sistema (implantar, atualizar, backup, restaurar, monitorar)

| Campo | Valor |
|---|---|
| Versão | 1.1 (2026-12-16: seção 0, preparar o servidor do zero com `scripts/preparar-servidor.sh`; agendamento pelo script, com log em `/var/log/feira/`; comandos de cópia e alerta sem aspas em volta). Versão 1.0 (S9) |
| Para quem | Quem cuida do servidor do piloto |
| Base | `docs/s9-pendencias-e-operacao.md` (seções 6.5, 8 e 9), `docs/architecture.md` (3.3, 4.5, 4.6) |
| Arquivos | `deploy/` (`docker-compose.yml`, `docker-compose.prod.yml`, `Caddyfile`, `.env.example`, `verificar-lgpd.sql`, `scripts/`, `testes/`) |
| Guia para leigos | Escolha de servidor e domínio, com preços, e o passo a passo em linguagem simples: documento "Como colocar o sistema-feirante no ar com segurança" (fora do repositório) |

> **O que está pronto e provado, e o que falta.** Os scripts abaixo são exercitados a cada mudança na CI (job `operacao`: implantação com proxy TLS, fumaça, backup, restauração a partir de um banco vazio, conferência LGPD) e foram executados no Docker local. **Falta o gate de piloto**: escolher o servidor, o domínio e quem recebe os alertas (variáveis do `.env`, sem mudar código) e repetir `scripts/verificar.sh` no servidor real.

Os scripts são shell POSIX para um servidor Linux com Docker Compose v2.24+ e `curl`.

## 0. Preparar o servidor do zero

Para um VPS novo com Ubuntu ou Debian, com a sua chave SSH já cadastrada no root pelo painel do provedor. Tudo como root, uma vez:

```sh
apt-get update && apt-get install -y git
git clone https://github.com/maicongb/sistema-feirante.git /opt/feira
sh /opt/feira/deploy/scripts/preparar-servidor.sh preparar operador
```

O `preparar` atualiza o sistema, liga as atualizações automáticas de segurança (com reinício às 05:30 quando uma atualização pedir; os contêineres voltam sozinhos), acerta o fuso para `America/Sao_Paulo`, cria o usuário `operador` com a mesma chave SSH do root (e pede uma senha, que só vale para o `sudo`), liga 2 GB de swap (a primeira implantação compila o backend e o frontend no servidor), instala o Docker pelo instalador oficial, liga o firewall só com SSH, 80 e 443 e cria `/var/backups/feira` (700) e `/var/log/feira`, do `operador`. O repositório em `/opt/feira` passa a ser do `operador`.

Depois:

1. **Numa outra janela**, sem fechar a do root, confira que entra: `ssh operador@<IP>`.
2. Deu certo? Feche o SSH para root e senha: `sudo sh /opt/feira/deploy/scripts/preparar-servidor.sh fechar-ssh operador`. O script recusa se o `operador` não tiver chave.
3. Como `operador`, siga a seção 1.
4. Depois da primeira implantação: `sudo sh /opt/feira/deploy/scripts/preparar-servidor.sh agendar operador` (seção 3).
5. Para o gate (INC-03): `sudo sh /opt/feira/deploy/scripts/preparar-servidor.sh conferir` mostra portas abertas, firewall, SSH, atualizações automáticas, permissão do `.env` e relógio.

Cada etapa pode ser repetida sem estragar nada. As portas que o Docker publica passam por fora do `ufw`; no sistema, só o proxy publica, e só a 80 e a 443. **DNS:** crie só o registro A do domínio, sem AAAA, enquanto a rede do Docker não tiver IPv6 (INC-01, `docs/gate-de-piloto.md`, seção 1, item 8).

## 1. Primeira implantação

1. Servidor Linux com Docker, IP público e um domínio apontando para ele (portas 80 e 443 livres).
2. Copie o repositório e crie o `.env`:
   ```sh
   cd deploy && cp .env.example .env && chmod 600 .env
   ```
3. Edite o `.env`: troque **todos** os `troque-...` por valores longos e aleatórios, gerados na hora (por exemplo, um `openssl rand -hex 32` para cada um), defina `FEIRA_DOMINIO`, `FEIRA_DIRETORIA_EMAIL` e `FEIRA_DIRETORIA_SENHA` (conta inicial da Diretoria; só cria a **primeira** conta, quando o banco não tem nenhuma, e a senha precisa ter pelo menos 10 caracteres) e mantenha `FEIRA_HSTS=false` até o HTTPS funcionar no domínio.
   - **Segredos recusados (SEG-01):** o `implantar.sh` e o próprio backend (perfil de produção) **não sobem** se algum segredo estiver vazio, começar com `troque`, for igual a um valor do `.env.example` ou do `e2e/.env.e2e` (os dois estão no repositório público), se `FEIRA_JWT_SEGREDO` ou `FEIRA_PEPPER_PIN` tiver menos de 32 caracteres, ou se os dois forem iguais. A mensagem diz só o nome da variável.
4. Rode `./scripts/implantar.sh`. Ele constrói as imagens, sobe tudo, espera a saúde e roda `verificar.sh`. O certificado do domínio é pedido sozinho (Caddy).
5. Com o HTTPS funcionando, troque `FEIRA_HSTS=true` no `.env` e rode `./scripts/implantar.sh` de novo.
6. **Guarde uma cópia do `.env` separada dos backups.** `FEIRA_PEPPER_PIN` perdido ou trocado invalida **todos os PINs e todas as senhas** (só a Diretoria redefinindo cada um resolve).

Para testar o procedimento sem domínio, `FEIRA_DOMINIO=localhost` usa um certificado interno do Caddy (o navegador avisa; `verificar.sh` aceita com `FEIRA_VERIFICAR_INSEGURO=1`). `deploy/testes/smoke.sh` faz isso sozinho, em portas altas e com segredos descartáveis.

## 2. Atualizar e reverter

- **Atualizar:** `git pull` e `./scripts/implantar.sh`. Ele faz **backup antes**, constrói primeiro (se o build falhar, o que está no ar continua no ar), sobe e verifica.
- **Reverter:** o Flyway só avança. Se a versão nova já migrou o banco, voltar a imagem **não basta**: restaure o backup feito antes da atualização (seção 4) usando a imagem anterior.
- Quem estava com o app aberto vê "Há uma versão nova do app. Atualizar" e escolhe o momento.

## 3. Backup

`./scripts/backup.sh` grava `feira-<data>.dump` (`pg_dump -Fc`) em `FEIRA_BACKUP_DIR`, com soma SHA-256, permissão 600 (diretório 700), confere com `pg_restore --list` e apaga os mais velhos que `FEIRA_BACKUP_RETENCAO_DIAS` (14). Agende **04:30**, depois da anonimização das 03:30 e da rotina que apaga comprovantes vencidos às 03:45 (F2-S4, roda sozinha dentro do backend). O `scripts/preparar-servidor.sh agendar operador` (seção 0) grava em `/etc/cron.d/feira`, no horário do servidor, e roda o log em `/var/log/feira/` uma vez por semana:

```
30 4 * * * operador cd /opt/feira/deploy && ./scripts/backup.sh >> /var/log/feira/backup.log 2>&1
45 4 * * * operador cd /opt/feira/deploy && ./scripts/verificar-lgpd.sh >> /var/log/feira/lgpd.log 2>&1
```

- **Comandos no `.env`:** escreva `FEIRA_BACKUP_COPIA_COMANDO` e `FEIRA_ALERTA_COMANDO` como estão, sem aspas em volta (por exemplo `FEIRA_BACKUP_COPIA_COMANDO=rclone copy "$1" destino:backups-feira/`). Aspas em volta da linha inteira também são aceitas: os scripts as tiram, como o Docker Compose.

- **Cópia fora do servidor:** defina `FEIRA_BACKUP_COPIA_COMANDO` com o comando que envia o arquivo para outro lugar; ele recebe o caminho do `.dump.gpg` como `$1`. Sem cópia externa, um disco perdido leva os backups junto.
- **A cópia sai sempre criptografada (SEG-09).** O `backup.sh` cifra o dump com a chave pública GPG de `FEIRA_BACKUP_CHAVE_PUBLICA` antes de chamar o comando de cópia e apaga o `.gpg` depois. Sem a chave, o backup local é feito, mas a cópia **não** sai e vem o alerta. Para criar a chave, **fora do servidor** (no computador de quem guarda os backups): `gpg --quick-generate-key "Backup da feira" default encrypt never` e `gpg --export --armor "Backup da feira" > backup-feira.pub.asc`; leve só o `.pub.asc` ao servidor (por exemplo `/opt/feira/deploy/backup-feira.pub.asc`) e aponte `FEIRA_BACKUP_CHAVE_PUBLICA` para ele. A chave privada (e a senha dela) fica com essa pessoa, nunca no servidor: perdida, as cópias externas não abrem mais.
- **Usar uma cópia externa:** `gpg --decrypt feira-<data>.dump.gpg > feira-<data>.dump` no computador que tem a chave privada, leve o `.dump` ao servidor e restaure pela seção 4. O backup local continua sem criptografia (permissão 600, diretório 700), porque é ele que o `restaurar.sh` usa; `deploy/backups/` e `*.dump*` estão no `.gitignore` para nunca irem ao repositório.
- **Alertas:** defina `FEIRA_ALERTA_COMANDO` (e-mail, mensagem) com o comando que avisa a pessoa responsável; ele recebe o texto como `$1`. Sem definição, o alerta sai no log e no código de saída (`cron` já manda e-mail de saída com erro, se o servidor tiver correio).
- Um backup guarda dados de clientes por até 14 dias além da regra de 30 dias. Isso está na política de privacidade do piloto (S9, seção 9.2). O mesmo vale para o print do comprovante (F2-S4): até 14 dias além dos 90.

## 4. Restaurar (e por que sempre por este script)

```sh
./scripts/restaurar.sh --confirmo /var/backups/feira/feira-20261211T073000Z.dump
```

**Destrói o banco atual.** Um backup antigo traz de volta nome e telefone de reservas que a rotina já tinha apagado. Por isso o script:

1. confere a soma SHA-256 e se o relógio do servidor e do banco diferem em menos de 5 minutos;
2. **fecha o tráfego** (para `proxy`, `web` e `backend`);
3. restaura (`pg_restore --clean --if-exists --no-owner`, numa transação);
4. sobe **só o backend**, que ao iniciar expira reservas vencidas, anonimiza as de mais de 30 dias e apaga comprovantes além do prazo de 90 dias (sem migration: as rotinas são idempotentes);
5. só abre o tráfego quando `deploy/verificar-lgpd.sql` devolve zero violações. Se passar de `FEIRA_RESTAURACAO_ESPERA_SEGUNDOS` (300), **o tráfego continua fechado** e o script sai com erro e alerta.

Restaurar numa máquina de teste ou desenvolvimento também passa por aqui. Abrir o `.dump` direto, com `pg_restore`, traz o dado vencido.

## 5. Monitorar

| O quê | Como | Quando alerta |
|---|---|---|
| Sistema no ar | Monitor externo em `GET https://<domínio>/api/v1/public/saude` a cada 5 min | Resposta diferente de 204 |
| Rotinas em dia | `scripts/verificar-lgpd.sh` (diário, 04:45) | Reserva com dado pessoal além de 31 dias, reserva aberta com prazo vencido há mais de 1 h, comprovante além do prazo há mais de 1 dia, comprovante sem lançamento, foto de associado sem associado (F2-S5), ou documento do mural sem comunicado (F2-S6) |
| Backup feito | Saída do `backup.sh` | Qualquer falha, ou cópia externa que não completou |
| Log sem dado pessoal | `scripts/verificar.sh` confere uma amostra | Telefone ou PIN no log do backend |

Não há painel nem pilha de métricas no MVP. Logs: `docker compose logs backend` (rotação de 10 MB × 5 arquivos).

- **Erro inesperado (SEG-12):** o log do backend guarda só o tipo da exceção, a cadeia de causas, o SQLState e as linhas do código do sistema, nunca a mensagem (que pode ter telefone ou nome). A tela recebe um código curto (`referencia`, 8 letras e números) que aparece na mesma linha do log: peça esse código a quem viu o erro e procure com `docker compose logs backend | grep <código>`.
- **Log do nginx (SEG-15):** o acesso é registrado sem o código da reserva (`/reserva/***`) e sem a parte depois do `?`. `docker compose logs web` mostra o caminho, o status e o tempo.

## 6. Conferência pós-implantação (`scripts/verificar.sh`)

HTTPS e redirecionamento de HTTP, HSTS (se ligado), CSP e cabeçalhos, saúde 204, API protegida (401 sem token), `no-cache` em `index.html`, `manifest.webmanifest` e `ngsw.json`, `immutable` nos `.js`, PostgreSQL sem porta publicada, relógio, log sem telefone nem PIN e **IP real**: um `X-Forwarded-For` forjado de fora não escapa do limite por IP (o nginx só confia no proxy, no endereço fixo `172.28.0.20`). Também confere o `Permissions-Policy` em `/`, `index.html`, `manifest.webmanifest` e `ngsw.json` (SEG-11) e que o log do nginx não guarda o código da reserva (item 8a, SEG-15). O teste do IP real consome o limite de login do minuto: rode-o por último.

## 7. Itens do gate de piloto (não são código)

Escolher servidor e domínio e rodar a primeira implantação ali; definir quem recebe os alertas e onde fica a cópia externa dos backups; carga inicial dos associados; teste de usabilidade com feirantes (RNF-USA-06); roteiro de 10 minutos no celular real com o Chrome em Slow 4G (`docs/manual-diretoria.md`, seção 5).

## 8. Fotos (F2-S3)

- As fotos ficam **no próprio PostgreSQL** (tabela `arquivo`), então o backup, a restauração e o `verificar-lgpd.sql` não mudam. O job `operacao` da CI envia uma foto antes do backup e confere, depois da restauração num banco vazio, que a mesma foto é servida igual (mesmo SHA-256).
- **Tamanho:** `scripts/verificar.sh` mostra quantas fotos há e quanto a tabela ocupa (item 8c). A conta do plano (DF-5) é ~500 MB para 200 bancas; se passar de **2 GB**, revemos o lugar das fotos.
- **Limite de envio:** o `nginx` recusa com 413 qualquer envio de foto acima de **1 MB** (o celular manda cerca de 300 KB), e o Caddy tem uma trava mais larga, de 2 MB, nessas rotas. `verificar.sh` confere o 413 (item 8b).
- **Documento do mural (F2-S6):** o `nginx` recusa com 413 envio de documento acima de **5 MB**, e o Caddy tem uma trava de 10 MB nessa rota. `verificar.sh` confere o 413 (item 8d). O documento fica na mesma tabela `arquivo` e entra no mesmo backup; retirar o comunicado apaga o documento na hora.
- **Limite por IP das imagens públicas:** 600 por minuto, contador próprio, separado do limite da vitrine. Para mudar, ponha `FEIRA_LIMITE_IMAGEM_POR_MINUTO` no `environment` do `backend` em `docker-compose.yml`, como os outros limites.
- **Limite por IP da consulta da reserva pelo código (F2-S9):** 20 por minuto (era 5 até o recurso ao vivo, `docs/reservas-ao-vivo.md`), contador próprio, contando código certo ou errado. Para mudar, ponha `FEIRA_LIMITE_CONSULTA_RESERVA_POR_MINUTO` no `environment` do `backend` em `docker-compose.yml`. Se clientes na mesma rede da operadora reclamarem de "Muitas consultas seguidas", suba com cuidado (o limite é o que impede adivinhar códigos).
- Foto apagada (trocada, removida ou de produto removido) sai do banco na hora; não há lixeira.

## 9. Contas da Diretoria (F2-S1)

- As variáveis `FEIRA_DIRETORIA_EMAIL` e `FEIRA_DIRETORIA_SENHA` só criam a primeira conta, chamada "Diretoria", quando o banco não tem nenhuma conta da Diretoria (nem desativada). Mudar as variáveis depois não muda nada no banco. As outras contas são criadas pela tela **Contas**.
- A conta inicial **é obrigada a trocar a senha no primeiro acesso** (SEG-01, revê a decisão Q-4): a senha do `.env` fica no servidor e na configuração do contêiner, então só serve para o primeiro login. Até a troca, a conta só vê "Minha conta". O gate de piloto continua pedindo uma segunda conta ativa.
- **Depois da troca, apague a linha `FEIRA_DIRETORIA_SENHA` do `.env` e rode `./scripts/implantar.sh` (SEG-14).** O `implantar.sh` aceita o `.env` sem ela e lembra disso a cada implantação enquanto ela estiver lá e a conta já tiver trocado a senha.
- **Alguém esqueceu a senha:** outra pessoa da Diretoria redefine em **Contas**, **Redefinir senha** (`docs/manual-diretoria.md`, seção 6). Não há envio por e-mail.
- **Ninguém da Diretoria consegue entrar** (só havia uma conta ativa e a senha foi esquecida): não há caminho pela tela. A senha é guardada com o segredo `FEIRA_PEPPER_PIN` e não pode ser escrita direto no banco, e a variável de ambiente não recria a conta porque já existe uma. É preciso ajuda técnica. Por isso o manual pede **pelo menos duas contas ativas**. Uma rotina de resgate pelo servidor não existe nesta fatia.
- Desativar, reativar, redefinir senha e trocar a própria senha derrubam as sessões abertas daquela conta na próxima requisição. Tudo fica na auditoria (`auditoria`, entidade `usuario`), sem senha, e-mail ou nome.

