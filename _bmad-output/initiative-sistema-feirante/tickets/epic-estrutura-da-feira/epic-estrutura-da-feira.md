---
type: epic
title: "A Diretoria organiza associados, setores, boxes e dias de feira, e a carteirinha mostra o box"
parent: initiative-sistema-feirante
covers: [E01, E02]
okrs: []
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9]
sources:
  - docs/prd.md
  - docs/po-execution-plan.md
  - docs/architecture.md
companions:
  - docs/s2-estrutura-da-feira.md
  - docs/ux-tokens.md
after: [epic-acesso-ponta-a-ponta]
refined: true
risk: medium
---

# A Diretoria organiza associados, setores, boxes e dias de feira, e a carteirinha mostra o box

## Description

Fatia **S2** do plano do PO. Entrega US-02, US-08, US-09, US-10 e fecha a parte de box e setor da US-06. Não há migration nova: as tabelas vieram na migration 1. O detalhe de contratos, telas e premissas está em `docs/s2-estrutura-da-feira.md`.

## Outcome

A Diretoria mantém o cadastro da feira sozinha, e o feirante mostra na carteirinha o box e o setor onde trabalha.

## OKRs

Nenhum `OKR-N` definido nos documentos de origem.

## Invariants

Herdados da iniciativa: `INV-1`, `INV-3` a `INV-9`. `INV-2` não é tocado (sem credencial nova) e `INV-10` não se aplica (sem fila offline nesta fatia).

## Requirements

IDs novos (o PRD não numera requisitos por linha).

- **E02-REQ-01 — Editar associado:** QUANDO a Diretoria altera nome ou telefone, o backend deve salvar e, se o telefone mudou, trocar o login do feirante sem mexer no PIN. [US-02]
- **E02-REQ-02 — Telefone repetido na edição:** IF o novo telefone já é de outro associado, THEN o backend deve responder 409 `TELEFONE_JA_CADASTRADO`. [US-01, US-02]
- **E02-REQ-03 — Mudar status com histórico:** QUANDO a Diretoria muda o status, o backend deve gravar quem, quando, de qual para qual e o motivo opcional. [US-02]
- **E02-REQ-04 — Reativar:** QUANDO a Diretoria reativa um associado `suspenso`, ele deve voltar a `ativo` e a ficar visível na vitrine. [US-02]
- **E02-REQ-05 — Inadimplência é do sistema:** IF a Diretoria pede `inadimplente` ou reativa quem não está suspenso, THEN o backend deve responder 422 `STATUS_INVALIDO`. [RN-STA, S7]
- **E02-REQ-06 — Setores:** QUANDO a Diretoria cria, renomeia ou remove setor, o backend deve recusar nome repetido (409) e setor com boxes (422). [US-08]
- **E02-REQ-07 — Box numerado:** QUANDO a Diretoria cria um box com número e setor, o backend deve criá-lo sem associado e recusar número repetido com 409. [US-08]
- **E02-REQ-08 — Vincular box:** QUANDO a Diretoria vincula um box livre, ele deve aparecer na ficha e na carteirinha do associado. [US-09]
- **E02-REQ-09 — Box já vinculado:** IF o box já tem titular, THEN o backend deve responder 409 `BOX_JA_VINCULADO` com a orientação de desvincular antes. [US-09]
- **E02-REQ-10 — Dois boxes:** QUANDO o associado tem dois boxes, a ficha e a carteirinha devem mostrar os dois. [US-09, RN-BOX-06]
- **E02-REQ-11 — Desvincular:** QUANDO a Diretoria desvincula, o backend deve encerrar o vínculo com a data de hoje e guardar o histórico. [US-09]
- **E02-REQ-12 — Dias de feira:** QUANDO a Diretoria salva dia, abertura e fechamento válidos, o backend deve guardar a configuração. [US-10]
- **E02-REQ-13 — Horário inválido:** IF o fechamento é igual ou anterior à abertura, THEN o backend e o app devem recusar com mensagem clara. [US-10]
- **E02-REQ-14 — Dia desativado:** QUANDO um dia está desativado, a leitura pública da feira não deve exibi-lo. [US-10]
- **E02-REQ-15 — Carteirinha com box:** QUANDO o feirante abre a carteirinha, o app deve mostrar número e setor de cada box. [US-06]
- **E02-REQ-16 — Auditoria:** QUANDO a Diretoria edita, muda status, vincula, desvincula ou altera os dias, o backend deve registrar autor e data, sem dados sensíveis. [RNF-SEG-07]

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S2** | Ficha do associado, setores e boxes, vínculos, dias de feira, carteirinha com box | E02-REQ-01 a E02-REQ-16 | INV-1, INV-3 a INV-9 | n/a |

## Done when

- Os quatro critérios de pronto da S2 em `docs/po-execution-plan.md` têm teste automatizado (tabela da seção 2 de `docs/s2-estrutura-da-feira.md`).
- A CI está verde com testes de integração, arquitetura, acessibilidade e orçamento de bundle.

## Boundaries

- Non-goal: banca sumir da vitrine (S3) e reserva bloqueada (S4) ao suspender.
- Non-goal: valor individual do box (`PUT /admin/boxes/{id}/valor`, S6).
- Non-goal: inadimplência automática e tolerância na vitrine (S7).
- Non-goal: cache offline da carteirinha (S9).
- Touch point: `GET /public/feira` nasce aqui; owner futuro: vitrine da S3.

## References

- prd — docs/prd.md, US-02, US-06, US-08, US-09, US-10, RN-STA, RN-BOX
- plan — docs/po-execution-plan.md, seção 3.3 (S2)
- architecture — docs/architecture.md, seções 6.2 e 6.4
- companion — docs/s2-estrutura-da-feira.md

## Notes

- Decision: 2026-12-11 — S2 vira uma história única, como a S1: é uma jornada só da Diretoria mais a carteirinha.
- Decision: 2026-12-11 — premissas de mecânica registradas na seção 5 de `docs/s2-estrutura-da-feira.md`, a confirmar no review do PR.
