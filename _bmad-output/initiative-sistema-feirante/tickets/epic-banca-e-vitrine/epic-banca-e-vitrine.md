---
type: epic
title: "O feirante publica a banca e os produtos, o cliente descobre na vitrine e o feirante marca indisponível mesmo com o 4G caindo"
parent: initiative-sistema-feirante
covers: [E05, E06, E08]
okrs: []
invariants: [INV-1, INV-3, INV-4, INV-5, INV-6, INV-7, INV-8, INV-9, INV-10]
sources:
  - docs/prd.md
  - docs/po-execution-plan.md
  - docs/architecture.md
companions:
  - docs/s3-banca-e-vitrine.md
  - docs/ux-tokens.md
after: [epic-estrutura-da-feira]
refined: true
risk: medium
---

# O feirante publica a banca e os produtos, o cliente descobre na vitrine e o feirante marca indisponível mesmo com o 4G caindo

## Description

Fatia **S3** do plano do PO. Entrega US-23 a US-29 e o núcleo de US-37 e US-38. A migration 2 cria categoria, banca e produto. O detalhe de contratos, telas e premissas está em `docs/s3-banca-e-vitrine.md`.

## Outcome

O cliente acha na vitrine, sem login, quem vende o quê e em qual box. O feirante mantém a banca e os produtos no celular e marca "indisponível" na hora, com ou sem rede.

## OKRs

Nenhum `OKR-N` definido nos documentos de origem.

## Invariants

Herdados da iniciativa: `INV-1`, `INV-3` a `INV-10`. `INV-2` não é tocado (sem credencial nova). `INV-10` (fila offline) passa a valer com a primeira ação que usa a fila.

## Requirements

IDs novos (o PRD não numera requisitos por linha).

- **E06-REQ-01 — Banca nasce com o feirante:** QUANDO o feirante abre "Minha banca" pela primeira vez, o backend deve criar a banca com o nome do associado e o WhatsApp vazio, e o app deve mostrar a dica de trocar o nome. [US-26, Q-2]
- **E06-REQ-02 — Editar a banca:** QUANDO o feirante salva nome, descrição e WhatsApp comercial válidos, o backend deve guardar e a vitrine deve mostrar. [US-26]
- **E06-REQ-03 — Produtos:** QUANDO o feirante cadastra, edita ou remove produto com nome, categoria ativa, descrição curta e preço informativo, o backend deve guardar, recusar nome repetido na mesma banca (409) e responder 404 a produto de outra banca. [US-27]
- **E06-REQ-04 — Alternar em um toque:** QUANDO o feirante toca no botão de disponibilidade, o app deve trocar o valor na hora e enviar pela fila; repetir o mesmo valor não muda nada. [US-28]
- **E06-REQ-05 — Fila offline:** IF não há rede, THEN a troca deve ficar "Pendente de envio", ser enviada em ordem quando a rede volta, mostrar "Enviado" e, após as tentativas, "Falhou" com "Tentar de novo" e "Descartar". [US-38, INV-10]
- **E06-REQ-06 — Sair limpa o aparelho:** QUANDO o feirante sai, o app deve avisar se há ação pendente e apagar banca, produtos e fila do aparelho. [US-38, RNF-SEG]
- **E06-REQ-07 — Suspenso edita:** QUANDO o associado está suspenso, o feirante deve continuar editando a banca e os produtos, com o aviso de que a banca não aparece na vitrine. [P-3]
- **E06-REQ-08 — Categorias:** QUANDO a Diretoria cria, renomeia ou remove categoria, o backend deve recusar nome repetido (409) e categoria em uso (422 com a orientação de mover os produtos). [US-29]
- **E05-REQ-01 — Vitrine:** QUANDO o cliente abre a vitrine, o app deve mostrar os dias da feira e as bancas visíveis com box e setor, paginadas. [US-23]
- **E05-REQ-02 — Busca e filtro:** QUANDO o cliente busca de 2 a 60 letras ou filtra por categoria, o backend deve achar produtos e bancas ignorando acentos e maiúsculas. [US-24, RN-VIT-06]
- **E05-REQ-03 — Página da banca:** QUANDO o cliente abre uma banca visível, o app deve mostrar descrição, boxes, produtos com selo de disponibilidade e o botão do WhatsApp se houver número. [US-25]
- **E05-REQ-04 — Banca oculta:** IF o associado não está ativo ou a banca não tem produto, THEN ela deve sumir da lista e da busca, e o link direto deve responder "Banca não encontrada". [US-02, RN-STA-05]
- **E05-REQ-05 — Cache de leitura:** QUANDO o cliente volta sem rede a uma vitrine ou banca já visitada, o app deve mostrar a cópia guardada com "Atualizado em dd/mm hh:mm". [US-37]
- **E05-REQ-06 — Limite e cache HTTP:** o backend deve responder com `Cache-Control: public, max-age=60` e ETag, e devolver 429 depois de 120 leituras públicas por minuto por IP; a checagem de saúde não conta. [RNF-SEG, Arquitetura 5.2]
- **E05-REQ-07 — Desempenho:** a vitrine com 20 bancas deve ter LCP de até 3 s em Slow 4G, e o JS inicial deve ficar em até 300 KB comprimido. [RNF-DES]

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S3** | Banca, produtos, categorias, vitrine pública, fila offline da disponibilidade | E05-REQ-01 a 07, E06-REQ-01 a 08 | INV-1, INV-3 a INV-10 | n/a |

## Done when

- Os seis critérios de pronto da S3 em `docs/po-execution-plan.md` têm teste automatizado (tabela da seção 9 de `docs/s3-banca-e-vitrine.md`).
- A CI está verde com testes de integração, arquitetura, acessibilidade, orçamento de bundle e E2E. O LCP é medido em etapa informativa.

## Boundaries

- Non-goal: reserva e mensagem inicial do WhatsApp (S4).
- Non-goal: tolerância de inadimplência na vitrine (S7).
- Non-goal: tela de pendências, cache offline da carteirinha e demais ações na fila (S9).
- Non-goal: fotos de produto (Fase 2).

## References

- prd — docs/prd.md, US-23 a US-29, US-37, US-38, RN-VIT, RN-STA
- plan — docs/po-execution-plan.md, seção 3.3 (S3)
- architecture — docs/architecture.md, seções 3.2, 3.5, 4.4, 4.6, 5, 6.7 e 6.8
- companion — docs/s3-banca-e-vitrine.md

## Notes

- Decision: 2026-12-11 — S3 vira uma história única, como a S1 e a S2.
- Decision: 2026-12-11 — P-3 respondida pelo usuário: o feirante suspenso continua editando a banca e os produtos, com aviso de que a banca está oculta.
