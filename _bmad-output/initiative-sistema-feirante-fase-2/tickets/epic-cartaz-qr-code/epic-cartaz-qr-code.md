---
type: epic
title: "O feirante imprime o cartaz da banca com QR Code, e quem lê o QR cai na página da banca"
parent: initiative-sistema-feirante-fase-2
covers: [E11]
okrs: []
invariants: [INV-6, INV-7, INV-8, INV-9]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s2-cartaz-da-banca.md
companions:
  - docs/f2-s2-cartaz-da-banca.md
  - docs/ux-tokens.md
after: []
refined: true
risk: low
---

# O feirante imprime o cartaz da banca com QR Code, e quem lê o QR cai na página da banca

## Description

Fatia **F2-S2** do plano da Fase 2. Entrega a US-42. O detalhe de construção está em `docs/f2-s2-cartaz-da-banca.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-7) e ficam para a revisão dele.

## Outcome

O feirante e a Diretoria imprimem, ou salvam em PDF, um cartaz A4 por banca com nome, box, setor, endereço curto e QR Code que abre a página pública da banca.

## Requirements

- **E11-REQ-01 — Cartaz do feirante:** QUANDO o feirante abre "Cartaz da banca", o app deve mostrar o nome da banca, os boxes com setor na ordem da feira, o QR Code do endereço `/bancas/{id}` e o endereço curto. [US-42]
- **E11-REQ-02 — QR no navegador:** O QR deve ser gerado no navegador, com nível de correção Q e margem de 4 módulos, numa rota sob demanda, sem fazer o JS inicial crescer. [DF-6, C-1]
- **E11-REQ-03 — Banca fora da vitrine:** IF a banca não aparece na vitrine, THEN a tela deve avisar antes de imprimir que o QR leva a "Banca não encontrada"; o aviso não sai na impressão e o cartaz continua imprimível. [RN-STA-05, C-3]
- **E11-REQ-04 — Cartazes da Diretoria:** QUANDO a Diretoria abre "Cartazes das bancas", o app deve mostrar um cartaz por banca existente, um por folha; com um associado escolhido, só o dele, ou a explicação de que a banca ainda não existe. [US-42, C-2]
- **E11-REQ-05 — Dados mínimos:** A resposta dos cartazes não deve trazer telefone nem nome do associado. [RNF-SEG]
- **E11-REQ-06 — Impressão:** Na impressão, menu, botões e avisos não aparecem; cada cartaz ocupa uma folha A4 em pé, preto sobre branco. [C-5]
- **E11-REQ-07 — Só online:** Sem conexão, as telas do cartaz mostram "Sem conexão. Tente novamente." e "Tentar de novo". [US-37, C-6]

## Done when

Os 15 critérios da seção 9 de `docs/f2-s2-cartaz-da-banca.md` passam, com as suítes da Fase 1 e da F2-S1 verdes e o JS inicial sem crescer além do orçamento.
