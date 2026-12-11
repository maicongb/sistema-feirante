---
id: 1
type: story
title: "Feirante publica a banca e os produtos, cliente descobre na vitrine, disponibilidade vai pela fila offline"
parent: epic-banca-e-vitrine
covers: [E05-REQ-01, E05-REQ-02, E05-REQ-03, E05-REQ-04, E05-REQ-05, E05-REQ-06, E05-REQ-07, E06-REQ-01, E06-REQ-02, E06-REQ-03, E06-REQ-04, E06-REQ-05, E06-REQ-06, E06-REQ-07, E06-REQ-08]
okrs: []
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9, INV-10]
context: [docs/s3-banca-e-vitrine.md, docs/po-execution-plan.md, docs/prd.md, docs/architecture.md, docs/ux-tokens.md, AGENTS.md]
after: []
refined: true
hitl: false
risk: medium
---

# Feirante publica a banca e os produtos, cliente descobre na vitrine, disponibilidade vai pela fila offline

## Description

O feirante mantém a banca e os produtos, e marca disponibilidade em um toque, com fila quando falta rede. A Diretoria mantém as categorias. O cliente, sem login, vê a vitrine, busca, filtra e abre a página da banca, também sem rede quando já visitou. Contratos, telas e premissas: `docs/s3-banca-e-vitrine.md`.

## Requirements

Os mesmos do épico (`E05-REQ-01` a `07`, `E06-REQ-01` a `08`), com os códigos HTTP de `docs/s3-banca-e-vitrine.md`.

## Verification

- Backend: `BancaIT`, `ProdutoIT`, `DisponibilidadeIT`, `CategoriaAdminIT`, `BuscaPublicaIT`, `VitrineCacheIT`, `VisibilidadeVitrineIT`, `LimitePublicoIT`, `MigracaoIT` e as regras de arquitetura.
- Frontend: `offline.spec.ts` (fila e armazenamento), `banca-e-produtos.spec.ts`, `vitrine.spec.ts`, `categorias.spec.ts`, `feirante.spec.ts` e `acessibilidade.spec.ts`.
- E2E: `banca-e-produtos`, `vitrine`, `disponibilidade-offline`, `vitrine-offline`, `sair-limpa` e `categorias`. LCP em `e2e/desempenho/`.

## Notes

- Status: implementada no PR da S3, aguardando revisão.
