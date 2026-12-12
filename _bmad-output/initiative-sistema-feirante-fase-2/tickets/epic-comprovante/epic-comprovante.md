---
type: epic
title: "O feirante anexa o print do comprovante e a Diretoria o vê na hora da baixa; o comprovante some depois do prazo"
parent: initiative-sistema-feirante-fase-2
covers: [E10]
okrs: []
invariants: [INV-4, INV-5, INV-10, INV-11]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s4-comprovante-no-informar-pagamento.md
companions:
  - docs/f2-s4-comprovante-no-informar-pagamento.md
  - docs/f2-s3-fotos-de-produto-e-banca.md
after: [epic-fotos-produto-e-banca]
refined: true
risk: medium
---

# O feirante anexa o print do comprovante e a Diretoria o vê na hora da baixa; o comprovante some depois do prazo

## Description

Fatia **F2-S4** do plano da Fase 2. Entrega a US-45 e a US-46 sobre a plataforma de arquivos da F2-S3. O detalhe de construção está em `docs/f2-s4-comprovante-no-informar-pagamento.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-9) e ficam para a revisão dele.

## Outcome

O feirante anexa, troca ou remove o print do comprovante numa cobrança em aberto; a Diretoria vê o print no diálogo de baixa; 90 dias depois da baixa ou do cancelamento, uma rotina diária apaga o print e a baixa continua registrada.

## Requirements

- **E10-REQ-10 — Anexar:** QUANDO o feirante escolhe o print numa cobrança em aberto e toca em "Enviar comprovante", o app deve reduzir a imagem no aparelho e enviá-la; o servidor deve guardá-la como `COMPROVANTE`, sem miniatura e sem metadados, e marcar o pagamento como informado. [US-45, DF-9, C-1]
- **E10-REQ-11 — Opcional:** O "Informar pagamento" deve continuar funcionando sem anexo e sem rede, como na S7; o comprovante não entra na fila de escrita. [DF-7, DF-9]
- **E10-REQ-12 — Só em aberto:** IF a cobrança está paga ou cancelada, THEN enviar ou remover o comprovante deve responder 409 sem mudar nada. [C-2]
- **E10-REQ-13 — Quem vê:** Só o dono do lançamento e a Diretoria devem ver o comprovante, sempre com `Cache-Control: no-store`; nenhum endereço público o entrega. [RN-ARQ-04, INV-11]
- **E10-REQ-14 — Conferir:** QUANDO a Diretoria abre "Dar baixa" num lançamento com comprovante, o diálogo deve mostrar o print ampliado; depois da baixa ou do cancelamento, "Ver comprovante" o mostra até ser apagado. [US-46, C-6]
- **E10-REQ-15 — Prazo:** QUANDO a cobrança recebe baixa ou é cancelada, o prazo de 90 dias deve começar; o estorno deve limpar o prazo e manter o comprovante. [DF-9, C-3, C-5]
- **E10-REQ-16 — Apagar:** Diariamente às 03:45 e ao iniciar, a rotina deve apagar em lotes os comprovantes com prazo vencido, sem mexer na baixa; `verificar-lgpd.sql` deve alertar comprovante além do prazo ou sem lançamento. [RN-ARQ-06]
- **E10-REQ-17 — Aviso:** A seção do comprovante deve dizer para que ele serve, quem vê e por quanto tempo fica. [critério 4]

## Done when

Os 15 critérios da seção 9 de `docs/f2-s4-comprovante-no-informar-pagamento.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S3 verdes e o JS inicial no orçamento.
