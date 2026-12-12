---
type: initiative
title: "A associação ganha contas da Diretoria, fotos, cartaz com QR Code, comprovante, relatório e acompanhamento de reserva (Fase 2)"
covers: []
okrs: []
sources:
  - docs/fase-2-plano.md
  - docs/prd.md
companions:
  - docs/architecture.md
  - docs/roadmap-fases.md
  - docs/ux-tokens.md
  - AGENTS.md
after: [initiative-sistema-feirante]
risk: medium
---

<!-- Contêiner: guarda só o contrato reconciliado. PRD, Arquitetura e plano da Fase 2 ficam em docs/. -->

# A associação ganha contas da Diretoria, fotos, cartaz com QR Code, comprovante, relatório e acompanhamento de reserva (Fase 2)

## Description

Segunda fase do Sistema da Associação de Feirantes, aprovada em 2026-12-11 (`docs/fase-2-plano.md`, decisão D8 do PRD v2.0). São 10 fatias verticais (F2-S1 a F2-S10) e uma opcional (F2-S11), sem custo mensal novo e sem mudar o anonimato do cliente. A única plataforma nova é o envio de arquivos, guardados no PostgreSQL (ADR-16), feita na F2-S3 e reaproveitada pelas fatias F2-S4 a F2-S6. Cada fatia tem documento próprio (`docs/f2-sN-*.md`), revisado antes do código, e só então ganha o arquivo de épico com requisitos.

## Outcome

A Diretoria divide o acesso com segurança e presta contas do mês; o feirante divulga a banca com cartaz e fotos e anexa o comprovante; o cliente vê fotos e acompanha a reserva sem cadastro.

## OKRs

Nenhum `OKR-N` foi definido. Não foi inventado nenhum. O piloto, que corre em paralelo (DF-1), é o que deve confirmar as fatias F2-S7 em diante.

## Capabilities

IDs dos épicos do PRD v2.0 (seção 3A), mantidos como estão.

| ID | Capability | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| E09 | Contas da Diretoria (US-40, US-41) | `epic-contas-da-diretoria` (F2-S1) | n/a |
| E11 | Divulgação da banca (US-42) | `epic-cartaz-qr-code` (F2-S2) | n/a |
| E10 | Fotos e arquivos (US-43, US-44, US-45, US-46, US-07, US-47, US-53) | `epic-fotos-produto-e-banca` (F2-S3), `epic-comprovante` (F2-S4), `epic-foto-carteirinha` (F2-S5), `epic-documentos-mural` (F2-S6), `epic-planta-da-feira` (F2-S11, opcional) | n/a |
| E12 | Gestão financeira (US-48, US-50, US-51) | `epic-relatorio-financeiro` (F2-S7), `epic-pix-copia-e-cola` (F2-S8) | n/a |
| E13 | Acompanhamento e leitura (US-49, US-52) | `epic-acompanhar-reserva` (F2-S9), `epic-painel-de-leitura` (F2-S10) | n/a |

## Invariants

Herdados da iniciativa da Fase 1 (`initiative-sistema-feirante.md`), com a INV-5 trocada:

- **INV-1 a INV-4 e INV-6 a INV-10:** iguais aos da Fase 1.
- **INV-5 — Minimização (Fase 2):** O sistema não deve coletar CPF e só deve receber arquivo nas finalidades da RN-ARQ-01 (foto de produto, banca e associado, comprovante, documento do mural, planta), com tipo conferido pelo conteúdo e tamanho limitado. (RNF-SEG-05, RNF-SEG-10)
- **INV-11 — Arquivo privado não é público:** IF um arquivo é foto do associado, comprovante ou documento de comunicado interno, THEN nenhum endereço público deve entregá-lo. (RN-ARQ-04)

## Done when

- As fatias F2-S1 a F2-S10 estão na `main`, cada uma com o roteiro de verificação do seu documento e E2E no celular (360 px) e no computador.
- Backup com arquivos é restaurado em ambiente limpo pelo job `operacao` da CI (RNF-SEG-09).
- A vitrine com fotos mantém LCP ≤ 3 s em Slow 4G e o JS inicial no orçamento (RNF-PWA-04).
- `INV-1` a `INV-11` passam em testes automatizados ou em conferência manual registrada.

## Boundaries

- Non-goal: tudo da seção 5 de `docs/fase-2-plano.md` (Fase 3+): Pix dinâmico e PSP, notificação automática, conta de cliente, estoque e carrinho, presença e ocorrências, aplicativo nativo.
- Non-goal: object storage e antivírus no servidor (ADR-16, DF-10).
- Non-goal: F2-S11 sem a planta da feira em mãos (DF-15).

## References

- plan — docs/fase-2-plano.md, seções 4 (fatias), 6 (arquitetura) e 7 (decisões)
- prd — docs/prd.md v2.0, seções 2.8 (RN-ARQ), 3A (E09 a E13) e 5
- architecture — docs/architecture.md v2.0, ADR-16, seções 1.3, 3.2, 3.3, 4.2 e 4.6
- roadmap — docs/roadmap-fases.md v1.9
- ux — docs/ux-tokens.md

## Notes

- Decision: 2026-12-11 — plano da Fase 2 aprovado com as recomendações de DF-1 a DF-17 (PRD D8).
- Decision: 2026-12-11 — DF-17: um documento por fatia, revisado antes do código; o arquivo de épico de cada fatia nasce depois da aprovação do documento dela.
- Open question: RM-3 (presença) e RM-4 (ocorrências) seguem sem resposta; ficam fora da Fase 2 (DF-15).
- Open question: Q-2 (WhatsApp comercial padrão) continua adiada pelo usuário.
