---
type: epic
title: "O cliente abre o link da reserva e vê se ela foi confirmada, sem precisar do WhatsApp"
parent: initiative-sistema-feirante-fase-2
covers: [E13]
okrs: []
invariants: [INV-4, INV-6, INV-9]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s9-acompanhamento-da-reserva.md
companions:
  - docs/f2-s9-acompanhamento-da-reserva.md
after: [epic-pix-copia-e-cola]
refined: true
risk: low
---

# O cliente abre o link da reserva e vê se ela foi confirmada, sem precisar do WhatsApp

## Description

Fatia **F2-S9** do plano da Fase 2. Entrega a US-49 sem migration: um endpoint público de leitura pelo código e a tela T-C4 em `/reserva/CODIGO`. O detalhe de construção está em `docs/f2-s9-acompanhamento-da-reserva.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-12) e ficam para a revisão dele. O risco é baixo: só leitura, sem dado pessoal na resposta, com limite próprio por IP.

## Outcome

Depois de reservar, o cliente vê o link e o botão "Acompanhar a reserva". A página mostra o estado (com a mesma etiqueta que o feirante vê e uma frase), a banca, o dia, o horário e os itens, e até quando o link funciona. Com rede ruim, mostra a última leitura com "Atualizado em". Código errado, reserva anonimizada ou com 30 dias: "Reserva não encontrada".

## Requirements

- **E13-REQ-01 — Consulta sem dado pessoal:** O servidor deve responder pelo código só código, estado, banca, dia, horário, itens e até quando o link funciona; nome, telefone, observação e o id interno nunca saem, e a consulta não grava nada. [US-49, pronto 1, C-2, C-9, INV-4]
- **E13-REQ-02 — Limite:** O servidor deve contar cada consulta por IP, código certo ou errado, num contador próprio de 5 por minuto, respondendo 429 com `Retry-After`. [pronto 2, C-1, C-3]
- **E13-REQ-03 — Prazo:** SE a reserva foi anonimizada ou criada há 30 dias ou mais, ENTÃO o servidor responde "Reserva não encontrada", mesmo antes da rotina diária. [pronto 3, RN-RES-10, C-6]
- **E13-REQ-04 — Rede ruim:** A tela deve guardar a última leitura no aparelho até o link vencer e mostrá-la com "Atualizado em" quando a rede falha; 404 apaga a cópia. A resposta sai com `no-store`. [pronto 4, C-7, C-8, INV-9]

## Done when

Os critérios da seção 9 de `docs/f2-s9-acompanhamento-da-reserva.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S8 verdes, e o teste no celular real fica marcado no gate de piloto.
