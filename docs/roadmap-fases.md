# Roadmap de Fases — Do MVP Fase 1 à evolução (Fase 2+)

| Campo | Valor |
|---|---|
| Versão | 1.10 (S1 a S9 na `main`; plano da Fase 2 **aprovado** em 2026-12-11 em `docs/fase-2-plano.md`, PRD v2.0; as 10 fatias da Fase 2, F2-S1 a F2-S10, na `main` em 2026-12-12; falta o gate de piloto) |
| Data | 2026-12-09 |
| Autoria | Registro a pedido do usuário, antes da pausa da sessão |
| Base | `AGENTS.md` (seção 5), `docs/project-brief.md` (seção 3), `docs/prd.md` v1.2 (seções 3 e 5), `docs/po-execution-plan.md` (seções 3.2 e 3.8) |
| Natureza | **Visão de evolução. Não altera o escopo aprovado.** Nada aqui entra no MVP nem na S1 |
| Convenção | **[Aprovado]** = já está em PRD/plano aprovados · **[Sugestão]** = ideia do usuário registrada, ainda sem decisão de produto · **[Premissa]** = leitura minha, a confirmar |

> `AGENTS.md` (seção 5): **"Não antecipar funcionalidades de fases futuras sem solicitação explícita."** Este arquivo só **registra** as frentes. Para qualquer item sair daqui e virar história, é preciso um pedido explícito, passando por PM (PRD) e PO (fatiamento).

---

## 1. Fronteira: o que é MVP Fase 1 e o que é Fase 2+

### 1.1 MVP Fase 1 [Aprovado]
Nove fatias verticais (S1 a S9) do `docs/po-execution-plan.md`, 38 histórias ativas.

| Fatia | Entrega | Situação |
|---|---|---|
| **S1** | Acesso ponta a ponta: Diretoria cadastra associado, feirante entra, troca o PIN e vê a carteirinha (sem box) | **Fechada e com ticket** em `_bmad-output/` |
| S2 | Associados, setores, boxes, dias de feira; carteirinha com box | **Implementada e na main** (PRs #3 e #4, `docs/s2-estrutura-da-feira.md`) |
| S3 | Catálogo do feirante, vitrine pública, fila de escrita | **Implementada e na main** (PR #6, `docs/s3-banca-e-vitrine.md`) |
| S4 | Reserva sem cadastro, confirmação ou recusa pelo feirante | **Concluída e na `main`** (merge direto `b9ff09e`, 2026-12-11) (`docs/s4-reserva.md`) |
| S5 | Expiração de reservas e anonimização em 30 dias | **Concluída e na `main`** (merge direto `b9ff09e`, 2026-12-11) (`docs/s5-expiracao-anonimizacao.md`) |
| S6 | Diretoria configura cobrança, gera mensalidades e dá baixa | **Concluída e na `main`** (merge direto `b9ff09e`, 2026-12-11) (`docs/s6-cobranca-diretoria.md`) |
| S7 | Feirante vê situação, copia Pix, informa pagamento; inadimplência e tolerância na vitrine | **Concluída e na `main`** (merge direto `b9ff09e`, 2026-12-11) (`docs/s7-cobranca-feirante-e-inadimplencia.md`) |
| S8 | Comunicados internos e públicos | **Concluída e na `main`** (merge direto `c9073c6`, 2026-12-11) (`docs/s8-comunicados.md`, seção 14). Migration: `V5__comunicados.sql` |
| S9 | Pendências, 4G intermitente, PWA instalável, deploy, backup/restauração com LGPD e verificações finais | **Concluída e na `main`** (merge `18546de`; guias de uso em `3f405fc`) (`docs/s9-pendencias-e-operacao.md`, seções 15 e 18; roteiro do gate em `docs/gate-de-piloto.md`). Backend 351 testes, frontend 352, E2E 127 em 3 execuções sem oscilação, JS inicial 85,0 KB, taxa de conclusão sob rede intermitente 100% sem duplicados, `axe` real sem violação grave, ciclo de backup e restauração provado em ambiente limpo (job `operacao`). Falta o gate de piloto (`docs/gate-de-piloto.md`): servidor e domínio reais, operador dos alertas, carga dos associados e teste com feirantes |

A ordem das fatias (D-4) segue como proposta.

### 1.2 Fase 2+ [Sugestão]
Tudo o que está nas seções 2 a 4 abaixo. **Nenhum item pertence à S1**, e nenhum foi aprovado.

> **2026-12-11:** o usuário pediu para implementar a Fase 2 sem esperar o gate de piloto. O inventário completo, a proposta de fatias (F2-S1 a F2-S10), o que fica para a Fase 3 e as decisões em aberto (inclusive RM-1, RM-2, RM-5 e RM-6) estão em **`docs/fase-2-plano.md`**, **aprovado em 2026-12-11** (PRD v2.0, decisão D8). Os itens que entraram na Fase 2 estão no PRD (seção 3A, US-40 a US-53); os que ficaram para a Fase 3 estão na seção 5 do plano. As tabelas abaixo ficam como registro das ideias originais.

### 1.3 Já registrado como Fase 2 no PRD [Aprovado]
Upload de comprovante, fotos (produto, banca, carteirinha) e qualquer upload de arquivo (US-07, decisão D2). Pagamento online e cobrança automática, estoque, carrinho multi-banca, conta de cliente, notificações automáticas, página de acompanhamento da reserva, recuperação de PIN por SMS, modo offline completo, aplicativo nativo, relatórios financeiros e multiassociação (PRD seção 5).

---

## 2. Frente 1 — Vitrine Digital e Catálogo Local

Descoberta e compra local pelo cliente.

| Ideia | O que o MVP já cobre [Aprovado] | O que fica para Fase 2+ [Sugestão] | Depende de |
|---|---|---|---|
| **Página/QR Code da banca** | Vitrine pública com bancas e produtos (S3). Banca oculta não é acessível por link direto (RN-STA-05) | **QR Code** que leva à página da banca, para colar na banca física. Hoje não existe QR em nenhum documento | Página estável por banca (S3). Fotos, se desejadas, dependem de upload (Fase 2) |
| **Pedido/reserva "Retire na Banca"** | Reserva simples **por banca**, sem cadastro, sem pagamento, com confirmação ou recusa e retirada presencial (S4, S5) | Evoluções do pedido: itens com quantidade controlada, aviso automático ao cliente, página de acompanhamento | Itens que o PRD exclui hoje: estoque, notificação automática, acompanhamento (PRD seção 5) |
| **Mapa interativo da feira (setor/produto)** | A vitrine **mostra setor e box** da banca em texto (S2, S3) | Mapa visual da feira, com busca por setor ou produto e destaque da banca | Planta da feira (dado que não existe) e, provavelmente, upload de imagem. [Premissa] |

## 3. Frente 2 — Gestão Simplificada da Banca

Ferramentas de rotina do feirante. É a frente com **mais itens hoje excluídos** do MVP, por isso exige o maior cuidado antes de entrar.

| Ideia | O que o MVP já cobre [Aprovado] | O que fica para Fase 2+ [Sugestão] | Depende de |
|---|---|---|---|
| **PDV móvel rápido, uma mão** | Nada. O MVP tem disponibilidade binária de produto, sem preço calculado nem venda | Registro rápido de venda no celular, com botões grandes | Preço e quantidade (hoje "preço informativo" em texto livre, sem cálculo, PM-7). Choca com "sem estoque, sem preço dinâmico" e "sem contabilidade" (PRD seção 5) |
| **Fiado e encomendas com lembrete no WhatsApp** | Reserva do cliente (S4) e link de WhatsApp acionado pelo feirante. Cliente anônimo | Controle de fiado por cliente e encomendas com lembrete | **Conta ou cadastro de cliente**, hoje excluído. Lembrete **automático** é "régua por WhatsApp", também excluído. Dados de cliente reabrem a retenção de 30 dias (LGPD, RNF-SEG-06). [Premissa] |
| **Lista de compras e reposição no fim do dia** | Nada | Lista do que repor, a partir do dia de vendas | Controle de estoque ou de vendas, hoje excluído |

## 4. Frente 3 — Gestão da Associação e Comunicação

Ferramentas da Diretoria e da vida coletiva. Tem a maior base já aprovada no MVP.

| Ideia | O que o MVP já cobre [Aprovado] | O que fica para Fase 2+ [Sugestão] | Depende de |
|---|---|---|---|
| **Mensalidades e taxas** | Lançamento por box ou associado, baixa manual, chave Pix para copiar, "Informar pagamento" por WhatsApp, tolerância e inadimplência (S6, S7) | Evoluções: comprovante anexado, Pix dinâmico, conciliação, cobrança automática, relatórios financeiros | Upload (Fase 2), gateway e régua automática (excluídos hoje) |
| **Presença / check-in** | Só **dias e horários de funcionamento** da feira (S2) | Registro de quem abriu a banca em cada dia | Regra nova: o que significa "presença" e o que acontece sem ela. **Pergunta de produto aberta** |
| **Mural de avisos e documentos** | **Comunicados** internos e públicos, só texto (S8) | **Documentos** (atas, regulamento, boletos) anexados ao mural | Upload de arquivo (Fase 2) |
| **Ocorrências e manutenção** | Nada. `AGENTS.md` cita "ocorrências" no perfil da Diretoria, mas o escopo do MVP (seção 5) não as inclui | Abertura e acompanhamento de ocorrências (limpeza, estrutura, conflitos) | Fluxo e perfis novos. **Pergunta de produto aberta**. [Premissa: tratada como Fase 2+ por não constar do escopo do MVP] |
| **Compras coletivas** | Nada | Compra em grupo entre associados | Pagamento, fornecedor e regras de rateio. **Pergunta de produto aberta** |
| **Clube de fidelidade** | Nada | Benefícios a clientes recorrentes | **Conta de cliente**, hoje excluída, e regras de pontos ou descontos. Choca com cliente anônimo |

---

## 5. Leitura de dependências (o que destrava o quê)

Nenhuma ordem de entrega foi decidida. O que os documentos já mostram:

1. **Upload de arquivo** é a pré-condição mais ampla: fotos, comprovante, documentos do mural e talvez o mapa. Ele traz object storage, antivírus e política de retenção, que o MVP evitou de propósito (D7).
2. **Conta de cliente** é pré-condição de fiado e de fidelidade, e muda o modelo de privacidade (hoje anônimo, 30 dias).
3. **Estoque, preço e venda** são pré-condição do PDV e da lista de reposição, e mudam a regra "disponibilidade binária".
4. **Notificação automática** (WhatsApp oficial, push, SMS) é pré-condição de lembrete de fiado, acompanhamento de reserva e régua de cobrança.
5. **Itens sem dependência nova de plataforma** [Premissa]: QR Code da banca e, em tese, presença/check-in. Só dependem do que o MVP já entrega.

## 6. Como um item sai deste arquivo

1. O usuário pede explicitamente o item (regra de `AGENTS.md`, seção 5).
2. **PM** abre a descoberta (PRD ou revisão do PRD) e responde as perguntas de produto.
3. **Arquiteto** avalia o impacto na pilha. Mudança de plataforma (upload, notificação, conta de cliente) pede decisão própria.
4. **PO** fatia em jornadas verticais, com o mesmo plano usado no MVP.
5. Só então vira ticket. ~~Nada disso começa antes de o MVP ser entregue e validado no piloto. [Premissa]~~ **Revisto em 2026-12-11:** o usuário decidiu começar a Fase 2 sem esperar o piloto (RM-6). O MVP está entregue na `main`; o piloto pode correr em paralelo (`docs/fase-2-plano.md`, DF-1).

## 7. Perguntas abertas deste roadmap (sem palpite meu)

| # | Pergunta | Dono |
|---|---|---|
| RM-1 | Há ordem de prioridade entre as três frentes, ou o piloto do MVP decide? | Usuário. **Respondida em 2026-12-11 (DF-3):** frentes 3 e 1 na Fase 2, frente 2 na Fase 3 |
| RM-2 | Fase 2 e Fase 3 são distintas? Quais itens vão em cada? Este arquivo só diz "Fase 2+" | Usuário, com PM. **Respondida em 2026-12-11 (DF-2):** Fase 2 = F2-S1 a F2-S10; Fase 3 = seção 5 de `docs/fase-2-plano.md` |
| RM-3 | O que significa "presença/check-in" e quem o registra (feirante, Diretoria, QR)? | Usuário, com PM |
| RM-4 | "Ocorrências" é para a Diretoria registrar, o feirante abrir, ou os dois? | Usuário, com PM |
| RM-5 | A fidelidade e o fiado exigem aceitar um cadastro de cliente. Isso é aceitável para a associação? | Usuário. **2026-12-11 (DF-16):** ainda não; volta depois de ouvir a associação no piloto |
| RM-6 | Há prazo ou gatilho (ex.: número de feirantes ativos no piloto) para iniciar a Fase 2? | Usuário. **Respondida em 2026-12-11:** começar a Fase 2 sem esperar o piloto. As demais (RM-1 a RM-5) têm recomendação em `docs/fase-2-plano.md`, seção 7 |

## 8. O que este arquivo não faz

- Não altera `docs/s1-acesso-ponta-a-ponta.md`, `docs/ux-tokens.md`, `_bmad-output/`, o PRD, a Arquitetura nem o plano do PO.
- Não cria história, requisito, tabela, endpoint nem estimativa.
- Não amplia a S1: ela segue com US-01, 03, 04, 05 e 06 parcial.
