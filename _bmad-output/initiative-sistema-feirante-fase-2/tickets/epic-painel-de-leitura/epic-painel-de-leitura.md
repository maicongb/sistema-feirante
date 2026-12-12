---
type: epic
title: "A Diretoria vê quem ainda não leu um comunicado e chama essa pessoa no WhatsApp"
parent: initiative-sistema-feirante-fase-2
covers: [E13]
okrs: []
invariants: [INV-1, INV-3, INV-7, INV-9]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s10-painel-de-leitura.md
companions:
  - docs/f2-s10-painel-de-leitura.md
after: [epic-acompanhar-reserva]
refined: true
risk: low
---

# A Diretoria vê quem ainda não leu um comunicado e chama essa pessoa no WhatsApp

## Description

Fatia **F2-S10** do plano da Fase 2, a última. Entrega a US-52 sem migration: um endpoint da Diretoria que lê `comunicado_leitura` e os contatos dos associados numa só transação, e o painel "Leitura" dentro da tela de comunicados da Diretoria. O detalhe de construção está em `docs/f2-s10-painel-de-leitura.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-12) e ficam para a revisão dele. O risco é baixo: só leitura, só para a Diretoria, e o WhatsApp é um link `wa.me` aberto pela própria Diretoria.

## Outcome

Num comunicado interno, a Diretoria toca em "Ver quem não leu" e vê "Lido por N de M associados", a frase que explica que "lido" é abrir, e a lista de quem não abriu, com telefone e "Chamar no WhatsApp" (mensagem pronta com o título). Comunicado vencido ou retirado abre sem os botões. O feirante não vê nada disso.

## Requirements

- **E13-REQ-05 — Contagem fiel:** O servidor deve responder lidos, total e quem não leu a partir de `comunicado_leitura` e da lista de associados numa só leitura consistente, de modo que lidos + quem não leu = total. [US-52, pronto 1, C-1, P-1]
- **E13-REQ-06 — Só a Diretoria:** O painel deve existir só em `/admin`; feirante recebe 403, sem token 401; comunicado público dá 409 `COMUNICADO_PUBLICO`. [pronto 2, C-2, INV-1]
- **E13-REQ-07 — O que é lido:** O painel deve dizer que "lido" quer dizer que a pessoa abriu o comunicado, não que entendeu, e que quem abriu sem internet aparece quando o celular se conecta. [pronto 3, C-10, S8 R-5]
- **E13-REQ-08 — WhatsApp sem envio:** O botão deve abrir `wa.me` com a mensagem pronta; o sistema não envia nada nem grava quem foi chamado, e o telefone não vai para log. [C-6, C-7, INV-3]

## Done when

Os critérios da seção 9 de `docs/f2-s10-painel-de-leitura.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S9 verdes, e o teste no celular real fica marcado no gate de piloto.
