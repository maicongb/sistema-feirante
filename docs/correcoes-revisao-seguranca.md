# Correções da revisão de segurança (SEG-01 a SEG-07)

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

- **Baixos da revisão:** SEG-08 (HSTS fixo no perfil prod), SEG-09 (`deploy/backups/` no .gitignore e dump criptografado), SEG-11 (Permissions-Policy no `/index.html`), SEG-12 (log de erro com a mensagem da exceção), SEG-13 (imagens por digest), SEG-14 (tirar a senha inicial do ambiente; com CR-2 sobra só o passo do gate), SEG-15 (código da reserva no access log do nginx). SEG-10 já foi resolvido em SEG-01.
- **Inconclusivos:** INC-01 (IP real por IPv6 no servidor), INC-02 (falhas conhecidas nas dependências Java; o Dependabot passa a avisar quando os alertas forem ligados), INC-03 (conferir servidor, firewall e DNS no gate).
- **LGPD:** rotina de anonimização para quem pede exclusão, respeitando o que precisa ficar por obrigação contábil.
- **Prints dos guias:** as telas da Diretoria não mostram o aviso de mudança do Pix nem a seção "Acesso ao app"; podem ser tiradas de novo quando for conveniente.
