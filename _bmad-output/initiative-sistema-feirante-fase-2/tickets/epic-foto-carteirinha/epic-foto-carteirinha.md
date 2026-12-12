---
type: epic
title: "A Diretoria coloca a foto do associado e a carteirinha passa a mostrá-la, também sem internet"
parent: initiative-sistema-feirante-fase-2
covers: [E10, E01]
okrs: []
invariants: [INV-4, INV-5, INV-10, INV-11]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s5-foto-na-carteirinha.md
companions:
  - docs/f2-s5-foto-na-carteirinha.md
  - docs/f2-s3-fotos-de-produto-e-banca.md
after: [epic-comprovante]
refined: true
risk: medium
---

# A Diretoria coloca a foto do associado e a carteirinha passa a mostrá-la, também sem internet

## Description

Fatia **F2-S5** do plano da Fase 2. Entrega a US-07, reativada, sobre a plataforma de arquivos da F2-S3. O detalhe de construção está em `docs/f2-s5-foto-na-carteirinha.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-10) e ficam para a revisão dele.

## Outcome

Na ficha do associado, a Diretoria tira ou escolhe a foto, troca ou remove; a carteirinha do feirante mostra a foto ao lado do nome, também sem rede; a foto nunca tem endereço público e sai do aparelho quando o feirante sai do app.

## Requirements

- **E10-REQ-18 — Pôr a foto:** QUANDO a Diretoria escolhe a foto na ficha do associado e toca em "Salvar foto", o app deve reduzir a imagem no aparelho e enviá-la; o servidor deve guardá-la como `FOTO_ASSOCIADO`, com miniatura e sem metadados, e apagar a anterior. [US-07, DF-8, C-1]
- **E10-REQ-19 — Só a Diretoria:** Pôr, trocar e remover a foto deve ser só da Diretoria; o feirante não tem essa opção e as rotas respondem 403 a ele. [RN-ARQ-05, C-3]
- **E10-REQ-20 — Nunca pública:** A foto do associado não deve aparecer na vitrine, no cartaz nem em `/public/imagens`; a ficha e a carteirinha a recebem com `Cache-Control: no-store`. [RN-ARQ-04, INV-11, C-6]
- **E01-REQ-24 — Na carteirinha:** QUANDO a carteirinha tem foto, ela deve aparecer ao lado do nome, na miniatura, cabendo em 360 × 640 sem rolagem; sem foto, a carteirinha fica como antes. [US-07, C-2, C-9]
- **E01-REQ-25 — Sem rede:** Sem conexão, a carteirinha guardada deve mostrar a foto guardada no aparelho, se for do mesmo feirante e a mesma foto; ao sair do app, a foto é apagada do aparelho. [US-07, ADR-6, C-8, C-10]
- **E10-REQ-21 — Auditoria e alerta:** A auditoria deve registrar quem pôs, trocou ou tirou a foto, sem a imagem; `verificar-lgpd.sql` deve alertar foto de associado sem associado. [C-4, RN-ARQ-05]

## Done when

Os 11 critérios da seção 9 de `docs/f2-s5-foto-na-carteirinha.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S4 verdes.
