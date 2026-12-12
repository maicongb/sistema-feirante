---
type: epic
title: "A Diretoria vê o resumo do mês e baixa uma planilha para o contador"
parent: initiative-sistema-feirante-fase-2
covers: [E12]
okrs: []
invariants: [INV-3, INV-5, INV-9]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s7-relatorio-financeiro-simples.md
companions:
  - docs/f2-s7-relatorio-financeiro-simples.md
after: [epic-documentos-mural]
refined: true
risk: low
---

# A Diretoria vê o resumo do mês e baixa uma planilha para o contador

## Description

Fatia **F2-S7** do plano da Fase 2. Entrega a US-50 e a US-51 sobre os lançamentos que já existem, sem migration. O detalhe de construção está em `docs/f2-s7-relatorio-financeiro-simples.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-12) e ficam para a revisão dele.

## Outcome

Em Cobrança, a Diretoria abre "Resumo do mês", escolhe o mês e vê previsto, recebido, em aberto (e quanto já venceu), cancelados, recebido por forma de pagamento e quem está inadimplente ou suspenso hoje; toca em "Baixar planilha" e recebe um CSV que abre no Excel ou no Google Planilhas, sem telefone.

## Requirements

- **E12-REQ-01 — O mês:** O resumo e a planilha de uma competência devem considerar as mensalidades daquela competência e as taxas com vencimento no mês; competência fora de 12 meses atrás a 1 à frente dá 400. [US-50, C-1, C-10]
- **E12-REQ-02 — Totais que batem:** O resumo deve mostrar previsto = recebido + em aberto, recebido = soma das formas, vencido como parte do em aberto na data de hoje e cancelados à parte; estorno tira do recebido e devolve ao em aberto. [US-50, C-2, C-3]
- **E12-REQ-03 — Em atenção hoje:** O resumo deve listar quem está inadimplente ou suspenso hoje, por nome, com o total em aberto de todos os meses e link para a ficha, sem telefone; a cobrança lê isso pela API da associação (AR-10). [US-50, C-4]
- **E12-REQ-04 — Planilha:** QUANDO a Diretoria toca em "Baixar planilha", o servidor deve entregar `cobranca-AAAA-MM.csv` com BOM UTF-8, separador `;`, valor com vírgula, datas `dd/mm/aaaa` e uma linha por lançamento do mês, por nome, sem telefone, observação, autor da baixa ou comprovante, e protegida contra fórmula. [US-51, INV-5, C-5, C-6, C-8]
- **E12-REQ-05 — Rastro e privacidade:** Cada download deve ficar na auditoria (`PLANILHA_BAIXADA`, com o mês e a quantidade de linhas); a tela avisa que a planilha tem nomes e valores; nada fica no aparelho e, sem rede, a tela avisa que é preciso internet. [C-9, C-11, C-12]

## Done when

Os 13 critérios da seção 9 de `docs/f2-s7-relatorio-financeiro-simples.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S6 verdes.
