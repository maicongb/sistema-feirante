---
type: epic
title: "A Diretoria cadastra um associado e o feirante entra, troca o PIN e vê a carteirinha"
parent: initiative-sistema-feirante
covers: [E01]
okrs: []
invariants: [INV-1, INV-2, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/s1-acesso-ponta-a-ponta.md
companions:
  - docs/s1-acesso-ponta-a-ponta.md
  - docs/ux-tokens.md
  - docs/architecture.md
  - docs/po-execution-plan.md
after: []
refined: true
risk: high
---

# A Diretoria cadastra um associado e o feirante entra, troca o PIN e vê a carteirinha

## Description

Fatia **S1** do plano do PO: a trilha de maior risco, que fixa a pilha (Java/Spring Boot, PostgreSQL com Flyway, Angular PWA), a segurança e as telas base. Entrega as histórias US-01, US-03, US-04, US-05 e a US-06 parcial (sem box e sem cache offline). O detalhe de construção está em `docs/s1-acesso-ponta-a-ponta.md`.

## Outcome

A Diretoria cadastra associados e o feirante entra no celular, troca o PIN e mostra a carteirinha com seu status.

## OKRs

Nenhum `OKR-N` definido nos documentos de origem.

## Invariants

Herdados da iniciativa, sem acréscimo local: `INV-1` a `INV-9` (ver `initiative-sistema-feirante.md`).

## Requirements

Cada linha cita a origem entre colchetes. IDs `E01-REQ-xx` são novos (o PRD não numera requisitos por linha).

- **E01-REQ-01 — Cadastrar associado:** QUANDO a Diretoria envia nome e telefone válidos, o backend deve criar o associado `ativo` com acesso de feirante. [US-01, RN-ASS-02, RN-ASS-03]
- **E01-REQ-02 — PIN gerado:** QUANDO a Diretoria não informa o PIN inicial, o backend deve gerar um PIN de 6 dígitos e devolvê-lo uma única vez. [RN-ASS-06, Q-5]
- **E01-REQ-03 — Telefone duplicado:** IF o telefone já existe, THEN o backend deve recusar com "Telefone já cadastrado" e não criar nada. [US-01]
- **E01-REQ-04 — PIN fraco:** IF o PIN é sequência, repetição ou dígitos iguais, THEN o backend deve recusar com o código `PIN_FRACO`. [Arquitetura 6.3, S1 7.2]
- **E01-REQ-05 — Só a Diretoria cadastra:** IF um usuário sem perfil Diretoria cria associado, THEN o backend deve negar o acesso. [US-01, RN-ASS-01]
- **E01-REQ-06 — Sem banca no cadastro:** O backend não deve criar banca ao cadastrar associado. [D-2]
- **E01-REQ-07 — Login do feirante:** QUANDO o feirante envia telefone (com ou sem máscara) e PIN corretos, o backend deve emitir token de 30 dias. [US-03, PM-5]
- **E01-REQ-08 — Erro genérico:** IF telefone ou PIN estão incorretos, THEN o backend deve responder "Telefone ou PIN inválidos" sem indicar qual falhou. [US-03]
- **E01-REQ-09 — Bloqueio:** IF ocorrem 5 falhas seguidas, THEN o backend deve bloquear o login por 15 minutos e informar o tempo restante. [US-03, RN-ASS-07, RNF-SEG-04]
- **E01-REQ-10 — Suspenso entra:** QUANDO um associado `suspenso` envia credenciais corretas, o backend deve permitir o login. [US-03, RN-STA]
- **E01-REQ-11 — Troca no primeiro acesso:** QUANDO o login informa `deveTrocarPin`, o app deve exigir um novo PIN antes de abrir a carteirinha. [US-04, RN-ASS-06, Q-6]
- **E01-REQ-12 — Troca de PIN:** QUANDO o feirante troca o PIN, o backend deve invalidar os tokens antigos e o app deve entrar de novo sem pedir dados. [Q-6]
- **E01-REQ-13 — Redefinir PIN:** QUANDO a Diretoria redefine o PIN, o backend deve invalidar o PIN e as sessões antigas, zerar o bloqueio e exigir troca. [US-04]
- **E01-REQ-14 — Sem envio de PIN:** O sistema não deve enviar o PIN a ninguém por nenhum canal. [Q-5, RN-ASS-06]
- **E01-REQ-15 — Login da Diretoria:** QUANDO a Diretoria envia e-mail e senha corretos, o backend deve emitir token de 8 horas. [US-05, RN-ASS-08, AR-4]
- **E01-REQ-16 — Perfis separados:** IF um feirante abre tela ou endpoint de Diretoria, THEN o sistema deve negar o acesso. [US-05, RNF-SEG-03]
- **E01-REQ-17 — Carteirinha:** QUANDO o feirante abre a carteirinha, o app deve mostrar nome, telefone e status com texto e ícone, sem rolagem em 360 × 640 px. [US-06 parcial, RN-ASS-09, RNF-CON-03]
- **E01-REQ-18 — Conta inicial:** QUANDO o backend inicia sem usuário Diretoria, ele deve criar um a partir das variáveis de ambiente e não duplicar na subida seguinte. [AR-2]
- **E01-REQ-19 — Auditoria:** QUANDO a Diretoria cadastra associado ou redefine PIN, o backend deve registrar autor e data na auditoria, sem valores sensíveis. [RNF-SEG-07]
- **E01-REQ-20 — Limite por IP:** IF um IP excede 10 logins por minuto, THEN o backend deve responder 429 com `Retry-After`. [RNF-SEG-04]
- **E01-REQ-21 — Instalável sem dados em cache:** O app deve cumprir os critérios de instalação de PWA sem guardar dados pessoais em cache. [RNF-PWA-01]
- **E01-REQ-22 — Login sem conexão:** IF o aparelho está sem conexão no login, THEN o app deve avisar que é preciso internet. [RNF-RES-06, ux-tokens 7]
- **E01-REQ-23 — Peso inicial:** O build do app deve falhar se o JS inicial passar de 300 KB comprimido. [RNF-PWA-04]

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Cadastro, login dos dois perfis, troca e redefinição de PIN, carteirinha parcial | E01-REQ-01 a E01-REQ-23 | INV-1 a INV-9 | n/a |

## Done when

- O roteiro de 14 verificações da seção 10 de `docs/s1-acesso-ponta-a-ponta.md` passa em ambiente limpo.
- A CI está verde com testes de integração, arquitetura, contraste, alvo de toque, acessibilidade e orçamento de bundle.
- `INV-1` a `INV-9` têm teste automatizado ou conferência manual registrada no ticket.
- Alguém que não construiu a S1 segue o roteiro e chega à carteirinha com o badge correto.

## Boundaries

- Non-goal: editar associado e mudar status pela Diretoria (US-02, S2).
- Non-goal: box e setor na carteirinha (S2) e cache offline da carteirinha com "Atualizado em" (RNF-PWA-02, S3).
- Non-goal: banca, produtos, vitrine, reservas, cobranças e comunicados (S3 em diante).
- Non-goal: `configuracao_associacao` (S4, D-1) e fila de escrita offline (S3).
- Non-goal: limite numérico de boxes por associado (RN-BOX-06).
- Touch point: tabelas `setor`, `box`, `box_vinculo`, `feira_dia` — criadas vazias na migration 1, sem endpoint; owner: S2.

## References

- parent — _bmad-output/initiative-sistema-feirante/initiative-sistema-feirante.md, seção Invariants
- prd — docs/prd.md, seção 3 (E01, US-01, 03, 04, 05, 06) e RN-ASS, RN-STA
- architecture — docs/architecture.md, seções 3.2, 4, 6.2, 6.3 e 8
- plan — docs/po-execution-plan.md, seção 3.3 (S1)
- design — docs/ux-tokens.md
- companion — docs/s1-acesso-ponta-a-ponta.md

## Notes

- Decision: 2026-12-09 — S1 vira um único ticket: o plano do PO exige jornada vertical com a pilha dobrada nela. Corte de reserva, se estourar: adiar o PWA instalável (E01-REQ-21) para a S9.
- Decision: 2026-12-09 — pacote raiz `br.org.associacaofeirantes` (Q-7a). Sem limite numérico de boxes (Q-7b).
- Parked: US-06, 2º critério (carteirinha do cache offline) vai para a S3, quando existir cache autenticado.
