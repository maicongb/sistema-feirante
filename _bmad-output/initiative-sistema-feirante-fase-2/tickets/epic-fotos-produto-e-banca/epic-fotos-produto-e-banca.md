---
type: epic
title: "O feirante tira a foto do produto e da banca no celular, e o cliente vê as fotos na vitrine sem a página ficar lenta"
parent: initiative-sistema-feirante-fase-2
covers: [E10]
okrs: []
invariants: [INV-4, INV-5, INV-6, INV-7, INV-9, INV-10, INV-11]
sources:
  - docs/prd.md
  - docs/architecture.md
  - docs/fase-2-plano.md
  - docs/f2-s3-fotos-de-produto-e-banca.md
companions:
  - docs/f2-s3-fotos-de-produto-e-banca.md
  - docs/ux-tokens.md
after: [epic-contas-da-diretoria]
refined: true
risk: high
---

# O feirante tira a foto do produto e da banca no celular, e o cliente vê as fotos na vitrine sem a página ficar lenta

## Description

Fatia **F2-S3** do plano da Fase 2. Entrega a US-43 e a US-44 e a plataforma de arquivos que a F2-S4, a F2-S5 e a F2-S6 vão usar. O detalhe de construção está em `docs/f2-s3-fotos-de-produto-e-banca.md` (v1.0, 2026-12-12). O usuário pediu esta fatia direto na `main`; as escolhas que o plano deixava em aberto seguem a opção mais conservadora (C-1 a C-9) e ficam para a revisão dele.

## Outcome

O feirante põe, troca e tira a foto da banca e de cada produto pelo celular; a foto sai reduzida do aparelho, é regravada no servidor sem dados escondidos e aparece na vitrine (miniatura) e na página da banca (grande no topo), guardada no próprio PostgreSQL.

## Requirements

- **E10-REQ-01 — Foto do produto:** QUANDO o feirante escolhe uma foto num produto já salvo e toca em "Salvar foto", o app deve reduzir a foto no aparelho (lado maior 1280 px, até ~300 KB) e enviá-la; o servidor deve guardar a grande e a miniatura e devolver o `fotoId` novo. [US-43, RN-ARQ-02]
- **E10-REQ-02 — Foto da banca:** QUANDO o feirante salva a foto em "Minha banca", ela deve aparecer no topo da página da banca e ao lado do nome na vitrine. [US-44]
- **E10-REQ-03 — Só foto de verdade:** IF o conteúdo não é JPEG ou PNG legível, THEN o servidor deve recusar com 400 `FOTO_INVALIDA` e a mensagem "Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG."; acima de 1 MB, 413 `FOTO_GRANDE_DEMAIS`. [RN-ARQ-02, C-1, C-2]
- **E10-REQ-04 — Sem dados escondidos:** A foto servida deve ser um JPEG novo, sem EXIF nem localização. [RN-ARQ-02, INV-5]
- **E10-REQ-05 — Rede caindo:** IF o envio falha por rede ou erro do servidor, THEN o app deve mostrar "Foto não enviada." com "Tentar de novo", manter a prévia e a foto anterior, e nunca dizer "salva" sem a confirmação do servidor; a foto não entra na fila de escrita. [DF-7, INV-10]
- **E10-REQ-06 — Quem mexe:** O feirante só põe, troca e tira a foto da própria banca e dos próprios produtos; produto de outra banca responde 404. [INV-4]
- **E10-REQ-07 — Quem vê:** A foto pública só é servida enquanto a banca estiver na vitrine e o produto ativo; fora disso, 404. [RN-ARQ-04, RN-STA-05, INV-11]
- **E10-REQ-08 — Vitrine leve:** As listas devem usar a miniatura com carregamento sob demanda e tamanho fixo; as imagens têm cache de 1 dia e limite por IP próprio. [C-3, C-4, C-8]
- **E10-REQ-09 — Backup:** O backup e a restauração devem levar as fotos sem passo novo. [DF-5]

## Done when

Os 17 critérios da seção 9 de `docs/f2-s3-fotos-de-produto-e-banca.md` passam, com as suítes da Fase 1, da F2-S1 e da F2-S2 verdes e o JS inicial no orçamento. O LCP com 50 fotos em Slow 4G fica para o gate de piloto, no celular real.
