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
refined: false   # vira true quando o usuário aprovar Requirements e Verification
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
