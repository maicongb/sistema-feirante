---
id: 1
type: story
title: "Diretoria organiza associados, setores, boxes e dias de feira, e a carteirinha mostra o box"
parent: epic-estrutura-da-feira
covers: [E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-09, E02-REQ-10, E02-REQ-11, E02-REQ-12, E02-REQ-13, E02-REQ-14, E02-REQ-15, E02-REQ-16]
okrs: []
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9]
context: [docs/s2-estrutura-da-feira.md, docs/po-execution-plan.md, docs/prd.md, docs/architecture.md, docs/ux-tokens.md, AGENTS.md]
after: []
refined: true
hitl: false
risk: medium
---

# Diretoria organiza associados, setores, boxes e dias de feira, e a carteirinha mostra o box

## Description

A Diretoria edita associados e muda status com histórico, cadastra setores e boxes, vincula boxes a associados e configura os dias de feira. A carteirinha mostra número e setor de cada box. Contratos: `docs/s2-estrutura-da-feira.md`, seção 3. Telas: seção 4. Premissas: seção 5.

## Requirements

Os mesmos do épico (`E02-REQ-01` a `E02-REQ-16`), com os códigos HTTP da seção 3 de `docs/s2-estrutura-da-feira.md`.

## Verification

- Backend: `StatusAssociadoIT`, `EdicaoAssociadoIT`, `SetoresEBoxesIT`, `VinculoBoxIT`, `DiasDeFeiraIT`, `FeiraServiceTest` e as regras de arquitetura.
- Frontend: `estrutura.spec.ts` (ficha, setores e boxes, dias de feira), `feirante.spec.ts` (carteirinha com box) e `acessibilidade.spec.ts` (axe nas telas novas).
- E2E: entra depois que os testes de ponta a ponta da S1 estiverem na `main`.

## Notes

- Status: implementada no PR da S2, aguardando revisão.
