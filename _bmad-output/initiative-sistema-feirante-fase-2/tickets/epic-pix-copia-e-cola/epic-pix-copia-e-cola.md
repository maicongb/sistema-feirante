---
type: epic
title: "O feirante copia um Pix Copia e Cola que já vem com o valor do lançamento"
parent: initiative-sistema-feirante-fase-2
covers: [E12]
okrs: []
invariants: [INV-3, INV-4, INV-5, INV-9, INV-10]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s8-pix-copia-e-cola.md
companions:
  - docs/f2-s8-pix-copia-e-cola.md
after: [epic-relatorio-financeiro]
refined: true
risk: medium
---

# O feirante copia um Pix Copia e Cola que já vem com o valor do lançamento

## Description

Fatia **F2-S8** do plano da Fase 2. Entrega a US-48 com a migration `V11` (nome do recebedor e cidade na configuração, DF-11). O detalhe de construção está em `docs/f2-s8-pix-copia-e-cola.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-12) e ficam para a revisão dele. O risco é médio porque só o teste em apps de banco reais (gate de piloto) prova que os bancos aceitam o código.

## Outcome

Na tela de mensalidades, cada cobrança em aberto ganha "Copiar Pix com valor". O feirante cola em "Pix Copia e Cola" no app do banco, que abre com o valor e o identificador do lançamento. Sem nome do recebedor, cidade ou chave reconhecida, só o "Copiar chave Pix" continua. A baixa continua manual.

## Requirements

- **E12-REQ-06 — Configuração:** A Diretoria deve poder gravar nome do recebedor (até 25) e cidade (até 15), só com letras, números, espaço, ponto ou hífen; a auditoria marca só que mudaram; a configuração diz se o Pix com valor está ligado, como a chave vai no código ou o que falta. [DF-11, C-7, C-11, C-12, INV-3]
- **E12-REQ-07 — Código:** O servidor deve montar, para cada lançamento em aberto do próprio feirante, um BR Code estático com chave no formato do padrão, valor do lançamento, nome e cidade sem acento, identificador `LANC` + id e CRC16 certo; pago e cancelado não têm código. [US-48, C-1 a C-6, C-9, INV-4]
- **E12-REQ-08 — Sem código sem configuração:** SE falta nome, cidade ou a chave não é aleatória, e-mail, telefone com +55, CPF ou CNPJ válidos, ENTÃO nenhum lançamento traz código e o "Copiar chave Pix" continua. A chave é a que a Diretoria já cadastrou: o sistema não pede CPF de ninguém. [pronto 2, INV-5]
- **E12-REQ-09 — Copiar:** O app deve dizer "Pix com valor copiado" só depois de copiar de verdade e, se o aparelho não deixar, mostrar o código para selecionar; copiar não informa pagamento nem dá baixa. [pronto 3, C-8, INV-9, INV-10]

## Done when

Os 15 critérios da seção 9 de `docs/f2-s8-pix-copia-e-cola.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S7 verdes, e o teste em dois apps de banco fica marcado no gate de piloto.
