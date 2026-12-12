---
type: epic
title: "A Diretoria anexa um PDF a um comunicado e quem pode ler o comunicado baixa o arquivo"
parent: initiative-sistema-feirante-fase-2
covers: [E10]
okrs: []
invariants: [INV-4, INV-5, INV-10, INV-11]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s6-documentos-no-mural.md
companions:
  - docs/f2-s6-documentos-no-mural.md
  - docs/f2-s3-fotos-de-produto-e-banca.md
after: [epic-foto-carteirinha]
refined: true
risk: medium
---

# A Diretoria anexa um PDF a um comunicado e quem pode ler o comunicado baixa o arquivo

## Description

Fatia **F2-S6** do plano da Fase 2. Entrega a US-47 sobre a plataforma de arquivos da F2-S3, com o caminho próprio de PDF da DF-10. O detalhe de construção está em `docs/f2-s6-documentos-no-mural.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-12) e ficam para a revisão dele.

## Outcome

Ao publicar ou editar um comunicado, a Diretoria anexa, troca ou remove um PDF de até 5 MB; quem pode ler o comunicado agora toca em "Baixar documento" e recebe o arquivo como download; retirar o comunicado apaga o documento, e no vencido ninguém baixa.

## Requirements

- **E10-REQ-22 — Anexar:** QUANDO a Diretoria escolhe um PDF no formulário do comunicado e salva, o app deve salvar o texto e em seguida enviar o PDF; o servidor deve guardá-lo como `DOCUMENTO_MURAL`, sem miniatura, e apagar o anterior. [US-47, DF-10, C-2]
- **E10-REQ-23 — Só PDF, até 5 MB:** O servidor deve recusar o que não começa com `%PDF-` ou não termina com `%%EOF` (400 `DOCUMENTO_INVALIDO`) e o que passa de 5 MB (413 `DOCUMENTO_GRANDE_DEMAIS`), sem mexer no documento atual; o aparelho confere o tamanho e o começo antes de enviar. [RN-ARQ-03, C-8, C-11]
- **E10-REQ-24 — Quem baixa:** Deve baixar quem pode ler o comunicado vigente: interno, Diretoria e feirante; público, também o visitante. Retirado e vencido respondem 404 a todos. [RN-ARQ-04, RN-ARQ-08, C-4, C-10]
- **E10-REQ-25 — Sempre download:** As três rotas de download devem responder com `attachment; filename="comunicado-{id}.pdf"`, `no-store`, `nosniff` e `sandbox`; o app nunca abre o PDF nem o guarda no aparelho ou no cache. [DF-10, ADR-16, C-1, C-6]
- **E10-REQ-26 — Retirar apaga:** Retirar o comunicado deve apagar o documento do banco na mesma transação; o banco recusa documento em comunicado retirado. [RN-ARQ-08, C-3]
- **E10-REQ-27 — Auditoria e alerta:** A auditoria deve registrar quem anexou, trocou ou tirou o documento, sem o conteúdo; `verificar-lgpd.sql` deve alertar documento do mural sem comunicado; o `nginx` recusa com 413 envio acima de 5 MB. [C-7]

## Done when

Os 13 critérios da seção 9 de `docs/f2-s6-documentos-no-mural.md` passam, com as suítes da Fase 1 e das fatias F2-S1 a F2-S5 verdes.
