---
id: 1
type: story
title: "Diretoria cadastra associado e feirante entra, troca o PIN e vê a carteirinha"
parent: epic-acesso-ponta-a-ponta
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03, E01-REQ-04, E01-REQ-05, E01-REQ-06, E01-REQ-07, E01-REQ-08, E01-REQ-09, E01-REQ-10, E01-REQ-11, E01-REQ-12, E01-REQ-13, E01-REQ-14, E01-REQ-15, E01-REQ-16, E01-REQ-17, E01-REQ-18, E01-REQ-19, E01-REQ-20, E01-REQ-21, E01-REQ-22, E01-REQ-23]
okrs: []
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9]
context: [docs/s1-acesso-ponta-a-ponta.md, docs/architecture.md, docs/ux-tokens.md, docs/prd.md, docs/po-execution-plan.md, AGENTS.md]
after: []
refined: true   # aprovado pelo usuário em 2026-12-09
hitl: false
risk: high
---

# Diretoria cadastra associado e feirante entra, troca o PIN e vê a carteirinha

## Description

A Diretoria entra, cadastra um associado e define ou gera o PIN inicial. O feirante entra no celular com telefone e PIN, troca o PIN no primeiro acesso e abre a carteirinha com nome, telefone e status.

Esta história também cria o esqueleto do repositório (`backend/`, `frontend/`, `deploy/`, CI) e a migration 1, porque o plano do PO dobra o setup na primeira fatia. Ordem de trabalho: `docs/s1-acesso-ponta-a-ponta.md`, seção 3. Contratos: seção 6. Telas: seção 8.

## Requirements

Valores concretos (códigos HTTP, prazos, campos) vêm dos contratos da seção 6 de `docs/s1-acesso-ponta-a-ponta.md`. Aqui só o comportamento observável.

- **E01-REQ-01 — Cadastrar associado:** QUANDO a Diretoria envia nome e telefone válidos, o backend deve responder 201 com o associado em status `ativo`.
- **E01-REQ-01 — Acesso criado junto:** QUANDO o backend cria o associado, ele deve criar o usuário `FEIRANTE` com troca de PIN pendente na mesma transação.
- **E01-REQ-02 — PIN gerado:** QUANDO o corpo não traz `pinInicial`, o backend deve gerar um PIN de 6 dígitos e devolvê-lo em `pinGerado` uma única vez.
- **E01-REQ-02 — PIN visto uma vez:** QUANDO a tela mostra o PIN gerado, o app deve apagá-lo da memória ao sair da tela.
- **E01-REQ-03 — Telefone duplicado:** IF o telefone já existe, THEN o backend deve responder 409 `TELEFONE_JA_CADASTRADO` e não criar usuário nem associado.
- **E01-REQ-04 — PIN fraco:** IF o PIN é sequência, repetição ou dígitos iguais, THEN o backend deve responder 422 `PIN_FRACO`.
- **E01-REQ-05 — Só a Diretoria cadastra:** IF o token não é de Diretoria, THEN o backend deve responder 403 em `/admin/associados`.
- **E01-REQ-06 — Sem banca:** QUANDO o backend cria o associado, ele não deve criar nenhuma banca.
- **E01-REQ-07 — Login do feirante:** QUANDO telefone (com ou sem máscara) e PIN conferem, o backend deve responder 200 com token de 30 dias e `deveTrocarPin`.
- **E01-REQ-08 — Erro genérico:** IF telefone ou PIN não conferem, THEN o backend deve responder 401 com a mesma mensagem nos dois casos.
- **E01-REQ-09 — Bloqueio:** IF há 5 falhas seguidas, THEN o backend deve responder 423 com `bloqueadoAte` e `Retry-After` por 15 minutos.
- **E01-REQ-09 — Bloqueio zera:** QUANDO um login tem sucesso, o backend deve zerar o contador de falhas.
- **E01-REQ-10 — Suspenso entra:** QUANDO um associado `suspenso` envia credenciais corretas, o backend deve responder 200.
- **E01-REQ-11 — Troca forçada:** QUANDO o login traz `deveTrocarPin` verdadeiro, o app deve abrir a tela de troca antes de qualquer outra tela.
- **E01-REQ-12 — Troca de PIN:** QUANDO `PUT /auth/pin` recebe PIN atual correto e novo válido, o backend deve responder 204 e incrementar `versao_token`.
- **E01-REQ-12 — Login silencioso:** QUANDO o backend responde 204 à troca, o app deve entrar de novo com o PIN novo sem exibir a tela de login.
- **E01-REQ-13 — Redefinir PIN:** QUANDO `PUT /admin/associados/{id}/pin` conclui, o backend deve invalidar sessões antigas e zerar o bloqueio.
- **E01-REQ-13 — Troca exigida:** QUANDO a Diretoria redefine o PIN, o backend deve marcar a troca de PIN como pendente.
- **E01-REQ-14 — Sem envio de PIN:** O backend não deve chamar nenhum canal de envio (SMS, e-mail, WhatsApp) com o PIN.
- **E01-REQ-15 — Login da Diretoria:** QUANDO e-mail e senha conferem, o backend deve responder 200 com token de 8 horas.
- **E01-REQ-16 — Perfis separados:** IF um token de feirante acessa `/admin/*`, THEN o backend deve responder 403.
- **E01-REQ-16 — Guard de tela:** IF um feirante abre `/diretoria/*`, THEN o app deve redirecionar para a entrada da Diretoria.
- **E01-REQ-17 — Carteirinha:** QUANDO o feirante abre `/carteirinha`, o app deve mostrar nome, telefone e badge de status com texto e ícone.
- **E01-REQ-17 — Sem rolagem:** QUANDO a tela mede 360 × 640 px, a carteirinha deve caber sem rolagem vertical.
- **E01-REQ-17 — Sem box:** QUANDO o associado não tem box, `GET /feirante/carteirinha` deve devolver `boxes` como lista vazia.
- **E01-REQ-18 — Conta inicial:** QUANDO o backend inicia sem usuário `DIRETORIA`, ele deve criar um com e-mail e senha do ambiente.
- **E01-REQ-18 — Sem duplicar:** QUANDO o backend inicia com usuário `DIRETORIA` existente, ele não deve criar outro.
- **E01-REQ-19 — Auditoria:** QUANDO a Diretoria cadastra ou redefine PIN, o backend deve gravar `ASSOCIADO_CRIADO` ou `PIN_REDEFINIDO` sem PIN no detalhe.
- **E01-REQ-20 — Limite por IP:** IF um IP excede 10 logins por minuto, THEN o backend deve responder 429 com `Retry-After`.
- **E01-REQ-21 — Instalável:** QUANDO o app é aberto em Chrome Android, o navegador deve oferecer a instalação.
- **E01-REQ-21 — Sem dados em cache:** O service worker não deve guardar respostas de `/api` no cache.
- **E01-REQ-22 — Sem conexão:** IF o aparelho está sem conexão na tela de login, THEN o app deve exibir "Sem conexão. Para entrar é preciso internet."
- **E01-REQ-23 — Peso inicial:** IF o JS inicial excede 300 KB comprimido, THEN o build do app deve falhar.

## Invariants & Boundaries

- Binding invariants: `INV-1` (negar por padrão), `INV-2` (hash com sal e pepper), `INV-3` (sem segredo em log), `INV-4` (dono pelo token), `INV-5` (sem CPF e sem upload), `INV-6` (estado com texto e ícone), `INV-7` (toque 48 px e texto 16 px), `INV-8` (contraste 7:1), `INV-9` (linguagem simples)
- Must not change: PRD, Arquitetura e tokens de UX. Contradição com eles vira `Source conflict:` nas Notes da iniciativa, não decisão do builder.
- Must not create: `configuracao_associacao`, banca, catálogo, reservas, lançamentos, comunicados, fila de escrita offline, limite numérico de boxes.
- Pacote raiz do backend: `br.org.associacaofeirantes`.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | Diretoria envia nome e telefone válidos | 201, status `ativo`, usuário `FEIRANTE` com troca pendente | Teste de integração com banco real |
| E01-REQ-02 | Corpo sem `pinInicial` | `pinGerado` com 6 dígitos na 1ª resposta. A lista de associados e uma segunda chamada não o trazem | Teste de integração; conferência na tela |
| E01-REQ-03 | Mesmo telefone, com e sem máscara | 409 `TELEFONE_JA_CADASTRADO`, contagem de usuários e associados igual à anterior | Teste negativo |
| E01-REQ-04 | PINs 123456, 654321, 111111, 121212 | 422 `PIN_FRACO` em todos | Teste unitário e de integração |
| E01-REQ-05 | Token de feirante e requisição sem token | 403 e 401 | Teste negativo |
| E01-REQ-06 | Após o cadastro | Nenhuma tabela de banca existe no esquema | Teste de migration |
| E01-REQ-07 | Telefone com máscara e PIN corretos | 200, `expiraEm` 30 dias à frente, `deveTrocarPin` verdadeiro | Teste de integração |
| E01-REQ-08 | Telefone inexistente e PIN errado de telefone existente | 401 idênticos (corpo e mensagem) | Teste negativo |
| E01-REQ-09 | 5 PINs errados e relógio de teste avançado 15 min | 5 × 401, depois 423 com `Retry-After`, depois 200 | Teste com relógio injetável |
| E01-REQ-10 | Associado `suspenso` (alterado no banco de teste) | 200 e carteirinha com badge SUSPENSO | Teste de integração e roteiro 11 |
| E01-REQ-11 | Primeiro login | Tela de troca de PIN antes da carteirinha | Teste de componente e roteiro 5 |
| E01-REQ-12 | Troca com PIN atual certo | 204, token antigo recebe 401, app entra sem tela de login | Teste de integração e roteiro 6 |
| E01-REQ-13 | Diretoria redefine PIN de feirante logado | Token do feirante recebe 401, troca é exigida no próximo login | Teste de integração e roteiro 8 |
| E01-REQ-14 | Cadastro e redefinição com gerar PIN | Nenhuma chamada de saída a e-mail, SMS ou WhatsApp | Teste de arquitetura e revisão de dependências |
| E01-REQ-15 | E-mail e senha da conta inicial | 200, `expiraEm` 8 h à frente | Teste de integração |
| E01-REQ-16 | Feirante chama `/admin/associados` e abre `/diretoria/associados` | 403 e redirecionamento | Teste negativo e de componente |
| E01-REQ-17 | Feirante com status `ativo` em 360 × 640 px | Nome, telefone, badge ATIVO com ícone, sem rolagem, `boxes` vazio | Teste de componente, medição e roteiro 10 |
| E01-REQ-18 | Duas subidas seguidas em banco limpo | Um único usuário `DIRETORIA` | Teste de integração |
| E01-REQ-19 | Cadastro e redefinição | Duas linhas de auditoria com autor e data, sem PIN | Teste de integração |
| E01-REQ-20 | 11 logins em 1 minuto do mesmo IP | 11º recebe 429 com `Retry-After` | Teste de integração |
| E01-REQ-21 | Auditoria de PWA no build de produção | Instalável e sem `/api` no cache | Lighthouse e inspeção do service worker |
| E01-REQ-22 | Aparelho em modo avião na tela de login | Mensagem de falta de conexão, sem travar | Teste de componente e manual |
| E01-REQ-23 | Build de produção | Falha se o JS inicial passar de 300 KB comprimido | Orçamento de bundle na CI |
| INV-1 a INV-9 | Suíte completa e CI | Rota fora dos prefixos negada, sem PIN ou telefone completo em log, hash conferido, contraste ≥ 7:1, alvo ≥ 48 px, texto ≥ 16 px, sem violação crítica de acessibilidade | CI e roteiro 12 e 13 |

Verify: Em ambiente limpo, com um comando, a Diretoria entra, cadastra um associado e escolhe "Gerar PIN". O PIN aparece uma vez. O feirante entra no celular com esse PIN, troca por outro, sai, entra com o novo e vê a carteirinha com o badge ATIVO, sem rolagem em 360 × 640 px. Roteiro completo: `docs/s1-acesso-ponta-a-ponta.md`, seção 10.

## References

- parent — _bmad-output/initiative-sistema-feirante/tickets/epic-acesso-ponta-a-ponta/epic-acesso-ponta-a-ponta.md, seção Requirements
- plan — docs/s1-acesso-ponta-a-ponta.md, seções 3 (ordem), 5 (migration 1), 6 (contratos), 7 (segurança), 8 (telas), 9 (testes) e 10 (roteiro)
- architecture — docs/architecture.md, seções 3.2, 4, 6.2, 6.3 e 8
- design — docs/ux-tokens.md, seções de paleta, tipografia, toque, estados e acessibilidade
- prd — docs/prd.md, US-01, 03, 04, 05, 06, RN-ASS-01 a 09, RN-STA, RNF-SEG, RNF-CON, RNF-USA, RNF-PWA

## Notes

- Assumption: o app faz login silencioso após a troca de PIN (Q-6, confirmado em 2026-12-09). Contrato 204 mantido.
- Assumption: sem `DESIGN.md` nem `EXPERIENCE.md`, as telas T-F1 a T-A3 seguem a seção 8 de `docs/s1-acesso-ponta-a-ponta.md` e `docs/ux-tokens.md`. O builder não inventa layout além deles.
- Check beyond criteria (risco alto): antes de fechar, abrir login e carteirinha em um aparelho Android modesto, sob luz forte, e registrar o resultado aqui.
- Fora desta história: o 2º critério da US-06 (carteirinha do cache offline) e a US-02. Ver Boundaries do épico.
- Corte de reserva: se a história estourar, adiar apenas E01-REQ-21 (PWA instalável) para a S9. Não cortar segurança.

### Auditoria da construção (2026-12-09, revisão step-04)

Legenda: **Aprovado** = coberto por teste automatizado ou execução local, com evidência abaixo · **Pendente** = precisa de dispositivo real, CI remota ou pessoa que não construiu · **Desvio** = difere do plano e está documentado.

Evidência local: backend `mvn -B verify` com JDK 25, 88 testes verdes (banco real em Testcontainers). Frontend `npm test`, 99 testes verdes. `npm run build` passa com JS inicial de 80,5 KB gzip (limite 300 KB). Compose (db, backend, nginx) sobe e responde.

**Os 10 passos (`docs/s1-acesso-ponta-a-ponta.md`, seção 3)**

| # | Passo | Status | Evidência e ressalva |
|---|---|---|---|
| 1 | Esqueleto, CI mínima, README | Aprovado local. **Pendente:** CI remota | Pastas, `README` com versões e `.github/workflows/ci.yml` existem. O workflow nunca rodou no GitHub (nada commitado ou enviado), então "CI verde" não foi observada |
| 2 | Migration 1 | Aprovado | `MigracaoIT`: aplica em banco limpo, valida contra as entidades e não cria tabelas de outras fatias |
| 3 | `shared` | Aprovado | Testes de telefone, política de PIN, hash, erro RFC 7807, relógio injetável e limite de login |
| 4 | `auth` | Aprovado | `LoginFeiranteIT`, `LoginDiretoriaIT`, `RedefinirPinIT` |
| 5 | Conta inicial da Diretoria | Aprovado | `LoginDiretoriaIT`: cria em banco limpo e não duplica na segunda subida |
| 6 | `associacao` | Aprovado | `CadastroAssociadoIT`, `CarteirinhaIT` |
| 7 | Segurança transversal | Aprovado. **Desvio** na CSP do nginx | `SegurancaIT`: rota fora dos prefixos negada, cabeçalhos, erro sem stack, log sem PIN, senha ou telefone |
| 8 | Frontend | Aprovado em jsdom. **Pendente:** dispositivo real | 99 testes, axe sem violações nas 7 telas, contraste ≥ 7:1 lido de `tokens.css`, alvo ≥ 48 px e fonte ≥ 16 px |
| 9 | PWA mínimo | **Pendente** (instalação) | `manifest` standalone, service worker só dos arquivos do app, `ngsw.json` sem `dataGroups` e com `/api/**` fora da navegação. Instalabilidade e registro do service worker **não** foram vistos em navegador real (o navegador embutido recusa qualquer service worker) |
| 10 | Compose, bundle, roteiro | Aprovado em parte. **Pendente:** roteiro por outra pessoa | Compose e bundle verificados. Por HTTP no Compose: Diretoria entra, cadastra com PIN gerado e o feirante entra com `deveTrocarPin` verdadeiro; 10 logins passam e o 11º recebe 429. O roteiro completo da seção 10 por quem não construiu continua pendente |

**As 14 verificações (seção 10)**

| # | Verificação | Status | Evidência e ressalva |
|---|---|---|---|
| 1 | Subir com um comando, sem duplicar a conta | Aprovado | Compose sobe; `LoginDiretoriaIT` prova que a segunda subida não duplica |
| 2 | Cadastrar e rejeitar telefone repetido | Aprovado | `CadastroAssociadoIT` (com e sem máscara) e componente mostra "Telefone já cadastrado." |
| 3 | "Gerar PIN" aparece uma vez | Aprovado. **Lacuna menor** | `CadastroAssociadoIT` (uma única vez); a tela apaga o PIN ao sair (teste). O guard que impede reabrir a tela de PIN gerado depois de recarregar (`pinGeradoGuard`) **não tem teste automatizado** |
| 4 | PIN fraco recusado | Aprovado | Teste unitário, IT (422) e componente |
| 5 | Feirante entra com e sem máscara e vai à troca | Aprovado | `LoginFeiranteIT` e componente de login |
| 6 | Trocar o PIN e entrar de novo | Aprovado | IT (token antigo recebe 401) e componente (login silencioso, sem tela de login) |
| 7 | 5 erros bloqueiam 15 min, mensagem genérica | Aprovado | IT com relógio de teste e componente mostrando o 423 |
| 8 | Redefinir derruba a sessão e exige troca | Aprovado | `RedefinirPinIT` |
| 9 | Feirante não acessa a Diretoria | Aprovado | IT (403) e teste do guard |
| 10 | Carteirinha sem rolagem em 360 × 640 | **Pendente** (medição real) | Componente confere nome, telefone e badge com ícone e texto. No navegador embutido: sem rolagem, alvos de 56 e 48 px, fonte mínima de 16 px, mas a janela ficou em 487 × 866 px (a emulação de 360 × 640 não se aplicou). Falta 360 × 640 real e o Android sob luz forte |
| 11 | Suspenso entra e vê SUSPENSO | Aprovado | `LoginFeiranteIT` e componente |
| 12 | Logs, auditoria e respostas sem dado sensível | Aprovado | `SegurancaIT` (log) e ITs de auditoria (`ASSOCIADO_CRIADO`, `PIN_REDEFINIDO` sem PIN) |
| 13 | CI verde | **Pendente** | Todos os testes passam localmente; o workflow nunca rodou em ambiente remoto |
| 14 | Instalar no celular, sem dados em cache | **Atendida na S9 (2026-12-11)** | `e2e/testes/pwa-instalavel.spec.ts`, no Chrome real: o protocolo de depuração não aponta nenhum impedimento de instalação (`Page.getInstallabilityErrors` vazio) e o manifesto está completo; depois de entrar como feirante e visitar todas as telas, o Cache Storage não tem nenhuma rota `/api/v1/auth`, `/admin` ou `/feirante`. **Leitura aprovada de E01-REQ-21 (S9, Q-6): nenhum dado pessoal autenticado no cache do service worker**; o cache de `/api/v1/public/**` da S3 (vitrine) continua, por ser público. Instalação num celular Android físico fica no roteiro do gate de piloto (`docs/manual-diretoria.md`, seção 5) |

**Pontos de atenção e desvios documentados**

1. **`FEIRA_PROXIES_CONFIAVEIS` atrás do nginx.** O filtro compara o IP exato do proxy. Com a lista vazia, todos os clientes apareciam com o IP do nginx e dividiam o limite de 10 logins por minuto (bloqueio geral por um único atacante). **Corrigido no Compose:** rede `172.28.0.0/24`, nginx fixo em `172.28.0.10` e a variável apontando para ele. Verificado: 10 logins passam, o 11º recebe 429, e um `X-Forwarded-For` forjado de fora não burla o limite (o nginx sobrescreve o cabeçalho). Em produção, informar o IP real do proxy. Falta provar o isolamento entre dois clientes de IPs diferentes.
2. **CSP sem `inlineCritical`.** O build desligou `inlineCritical` (em `angular.json`) porque o script inline de carga de CSS era bloqueado por `script-src 'self'` (achado no navegador real). A CSP do nginx mantém `script-src 'self'` e precisa de `style-src 'unsafe-inline'` por causa dos estilos de componente do Angular. A API tem a sua própria CSP (`default-src 'none'`).
3. **Teclado numérico nativo no PIN.** O PIN é um único campo com `inputmode=numeric` e botão Mostrar/Ocultar, em vez de seis posições e do teclado próprio de 64 px do plano. Desvio a aceitar ou rejeitar pelo PO.
4. **Arquivos residuais de ícones.** Conferido: `frontend/public` tem só os 9 PNGs próprios (`icon-72` a `icon-512` e `icon-maskable-512`), o `favicon.ico` e o manifesto. Nenhum ícone de marca do Angular sobrou. Os arquivos gerados pelo Angular foram **sobrescritos** (o comando de remoção em lote foi bloqueado). Defeito menor: `favicon.ico` é um PNG com extensão `.ico` (os navegadores aceitam, mas deve ser regerado como ICO real). `index.html` usa o PNG de 96 px como ícone. Ignorados pelo git e locais: `backend/target`, `frontend/dist`, `frontend/.angular`, `frontend/.vscode` e `deploy/.env` (valores de desenvolvimento, porta 8088 porque a 8080 do computador estava ocupada).
5. **Outros desvios de estrutura.** `manifest.webmanifest` fica em `frontend/public/` (o plano diz `src/`), e o service worker é registrado em `app.config.ts` sem a pasta `core/pwa/`. A tabela de associados vira cartões abaixo de 1024 px (corrigido nesta revisão; estava em 768 px).
6. **nginx e o backend recriado.** O nginx guardava o IP do backend na partida e devolvia 502 se o backend fosse recriado. **Corrigido:** `resolver 127.0.0.11 valid=10s` e `proxy_pass` por variável. Verificado reiniciando o backend sem reiniciar o nginx.
7. **Token do feirante em `localStorage`** (30 dias, escolha da arquitetura). O risco de XSS é mitigado pela CSP restritiva e por não haver HTML dinâmico. Registrar para a revisão de segurança de produção (HTTPS, HSTS, rotação de segredos e cópia separada do pepper).

**Pendências reais para encerrar a S1** (sem mudar o escopo e sem commit automático)

1. Rodar a CI no GitHub (exige commit e envio, com aprovação do usuário) e ver os três jobs verdes (verificação 13 e passo 1).
2. Teste em Android modesto sob luz forte: login e carteirinha, medição em 360 × 640 (verificação 10) e registro do resultado nestas Notes (risco alto).
3. Instalar o PWA no Chrome Android ou rodar o Lighthouse e inspecionar o cache do service worker (verificação 14 e E01-REQ-21). Se não couber, usar o corte de reserva (adiar E01-REQ-21 para a S9) com decisão do PO.
4. Roteiro 1 a 14 da seção 10, em ambiente limpo, por quem não construiu.
5. Decisão do PO sobre os desvios 3 a 5 (teclado nativo, CSP com estilo inline, estrutura de pastas).
6. Ajustes menores: teste do `pinGeradoGuard`, regerar o `favicon.ico` como ICO e provar o limite por IP entre dois clientes distintos.
7. Aprovação do usuário para o commit (nada foi commitado).

### Fechamento técnico da S1 (2026-12-09)

Concluído neste fechamento, sem mudar o escopo e sem commit:

1. **Teste do `pinGeradoGuard`** (`admin.spec.ts`): sem PIN na memória leva a `/diretoria/associados`; com PIN abre a tela; depois de `limparPin()` não abre mais. O guard passou a ser exportado de `app.routes.ts` para ser testado. Fecha a lacuna da verificação 3.
2. **`favicon.ico` verdadeiro:** `frontend/public/favicon.ico` agora é um ICO válido (cabeçalho tipo 1, três imagens de 16, 32 e 48 px), no lugar do PNG renomeado. `index.html` referencia o ICO e o PNG de 96 px.
3. **Limite de login com dois IPs** (`LimiteDeLoginPorClienteIT`, E01-REQ-20): atrás do proxy confiável, o cliente A esgota o limite (11º recebe 429 com `Retry-After`) e o cliente B, com outro `X-Forwarded-For`, continua recebendo 401, sem ser afetado. De fora do proxy, trocar o `X-Forwarded-For` a cada pedido não burla o limite (vale o IP da conexão), e outra conexão real não é afetada. Fecha o ponto de atenção 1 da auditoria.
4. **Suítes:** backend `mvn -B verify` com JDK 25.0.4: **90 testes verdes** (eram 88). Frontend `npm test`: **101 testes verdes** (eram 99). `npm run build` passa, JS inicial 80,5 KB gzip (limite 300 KB), e o `favicon.ico` novo entra no `dist`.

**Status explícito do que depende de navegador ou dispositivo real (continua pendente, nada disso foi simulado como aprovado)**

| Item | Status | O que falta |
|---|---|---|
| Verificação 10: carteirinha em 360 × 640 exatos, sem rolagem | **Pendente** | Medir em 360 × 640 reais. A medição no navegador embutido ficou em 487 × 866 px |
| Check de risco alto: Android modesto sob luz forte (login e carteirinha) | **Pendente** | Executar em aparelho físico e registrar o resultado nestas Notes |
| Verificação 14 e E01-REQ-21: instalação do PWA e ausência de `/api` no cache | **Pendente** | Chrome Android ou Lighthouse, mais inspeção do service worker. Configuração já conferida (sem `dataGroups`, `/api/**` fora da navegação). **Se o teste não couber na S1, o PO pode adiar E01-REQ-21 para a S9 (corte de reserva), sem tocar na jornada.** A decisão é do PO e ainda não foi tomada |
| Roteiro 1 a 14 da seção 10 por quem não construiu | **Pendente** | Pessoa diferente, em ambiente limpo, com `docker compose up` |
| Verificação 13: CI verde no GitHub | **Pendente** | O workflow ainda não rodou. Ele dispara no push para `main` ou em pull request. O `git push origin main` é do usuário |

A S1 só pode ser dada como encerrada depois destes itens. Os desvios 3 a 5 da auditoria anterior (teclado numérico nativo, CSP com estilo inline, estrutura de pastas) seguem aguardando decisão do PO.
