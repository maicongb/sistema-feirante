# Correções da revisão de segurança (SEG-01 a SEG-15)

Revisão de 13/12/2026 sobre a main em b7782cd: 1 achado alto (SEG-01) e 6 médios (SEG-02 a SEG-07). Este documento
diz o que mudou em cada um, as escolhas feitas (todas as conservadoras, sem perguntar) e o que fica para depois.
Nenhum segredo real aparece aqui nem no repositório.

## 1. O que mudou

| Achado | O que o sistema faz agora | Onde |
|---|---|---|
| SEG-01 (alto) | Em produção, o backend não sobe com segredo de exemplo, de teste ou curto; o pepper precisa de 32 bytes ou mais e ser diferente do segredo do JWT. O `implantar.sh` faz a mesma checagem antes do `docker compose up`. A conta inicial da Diretoria nasce com troca de senha obrigatória (revisão de Q-4). Cobre também SEG-10 e boa parte de SEG-14. | `SegredosDeProducao`, `FeiraProperties`, `DiretoriaInicializador`, `deploy/scripts/lib.sh`, `deploy/testes/segredos.sh` |
| SEG-02 | Mudar chave Pix, nome do recebedor, cidade ou WhatsApp pede a senha de quem está mudando. A auditoria grava o valor antigo e o novo desses campos. Por 7 dias, todas as contas da Diretoria veem um aviso no alto das telas com o que mudou, quando e por quem. | `ConfiguracaoService`, `auth.api.ConfirmacaoDeSenha`, `GET /api/v1/admin/configuracao/mudancas-recentes`, layout da Diretoria |
| SEG-03 | Ao sair, ao a sessão acabar (401, token vencido) e ao abrir o app sem sessão de feirante, o app apaga da memória e do IndexedDB banca, produtos, reservas, cobrança, comunicados e carteirinha. Só ficam a fila de envio e o dono dela. Sem falar com o servidor por mais de 7 dias, a sessão do feirante acaba e ele entra de novo. | `SessaoService`, `ArmazenamentoLocal.limparDadosGuardados`, `authInterceptor` |
| SEG-04 | Na ficha do associado, **Desligar acesso** desativa o usuário (o token antigo para na hora) e deixa o associado suspenso (some da vitrine, sem mensalidade nova). **Religar acesso** devolve o login com o mesmo PIN. As duas ações vão para a auditoria. | `AssociadoService`, `GestaoDeAcessoFeirante`, `POST /api/v1/admin/associados/{id}/acesso/desligar` e `/religar` |
| SEG-05 | O bloqueio de 5 falhas em 15 minutos passa a valer para o par (telefone ou e-mail, IP), com o IPv6 contado pelo /64. Telefone que existe e que não existe recebem respostas idênticas, também no bloqueio. A conta no banco só trava depois de 20 falhas somadas, e a resposta é a de erro comum (não diz que a conta existe nem que travou). Trocar o PIN ou a senha, a Diretoria redefinir e religar o acesso apagam os bloqueios daquele login. | `TentativasDeLogin`, `AuthService`, `Usuario.MAX_FALHAS_NO_LOGIN` |
| SEG-06 | O limite por IP conta o IPv6 pelo bloco /64, limpa a tabela pelo menos a cada minuto (também a da reserva, que tem janela de 1 hora) e, com a tabela cheia, só recusa IP novo nas rotas de login; nas outras rotas o pedido passa sem contar. | `LimitePorIpFilter`, `IpDoCliente` |
| SEG-07 | O CI roda com `permissions: contents: read`, as ações estão fixadas pelo SHA do commit, o Dependabot cobre Maven, npm (frontend e e2e), Docker, Docker Compose e GitHub Actions, e um job novo procura segredos no histórico inteiro com o gitleaks (versão fixa, conferida pelo SHA-256). | `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.gitleaksignore` |

## 2. Escolhas feitas (conservadoras)

- **CR-1 (SEG-01).** Os valores de exemplo e de teste são reconhecidos por hash, sem guardar o valor no código. A recusa vale só no perfil `prod`; o e2e usa `FEIRA_ACEITAR_SEGREDOS_DE_TESTE=true` para subir com os segredos de teste.
- **CR-2 (SEG-01, revisão de Q-4).** A conta inicial é obrigada a trocar a senha no primeiro acesso. Depois da troca, `FEIRA_DIRETORIA_SENHA` pode sair do `.env` (gate, seção 1).
- **CR-3 (SEG-02).** Não exigimos a confirmação de uma segunda conta: a senha mais o aviso de 7 dias para todos já fecham o golpe sem travar a associação que tem uma pessoa só na Diretoria. O aviso não tem botão de fechar. Isto revê a C-12 da F2-S8 (a auditoria passa a guardar o valor antigo e o novo).
- **CR-4 (SEG-03).** A fila de envio e o dono dela ficam no aparelho: são ações com ids, sem nome nem telefone de cliente, e o mesmo feirante continua o envio ao entrar de novo. O limite de 7 dias sem servidor é conferido ao navegar entre telas; não foi criada uma chamada extra a `/auth/me`, porque qualquer 401 já apaga tudo.
- **CR-5 (SEG-04).** Desligar deixa o associado **suspenso** (não criamos status novo nem migration). Religar não muda o status: a Diretoria reativa quando a banca puder voltar. A anonimização de quem pede exclusão (LGPD) fica para depois (seção 4).
- **CR-6 (SEG-05).** As contagens por par ficam na memória do backend, como o limite por IP (ADR-10): reiniciar zera. A conta no banco continua como trava de ataque vindo de muitos IPs, com teto 20. A troca de PIN ou senha e a confirmação de senha da SEG-02 continuam travando a conta com 5 erros (ali a pessoa já está logada).
- **CR-7 (SEG-05).** Efeito colateral aceito: durante um ataque de muitos IPs contra um telefone, o dono vê "Telefone ou PIN inválidos" mesmo com o PIN certo, por até 15 minutos. Redefinir o PIN libera na hora; o guia da associação e o manual dizem isso.
- **CR-8 (SEG-07).** As ações foram fixadas no mesmo commit que a tag `v4` apontava em 14/12/2026, então o comportamento do CI não muda. Ligar os alertas do Dependabot e a proteção contra envio de segredos (push protection) é configuração do repositório, feita pelo dono em Settings, Security.
- **CR-9 (SEG-07).** O gitleaks achou 3 chaves no commit 026714e, em arquivos de uma página web salva (pasta `CLAUDE_files`, apagada em 018a7be). São chaves públicas do próprio Google embutidas no JavaScript dele, não segredos do projeto; ficaram listadas em `.gitleaksignore`.

## 3. Testes

- Backend: `SegredosDeProducaoTest`, `FeiraPropertiesTest`, `PrimeiroAcessoDiretoriaIT`, `ConfirmacaoDoPixIT`, `DesligarAcessoIT`, `BloqueioPorOrigemIT`, `TentativasDeLoginTest`, `IpDoClienteTest` e novos casos em `LimitePorIpFilterTest`; testes antigos de login, limite e configuração ajustados.
- Frontend: casos novos em `core.spec.ts` (limpeza ao sair, limite de 7 dias, renovação pela resposta do servidor) e em `estrutura.spec.ts` (desligar e religar).
- Operação: `deploy/testes/segredos.sh` (implantar.sh recusa `.env` copiado do exemplo).
- E2E: specs atualizados para a troca obrigatória da conta inicial e a senha na configuração; rodam no CI.

## 4. Fica para depois

- **Baixos da revisão:** feitos em 14/12/2026, seção 5.
- **Inconclusivos:** INC-01 a INC-03 só se conferem no servidor real; o passo a passo está na seção 5.4 e no gate.
- **LGPD:** rotina de anonimização para quem pede exclusão, respeitando o que precisa ficar por obrigação contábil. Plano em `docs/plano-anonimizacao-lgpd.md`, ainda sem construir.
- **Prints dos guias:** as telas da Diretoria não mostram o aviso de mudança do Pix nem a seção "Acesso ao app"; podem ser tiradas de novo quando for conveniente.

## 5. Achados baixos (SEG-08 a SEG-15), 14/12/2026

Sobre a main em f906b12. Nada muda para o feirante, o cliente ou a Diretoria nas telas; as mudanças são de servidor,
log e operação. SEG-10 já tinha sido resolvido em SEG-01.

### 5.1 O que mudou

| Achado | O que o sistema faz agora | Onde |
|---|---|---|
| SEG-08 | O HSTS liga só por `FEIRA_HSTS=true`, também no perfil `prod` (o `application-prod.yml`, que ligava fixo, foi apagado). Ligado, sai `max-age=31536000` sem `includeSubDomains`. | `SegurancaConfig`, `HstsIT`, `SegurancaIT` |
| SEG-09 | `deploy/backups/` e `*.dump*` no `.gitignore`. A cópia para fora do servidor sai sempre criptografada com a chave pública GPG de `FEIRA_BACKUP_CHAVE_PUBLICA`; sem a chave, o backup local é feito, a cópia não sai e vem o alerta. | `deploy/scripts/backup.sh`, `.env.example`, `deploy/testes/backup-copia.sh` (novo, roda no job `operacao`) |
| SEG-11 | Os cabeçalhos de segurança (CSP, `Permissions-Policy` e os outros) ficam num arquivo só, incluído no servidor e em cada `location` que tem `add_header`, então `/index.html`, o manifesto, o `ngsw.json` e os arquivos estáticos recebem todos. | `frontend/cabecalhos-de-seguranca.conf`, `frontend/nginx.conf`, `verificar.sh` |
| SEG-12 | Erro inesperado e erro de integridade vão ao log só com o tipo da exceção, a cadeia de causas, o SQLState e as linhas do código do sistema, nunca com a mensagem. A resposta traz um código `referencia` de 8 caracteres que está na mesma linha do log. As rotinas de reserva e cobrança fazem o mesmo, e o log do Hibernate que repetia a mensagem do banco foi desligado. | `ResumoDeExcecao`, `TratadorDeErros`, `RotinasDeReserva`, `RotinasDeCobranca`, `application.yml`, `ResumoDeExcecaoTest` |
| SEG-13 | Todas as imagens base (PostgreSQL, Caddy, Maven, Temurin, Node, nginx) estão fixadas pelo digest, além da tag. O Dependabot de Docker atualiza o digest. | `Dockerfile`s, `docker-compose*.yml`, `.github/dependabot.yml` |
| SEG-14 | Depois que a conta inicial troca a senha, o `implantar.sh` lembra de apagar `FEIRA_DIRETORIA_SENHA` do `.env` a cada implantação. O `.env` sem essa linha, ou com ela vazia, passa a ser aceito (antes, seguir o passo do gate fazia o `implantar.sh` recusar). | `deploy/scripts/implantar.sh`, `deploy/scripts/lib.sh`, `deploy/testes/segredos.sh` |
| SEG-15 | O log de acesso do nginx grava `/reserva/***` e `/api/v1/public/reservas/***` no lugar do código e nunca grava a parte depois do `?`. O `verificar.sh` faz um pedido com um código falso e confere que ele não aparece no log. | `frontend/nginx.conf`, `verificar.sh` (item 8a) |

### 5.2 Escolhas feitas (conservadoras)

- **CR-10 (SEG-08).** Sem `includeSubDomains`: um subdomínio sem HTTPS (por exemplo um painel do provedor) ficaria inacessível por um ano em quem já abriu o site. Pode ser ligado depois, se todos os subdomínios tiverem HTTPS.
- **CR-11 (SEG-09).** O backup local continua sem criptografia (permissão 600, diretório 700), porque o `restaurar.sh` precisa dele e criptografar ali exigiria a chave privada no servidor, o que tira o sentido. Só a cópia que sai é criptografada, com chave pública. Sem a chave, preferimos não copiar a copiar aberto.
- **CR-12 (SEG-11).** Um arquivo incluído em vários lugares, em vez de repetir as linhas: no nginx, um `add_header` dentro de uma `location` apaga os do servidor, e foi assim que o `/index.html` ficou sem `Permissions-Policy`.
- **CR-13 (SEG-12).** Guardamos as linhas do código do sistema na pilha (até 10) para dar para achar onde quebrou sem a mensagem. O código `referencia` vai na resposta JSON; a tela não mostra nada novo.
- **CR-14 (SEG-13).** O digest é o do índice multiplataforma, então a mesma linha serve em servidor Intel e ARM. A imagem do PostgreSQL dos testes (Testcontainers) ficou só pela tag: é de teste e não vai ao servidor.
- **CR-15 (SEG-14).** O `implantar.sh` só lembra; não apaga a linha sozinho, porque mexer no `.env` é decisão de quem cuida do servidor.
- **CR-16 (SEG-15).** O código é trocado por `***` em vez de cortado, para o log ainda mostrar qual rota foi chamada e com qual status.

### 5.3 Testes

- Backend: `ResumoDeExcecaoTest` (novo: sem telefone nem nome no log, SQLState, ciclo de causas, limite de causas, código na resposta), `HstsIT` (novo), caso novo em `SegurancaIT` (sem `FEIRA_HSTS` não sai HSTS).
- Operação: `deploy/testes/backup-copia.sh` (novo, no job `operacao`: cópia recusada sem chave, cópia criptografada que abre igual ao dump local, nada sobra, `.gitignore`), casos novos em `deploy/testes/segredos.sh` (sem `FEIRA_DIRETORIA_SENHA` e com ela vazia, aceitos; segredo vazio, recusado).
- `verificar.sh` (no job `operacao` e no servidor): `Permissions-Policy` em quatro endereços e log do nginx sem o código da reserva.

### 5.4 O que só se confere no servidor real (INC-01 a INC-03)

- **INC-01, IP real por IPv6:** se o Docker do servidor não tiver IPv6, quem chega por IPv6 aparece com o endereço da rede do Docker e o limite por IP junta todo mundo. Conferir no gate (seção 1, item 8).
- **INC-02, dependências Java:** os alertas do Dependabot estão ligados; no dia de abrir o piloto, nenhum alerta alto ou crítico aberto.
- **INC-03, servidor, firewall e DNS:** só 80 e 443 abertas além do SSH, `.env` com permissão 600, segredos gerados no servidor, DNS só para ele.

## 6. Auditoria de 25/12/2026: AUD-01 e AUD-02

Sobre a main em 8c23ddc. O relatório completo (AUD-01 a AUD-15) está no documento da auditoria; aqui ficam só as
correções feitas. As duas falhas tinham a mesma causa: filtros que decidiam pela rota comparando o caminho cru da
requisição (`getRequestURI()`), enquanto o Spring escolhe o controller pelo caminho decodificado. Uma letra em código
percentual (`/api/v1/%61dmin/...`, `/api/v1/%61uth/...`) chegava ao mesmo controller sem passar pelo filtro.

| Achado | O que o sistema faz agora | Onde |
|---|---|---|
| AUD-01 (alto) | Os limites por IP (login, leituras públicas, fotos, criação e consulta de reserva) conferem o caminho decodificado. Antes, um caminho com letra codificada não era contado: 40 logins simultâneos de um IP levavam a vitrine de 12 ms para 4,3 s num servidor de 1 CPU. | `shared.web.CaminhoDaRequisicao`, `LimitePorIpFilter` |
| AUD-02 (alto) | Com a troca de senha pendente, `/api/v1/admin` fica fechado em qualquer grafia do caminho. Antes, `/api/v1/%61dmin/...` abria a área da Diretoria sem a troca. | `TrocaPendenteFiltro` |

- **CR-17.** Todo filtro que decide por rota usa `CaminhoDaRequisicao.de(req)`, nunca o `getRequestURI()`. Decodificar
  ali é seguro porque o firewall do Spring Security recusa antes barra, ponto, barra invertida, ponto e vírgula e `%`
  em código percentual.
- **Testes:** `CaminhoDaRequisicaoTest` (novo), caso novo em `LimitePorIpFilterTest` (as cinco regras com caminho
  codificado), `LimiteDeLoginIT` e `TrocaPendenteDiretoriaIT` (caminho codificado pelo Spring inteiro). Os casos novos
  falham no código antigo e passam no novo. Na stack local com Caddy e nginx: 429 no mesmo ponto com e sem letra
  codificada, 403 de troca pendente em `/%61dmin` e `/adm%69n`, e a vitrine em cerca de 20 ms durante a mesma rajada.
