---
type: epic
title: "A Diretoria troca a própria senha e cadastra outra pessoa da Diretoria, que entra com a conta dela"
parent: initiative-sistema-feirante-fase-2
covers: [E09]
okrs: []
invariants: [INV-1, INV-3, INV-4, INV-9, INV-10]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s1-contas-da-diretoria.md
companions:
  - docs/f2-s1-contas-da-diretoria.md
  - docs/ux-tokens.md
after: []
refined: true
risk: medium
---

# A Diretoria troca a própria senha e cadastra outra pessoa da Diretoria, que entra com a conta dela

## Description

Fatia **F2-S1** do plano da Fase 2. Entrega US-40 e US-41 e ajusta a US-05 (o login informa a troca pendente). O detalhe de construção está em `docs/f2-s1-contas-da-diretoria.md` (v1.1, aprovado em 2026-12-12 com as decisões Q-1 a Q-7 pela recomendação).

## Outcome

Cada pessoa da Diretoria tem a própria conta, troca a própria senha e pode criar, desativar, reativar e redefinir a senha de outra conta, sem a associação ficar sem nenhuma conta ativa.

## Requirements

- **E09-REQ-01 — Trocar a própria senha:** QUANDO a pessoa da Diretoria informa a senha atual e uma nova de 10 a 128 caracteres, diferente da atual, o backend deve trocar a senha e invalidar as sessões antigas. [US-40, RN-ASS-10, AR-1]
- **E09-REQ-02 — Senha atual errada:** IF a senha atual está errada, THEN o backend deve responder 401 e contar a falha para o bloqueio de 5 tentativas. [US-40, RNF-SEG-04]
- **E09-REQ-03 — Troca pendente:** QUANDO a conta foi criada ou teve a senha redefinida por outra pessoa, o login deve informar `deveTrocarSenha` e o servidor deve recusar `/admin/**` com 403 `TROCA_DE_SENHA_PENDENTE` até a troca. [US-40, Q-1]
- **E09-REQ-04 — Criar conta:** QUANDO a Diretoria envia nome, e-mail válido e senha inicial digitada ou nenhuma, o backend deve criar a conta com troca obrigatória e devolver a senha gerada uma única vez. [US-41, Q-5]
- **E09-REQ-05 — E-mail repetido:** IF o e-mail já pertence a outra conta, ativa ou não, THEN o backend deve recusar com 409 `EMAIL_JA_CADASTRADO`. [US-41, RN-ASS-10]
- **E09-REQ-06 — Desativar e reativar:** QUANDO a Diretoria desativa uma conta, a pessoa deve perder a sessão na próxima requisição e não entrar mais; reativar devolve o acesso com a mesma senha. [US-41]
- **E09-REQ-07 — Última conta ativa e a própria conta:** IF a desativação deixaria zero contas ativas, ou é da própria conta, THEN o backend deve recusar com 409, também sob concorrência. [US-41, Q-3]
- **E09-REQ-08 — Redefinir senha de outra conta:** QUANDO a Diretoria redefine a senha de outra conta, o backend deve invalidar a senha e as sessões antigas, zerar o bloqueio, exigir troca e devolver a senha gerada uma única vez. [US-41, Q-2]
- **E09-REQ-09 — Auditoria:** Toda criação, desativação, reativação, troca e redefinição deve gravar autor, data e conta afetada, sem senha, e-mail ou nome. [US-41, RN-ASS-10]
- **E09-REQ-10 — Conta inicial:** O backend deve criar a conta inicial pelo ambiente só quando não houver nenhuma conta da Diretoria, com nome "Diretoria" e sem troca obrigatória. [AR-2, Q-4, P-2]

## Done when

Os 25 critérios da seção 9 de `docs/f2-s1-contas-da-diretoria.md` passam, com as suítes da Fase 1 verdes e o JS inicial sem crescer.
