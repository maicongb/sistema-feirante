---
type: initiative
title: "Associação de Feirantes gerencia associados, vitrine, reservas e cobranças pelo celular (MVP Fase 1)"
covers: []
okrs: []
sources:
  - docs/project-brief.md
  - docs/prd.md
companions:
  - docs/architecture.md
  - docs/po-execution-plan.md
  - docs/ux-tokens.md
  - docs/s1-acesso-ponta-a-ponta.md
  - AGENTS.md
risk: high
---

<!-- Contêiner: guarda só o contrato reconciliado. PRD, Arquitetura e plano do PO ficam em docs/. -->

# Associação de Feirantes gerencia associados, vitrine, reservas e cobranças pelo celular (MVP Fase 1)

## Description

O Sistema da Associação de Feirantes substitui o controle manual da Diretoria por um monolito modular (Java/Spring Boot, PostgreSQL) com PWA Angular mobile-first. A Diretoria gere associados, boxes, setores, mensalidades e comunicados. O feirante mantém sua banca e responde reservas. O cliente encontra bancas na vitrine pública. O plano do PO fatia o MVP em 9 fatias verticais (S1 a S9). Só a **S1** tem ticket nesta etapa.

## Outcome

A Diretoria e os feirantes operam a feira pelo celular, mesmo com 4G instável, e o cliente encontra e reserva produtos sem cadastro.

## OKRs

Nenhum `OKR-N` foi definido no Brief nem no PRD (só metas de RNF, tratadas como metas de projeto na premissa PM-13). Não foi inventado nenhum.

## Capabilities

IDs dos épicos do PRD, mantidos como estão. A coluna de filhos só nomeia o que já existe.

| ID | Capability | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| E01 | Associados e Acesso (US-01 a US-06; US-07 na Fase 2) | `epic-acesso-ponta-a-ponta` (S1: US-01, 03, 04, 05 e US-06 parcial). US-02 e o fecho da US-06 ficam para a S2 | n/a |
| E02 | Boxes, Setores e Dias de Feira | A criar (S2) | n/a |
| E03 | Mensalidades e Pagamento | A criar (S6, S7) | n/a |
| E04 | Comunicados | A criar (S8) | n/a |
| E05 | Vitrine Pública | `epic-banca-e-vitrine` (S3: US-23 a US-25, núcleo da US-37) | n/a |
| E06 | Banca e Produtos (Feirante) | `epic-banca-e-vitrine` (S3: US-26 a US-29, núcleo da US-38) | n/a |
| E07 | Reservas e Contato | A criar (S4, S5) | n/a |
| E08 | PWA e Resiliência (transversal) | Parte na S1 (PWA mínimo) e nas demais. Fecho na S9 | n/a |

## Invariants

- **INV-1 — Negar por padrão:** O backend deve negar qualquer rota fora dos prefixos `/public`, `/auth`, `/feirante` e `/admin`.
- **INV-2 — Credencial só em hash:** O sistema deve armazenar PIN e senha apenas como hash com sal e pepper, nunca em texto claro. (RNF-SEG-02)
- **INV-3 — Sem segredo em log:** O sistema não deve gravar PIN, senha nem telefone completo em log, auditoria, URL ou mensagem de erro.
- **INV-4 — Dono dos dados:** O backend deve derivar o associado do token e nunca de parâmetro enviado pelo feirante. (RNF-SEG-03)
- **INV-5 — Minimização:** O sistema não deve coletar CPF nem receber upload de arquivo no MVP. (RNF-SEG-05)
- **INV-6 — Estado com texto e ícone:** A interface deve mostrar todo status com texto e ícone, nunca só por cor. (RNF-CON-03)
- **INV-7 — Toque e leitura:** A interface deve oferecer alvos de toque de pelo menos 48 × 48 px e texto de pelo menos 16 px. (RNF-USA-01, RNF-USA-03)
- **INV-8 — Contraste:** A interface deve manter contraste de texto de pelo menos 7:1 com os tokens de `docs/ux-tokens.md`. (RNF-CON-01)
- **INV-9 — Linguagem simples:** A interface deve exibir erros e estados em português claro, sem código técnico. (RNF-USA-05)
- **INV-10 — Sem "salvo" falso:** IF o servidor não confirmou uma gravação, THEN a interface não deve exibir "salvo". (RNF-RES-03)

## Done when

- As 9 fatias do plano do PO estão entregues e cada uma passou pelo roteiro de verificação da sua seção (ainda **a criar**, por fatia).
- A S9 comprova o uso com 4G intermitente, o backup com restauração testada (RNF-SEG-09) e o deploy.
- Todos os `INV-1` a `INV-10` passam em testes automatizados ou em conferência manual registrada.

## Boundaries

- Non-goal: foto ou qualquer upload de arquivo (Fase 2, US-07).
- Non-goal: CPF, pagamento online, Pix automatizado, SMS e envio automático de PIN.
- Non-goal: modo escuro e biblioteca de ícones ou de componentes de terceiros (fora de `docs/ux-tokens.md`).
- Non-goal: fatias S2 a S9. Ainda sem épicos nem tickets.

## References

- prd — docs/prd.md, seções 3 (épicos E01 a E08) e 4 (RNF)
- brief — docs/project-brief.md
- architecture — docs/architecture.md, seções 3, 4, 6 e 8
- plan — docs/po-execution-plan.md, seção 3 (fatias) e seção 4 (decisões)
- ux — docs/ux-tokens.md
- companion — docs/s1-acesso-ponta-a-ponta.md

## Notes

- Decision: 2026-12-09 — D-1, D-2, D-3, Q-5, Q-6 e Q-7 aprovadas e registradas em `docs/architecture.md` (seção 8) e `docs/po-execution-plan.md`.
- Decision: 2026-12-09 — D-5 aprovada: a árvore de tickets foi criada em `_bmad-output/`. O escopo desta etapa é **só a S1**.
- Assumption: a ordem das fatias do plano do PO (seção 3.2) segue como proposta, pois **D-4** não foi respondida. Só a S1 depende dela e ela é a primeira em qualquer ordem.
- Open question: nenhum OKR numérico existe. Quem define as metas de sucesso do piloto? (dono: Diretoria, com John se virar PRD)
- Open question: Q-1 (importação inicial de associados), Q-2 (WhatsApp comercial padrão), Q-3 (reativar suspenso com lançamento vencido) e Q-4 (valores padrão da configuração). Não travam a S1.
- Parked: telas T-F1 a T-A3 usam só `docs/ux-tokens.md`. Não existe `DESIGN.md` nem `EXPERIENCE.md`. Oferta de Sally (UX) foi a D-3, aprovada como tokens curtos.
