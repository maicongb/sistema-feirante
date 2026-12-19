# Plano da Fase 2 — Sistema da Associação de Feirantes

| Campo | Valor |
|---|---|
| Versão | 1.1 (**aprovado** em 2026-12-11, 21:40, horário de Brasília: "Seguir o plano", com as recomendações de DF-2 a DF-17) |
| Data | 2026-12-11 |
| Pedido | O usuário pediu, em 2026-12-11, para implementar a Fase 2 sem esperar o gate de piloto (pergunta RM-6 do roadmap) |
| Fontes lidas | `AGENTS.md`, `docs/project-brief.md` (v1.1), `docs/prd.md` (v1.2, seção 5), `docs/architecture.md` (seções 1, 3, 4.6, 7), `docs/po-execution-plan.md`, `docs/roadmap-fases.md` (v1.7), `docs/s3` a `docs/s9` (seções "Fora"), `docs/gate-de-piloto.md`, `docs/manual-diretoria.md`, rotas do frontend, controladores do backend, `deploy/` |
| Natureza | Descoberta (PM), impacto na arquitetura (Arquiteto) e fatiamento (PO) num só documento, para uma única revisão. **Nenhum código de funcionalidade foi escrito.** Com a aprovação, as mudanças da seção 8 entraram no PRD (v2.0) e na Arquitetura (v2.0); o plano do PO da Fase 1 não muda |
| Convenção | **[Fase 1]** = já entregue na `main` · **[Proposta]** = minha recomendação, a aprovar · **[Premissa]** = leitura minha, a confirmar · **Decisão DF-n** = escolha sua, com a minha recomendação |

> `AGENTS.md` (seção 5): "Não antecipar funcionalidades de fases futuras sem solicitação explícita." O pedido explícito para **planejar** a Fase 2 existe. Cada fatia abaixo só vira código depois de você aprovar este plano **e** o documento detalhado da fatia, como na Fase 1.

---

## 1. Resumo

- **Ponto de partida:** o MVP Fase 1 está completo na `main` (S1 a S9). Falta só o gate de piloto, que é operação e não código (`docs/gate-de-piloto.md`).
- **Inventário:** juntei **40 itens** de Fase 2 ou "Fase 2+" espalhados em 8 documentos (seção 2). Achei também **1 lacuna nova**: a conta da Diretoria não tem troca de senha nem segunda pessoa (seção 2.9).
- **Proposta:** a Fase 2 tem **10 fatias verticais** (F2-S1 a F2-S10), todas sem custo mensal novo e sem mudar o modelo de privacidade do cliente (que continua anônimo). A única plataforma nova é o **envio de arquivos** (fotos, comprovante e documentos), feita uma vez e reaproveitada por quatro fatias.
- **Ordem:** primeiro o que deixa o piloto mais seguro e útil (contas da Diretoria, cartaz com QR Code), depois o envio de arquivos, que é a fatia de maior risco, e por fim as fatias independentes (relatório, Pix Copia e Cola, acompanhamento da reserva, painel de leitura).
- **Fica para a Fase 3 ou depois:** tudo o que exige conta de cliente, estoque, pagamento online, notificação automática, aplicativo nativo ou mais de uma associação (seção 5).
- **Suas decisões:** 17, na seção 7. Quatro travam o começo: **DF-2** (o que entra na Fase 2), **DF-4** (contas da Diretoria como primeira fatia), **DF-5** (onde guardar os arquivos) e **DF-17** (documento por fatia e tickets). As demais podem esperar a fatia que cada uma trava.

---

## 2. Inventário: tudo o que os documentos jogaram para depois

Cada linha diz de onde veio. "Dep." é a dependência de plataforma que o item traz.

### 2.1 Envio de arquivos (PRD D2, D7, US-07, seção 5; Arquitetura ADR-12)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-1 | Foto do produto | PRD 5, RN-VIT-08, S3 1.4 | Upload |
| I-2 | Foto da banca | PRD 5, RN-VIT-08 | Upload |
| I-3 | Foto do associado na carteirinha (US-07) | PRD US-07, PM-8 | Upload |
| I-4 | Comprovante de pagamento anexado | PRD D2, RN-MEN-08, S6 1.4, S7 1.4 | Upload |
| I-5 | Documentos no mural (atas, regulamento, boletos) | Roadmap 4, S8 1.4 | Upload |

### 2.2 Vitrine e reserva (roadmap frente 1; PRD seção 5; PM-11)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-6 | QR Code da banca para colar na banca física | Roadmap 2, S3 1.4, S9 1.4 | Nenhuma |
| I-7 | Mapa da feira (setor e produto) | Roadmap 2 | Planta da feira (dado que não existe), talvez upload |
| I-8 | Página de acompanhamento da reserva pelo cliente | PRD 5, PM-11, S4 R, S5 1.4 | Nenhuma (por código) |
| I-9 | Aviso automático ao cliente (reserva respondida ou expirada) | PRD 5, PM-11 | Notificação |
| I-10 | Itens com quantidade controlada e estoque | PRD 5, roadmap 2 | Estoque |
| I-11 | Carrinho com várias bancas e checkout | PRD 5 | Estoque, pagamento |
| I-12 | Conta de cliente, favoritos, avaliações, histórico | PRD 5 | Conta de cliente |
| I-13 | Entrega e logística | PRD 5 | Fora do negócio atual |

### 2.3 Cobrança (roadmap frente 3; S6 Q-2)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-14 | Pix "Copia e Cola" com valor, gerado pelo sistema (BR Code estático, sem banco no meio) | S6 Q-2, opção (c) | Nenhuma |
| I-15 | Pix dinâmico, integração com banco ou PSP, conciliação automática | PRD 5, S6 Q-2 (d) | Contrato com PSP, custo por transação |
| I-16 | Cobrança automática (boleto, débito, régua por WhatsApp ou SMS) | PRD 5, S7 1.4 | Notificação, PSP |
| I-17 | Relatórios financeiros e exportação | PRD 5, S6 1.4 | Nenhuma (versão simples) |
| I-18 | Recibo, juros, multa, desconto, parcelamento | S6 1.4 | Regras novas da associação |

### 2.4 Comunicados (S8 1.4, S8 Q-7, Q-8, Q-10, Q-11)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-19 | Painel de leitura por associado (quem leu, quem não leu) | S8 1.4 e Q-7, S9 1.4 | Nenhuma |
| I-20 | Segmentação por setor, box ou status | S8 1.4, S9 1.4 | Nenhuma, mas regra nova |
| I-21 | Agendamento, rascunho, fixar, urgente, histórico de versões | S8 1.4 | Nenhuma |
| I-22 | Confirmação de ciência obrigatória, comentários, reações, enquete | S8 1.4, R-5 | Nenhuma, mas regra nova |
| I-23 | Texto formatado e link clicável | S8 1.4 e Q-2 | Superfície de ataque (HTML) |
| I-24 | Selo de fila por cartão e promoção de aba | S8 Q-8, Q-10 | Nenhuma (ajuste de tela) |

### 2.5 Gestão da banca (roadmap frente 2)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-25 | PDV móvel (registro de venda) | Roadmap 3 | Preço e quantidade, estoque |
| I-26 | Fiado e encomendas com lembrete | Roadmap 3 | Conta de cliente, notificação |
| I-27 | Lista de reposição no fim do dia | Roadmap 3 | Estoque ou vendas |

### 2.6 Vida da associação (roadmap frente 3)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-28 | Presença / check-in da banca | Roadmap 4, RM-3 | Regra nova (aberta) |
| I-29 | Ocorrências e manutenção | Roadmap 4, RM-4, `AGENTS.md` seção 2 | Fluxo e perfis novos (aberto) |
| I-30 | Compras coletivas | Roadmap 4 | Pagamento, rateio |
| I-31 | Clube de fidelidade | Roadmap 4, RM-5 | Conta de cliente |
| I-32 | Importação de associados por planilha | PO Q-1, Brief R7, S9 1.4 | Nenhuma. **Q-1 respondida: carga um a um** |
| I-33 | Rodízio ou sorteio de boxes | PRD 5 | Regra nova |
| I-34 | Autocadastro do associado ou aprovação em fluxo | PRD 5 | Regra nova |
| I-35 | Multiassociação (várias feiras) | PRD 5, ADR | Muda o modelo inteiro |

### 2.7 Acesso e PWA (PRD 5; Arquitetura 7.1; S9 1.4)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-36 | Recuperação de PIN por SMS ou WhatsApp automático | PRD 5 | Notificação, custo por mensagem |
| I-37 | Login com CPF, login social, biometria | PRD 5 | Muda a minimização (LGPD) |
| I-38 | Envio com o app fechado (Background Sync), modo offline completo, aplicativo nativo | PRD 5, ADR-7, S9 P-5 | Suporte desigual nos celulares (iPhone não tem Background Sync) |
| I-39 | Notificações push, SMS, e-mail, WhatsApp oficial | PRD 5, Arquitetura 7.1 | Notificação |

### 2.8 Operação (S9 1.4, P-7)
| # | Item | Fonte | Dep. |
|---|---|---|---|
| I-40 | Observabilidade completa, alta disponibilidade, mais de uma instância | S9 1.4, AR-9 | Infraestrutura extra |

### 2.9 Achado novo: a conta da Diretoria [Premissa]
| # | Item | Onde vi | Dep. |
|---|---|---|---|
| I-41 | **A Diretoria não troca a própria senha e só existe uma conta.** A conta inicial vem de `FEIRA_DIRETORIA_EMAIL` e `FEIRA_DIRETORIA_SENHA` (AR-2); o `AuthController` só tem login, troca de **PIN** e `/me`. O gate de piloto (seção 1, item 4) pede para "trocar a senha pelo sistema, se o fluxo permitir; confirmar", e o fluxo não existe. Na prática, presidente e tesoureiro dividiriam a mesma senha, guardada no `.env` do servidor | `backend/.../auth/web/AuthController.java`, `docs/gate-de-piloto.md` 1.4 | Nenhuma |

Não é item de nenhum documento, por isso está marcado como premissa e vira a decisão **DF-4**.

---

## 3. Como escolhi o que entra na Fase 2 [Proposta]

Sem dados do piloto, usei quatro critérios, nessa ordem:

1. **Sem custo mensal novo nem contrato com terceiros.** Fica de fora o que depende de PSP, SMS, WhatsApp oficial ou loja de aplicativo.
2. **Sem mudar o modelo de privacidade do cliente.** O cliente continua anônimo, com dados apagados em 30 dias (D5). Conta de cliente muda a LGPD do produto e pede decisão da associação (RM-5).
3. **Sem regra de negócio que só a associação pode inventar.** Presença, ocorrências, rodízio e compras coletivas têm perguntas abertas (RM-3, RM-4); entram quando você responder.
4. **Uma plataforma nova de cada vez.** O envio de arquivos destrava cinco itens (I-1 a I-5) e é a única plataforma nova da Fase 2.

Resultado: entram 11 itens em 10 fatias (I-1 a I-6, I-8, I-14, I-17, I-19 e o achado I-41), mais o mapa da feira como opcional (I-7). O resto vai para a seção 5.

---

## 4. Fatias da Fase 2 [Proposta]

Mesmos princípios do plano do PO da Fase 1 (seção 3.1): cada fatia é uma jornada que alguém vê funcionando; setup entra na primeira fatia que precisa dele; a migration chega com seu primeiro consumidor; resiliência a 4G é lente de cada fatia; cada fatia tem documento próprio (`docs/f2-sN-*.md`) revisado antes do código, com E2E no celular (360 px) e no computador.

### 4.1 Visão geral

| Fatia | Jornada (o que alguém vê funcionando) | Itens | Histórias novas | Migration | Depende de |
|---|---|---|---|---|---|
| **F2-S1** | A Diretoria troca a própria senha e cadastra outra pessoa da Diretoria, que entra com a conta dela | I-41 | US-40, US-41 | V6 | Fase 1 |
| **F2-S2** | O feirante imprime o cartaz da banca com QR Code, e quem lê o QR cai na página da banca | I-6 | US-42 | nenhuma | Fase 1 |
| **F2-S3** | O feirante tira a foto do produto e da banca no celular, mesmo com o 4G ruim, e o cliente vê as fotos na vitrine sem a página ficar lenta | I-1, I-2 + **plataforma de arquivos** | US-43, US-44 | V7 | Fase 1 (DF-5) |
| **F2-S4** | O feirante anexa o print do comprovante ao "Informar pagamento", e a Diretoria vê o comprovante na hora de dar a baixa; o comprovante some sozinho depois do prazo | I-4 | US-45, US-46 | V8 | F2-S3 |
| **F2-S5** | A Diretoria coloca a foto do associado, e a carteirinha passa a mostrá-la (também sem internet) | I-3 | US-07 (reativada) | V9 | F2-S3 |
| **F2-S6** | A Diretoria anexa um PDF (ata, regulamento) a um comunicado, e quem pode ler o comunicado baixa o arquivo | I-5 | US-47 | V10 | F2-S3 |
| **F2-S7** | A Diretoria vê, por mês, o previsto, o recebido e o em aberto, e baixa uma planilha para o contador | I-17 (versão simples) | US-50, US-51 | nenhuma | Fase 1 |
| **F2-S8** | O feirante copia um Pix "Copia e Cola" que já vem com o valor do lançamento | I-14 | US-48 | uma pequena (campos da configuração) | Fase 1 |
| **F2-S9** | O cliente abre o link da reserva e vê se ela foi confirmada, sem precisar do WhatsApp | I-8 | US-49 | nenhuma | Fase 1 |
| **F2-S10** | A Diretoria vê quem ainda não leu um comunicado e chama essa pessoa no WhatsApp | I-19 | US-52 | nenhuma | Fase 1 |
| *(opcional)* **F2-S11** | A Diretoria publica a planta da feira, e a vitrine mostra a planta com os setores | I-7 | US-53 | nenhuma | F2-S3 |

**Contagem:** 13 histórias novas (US-40 a US-52), mais a US-07 reativada e a US-53 opcional. A numeração continua a do PRD, que parou na US-39.

### 4.2 Detalhe de cada fatia

Os critérios abaixo são o "pronto quando" de alto nível. O documento de cada fatia os detalha em passos verificáveis, como foi feito de `docs/s1` a `docs/s9`.

#### F2-S1 — Contas da Diretoria
- **Jornada:** a Diretoria entra, troca a própria senha e cadastra outra pessoa da Diretoria (nome, e-mail, senha inicial mostrada uma vez). Essa pessoa entra e é obrigada a trocar a senha. Uma conta pode ser desativada, mas nunca a última ativa.
- **Histórias:** US-40 (trocar a própria senha), US-41 (gerir contas da Diretoria).
- **Migration V6:** nome da pessoa na conta da Diretoria (a tabela `usuario` já tem `perfil`, `deve_trocar_senha`, `ativo` e `versao_token`). [Premissa: o resto já existe]
- **Pronto quando:**
  1. Trocar a senha invalida as sessões antigas daquela conta (`versao_token`), e senha com menos de 10 caracteres é recusada (AR-1).
  2. A conta nova entra e é obrigada a trocar a senha; e-mail repetido é recusado.
  3. Desativar a última conta ativa é recusado; uma conta desativada não entra e perde a sessão na hora.
  4. Toda ação fica na `auditoria` (quem criou, desativou ou trocou a senha de quem), sem a senha.
  5. A variável `FEIRA_DIRETORIA_SENHA` passa a servir só para a primeira conta; o `manual-diretoria.md` e o gate dizem para trocá-la no primeiro acesso.
- **Por que primeiro:** é pequena, fecha um risco de segurança e é útil antes do piloto.

#### F2-S2 — Cartaz da banca com QR Code
- **Jornada:** em "Minha banca", o feirante abre "Cartaz da banca" e imprime (ou salva em PDF pelo próprio navegador) uma folha com o nome da banca, setor, box, o endereço curto e o QR Code que leva a `/bancas/:id`. A Diretoria imprime o cartaz de qualquer banca, ou de todas de uma vez.
- **Histórias:** US-42.
- **Migration:** nenhuma. A página pública `/bancas/:id` já existe e é estável.
- **Embutido:** gerar o QR **no navegador**, numa rota carregada só quando o cartaz é aberto, para não pesar no JS inicial (DF-6). Página de impressão com `@media print`, em preto e branco.
- **Pronto quando:**
  1. O QR impresso, lido por um celular, abre a página da banca.
  2. Banca oculta (suspensa ou fora da tolerância) responde "Banca não encontrada", como hoje (RN-STA-05); o cartaz diz isso em letra pequena.
  3. O JS inicial não cresce (orçamento da S9).
- **Detalhe (2026-12-12):** `docs/f2-s2-cartaz-da-banca.md`, com as escolhas C-1 a C-7 feitas pela opção mais conservadora.

#### F2-S3 — Plataforma de arquivos e fotos de produto e banca (fatia de maior risco)
- **Jornada:** o feirante abre um produto, toca em "Foto", tira a foto ou escolhe da galeria, vê a prévia e salva. Faz o mesmo com a foto da banca. O cliente vê a foto pequena na lista e a maior na página da banca, e a vitrine continua rápida em 4G lento.
- **Histórias:** US-43 (foto do produto), US-44 (foto da banca).
- **Migration V7:** tabela de arquivos (dono, finalidade, tipo, tamanho, SHA-256, conteúdo ou caminho, conforme DF-5) e a referência à foto em `produto` e `banca`.
- **Embutido (vale para as fatias F2-S4 a F2-S6):**
  - Módulo novo `arquivo` no backend, do qual os outros dependem e que não depende de ninguém (teste de arquitetura AR-10 atualizado).
  - **No celular:** a foto é reduzida antes de sair (lado maior 1280 px, JPEG), para gastar pouco 4G. **No servidor:** o arquivo é aberto e **regravado** como JPEG novo, o que apaga dados escondidos (como a localização da foto) e descarta o que não for imagem de verdade. Limite de tamanho no servidor, no proxy e no `nginx`.
  - Entrega das fotos por um endereço próprio (`/api/v1/public/imagens/{id}`), com cache longo e carregamento sob demanda na lista, para manter o LCP ≤ 3 s em Slow 4G.
  - Backup e restauração continuam provados pelo job `operacao` da CI, agora com fotos (DF-5).
  - Envio com rede caindo conforme a DF-7.
- **Pronto quando:**
  1. Foto de 5 MB tirada no celular chega ao servidor com menos de 300 KB, e a foto entregue não tem dados de localização.
  2. Um arquivo que não é imagem (ou uma imagem com extensão trocada) é recusado com mensagem simples.
  3. Com a rede caindo, o envio mostra "Foto não enviada. Tentar de novo" e nunca "salvo" sem confirmação (INV-10).
  4. A vitrine com 50 produtos com foto mantém LCP ≤ 3 s em Slow 4G e o JS inicial no orçamento.
  5. Feirante não troca foto de produto de outra banca (INV-4).
  6. Backup com fotos é restaurado em ambiente limpo e as fotos aparecem.
- **Arquitetura:** é a primeira mudança de plataforma desde o MVP. Muda o ADR-12 e o princípio 4 da Arquitetura ("zero upload"). Ver seção 6.
- **Detalhe (2026-12-12):** `docs/f2-s3-fotos-de-produto-e-banca.md`, com as escolhas C-1 a C-9 feitas pela opção mais conservadora. O critério 4 (LCP com 50 fotos em Slow 4G) fica provado no gate de piloto, no celular real.

#### F2-S4 — Comprovante no "Informar pagamento"
- **Jornada:** ao tocar em "Informar pagamento", o feirante pode anexar o print do comprovante (opcional, DF-9). A Diretoria, ao abrir o lançamento com "pagamento informado", vê o comprovante ampliado antes de dar a baixa. Depois do prazo de guarda, o comprovante é apagado sozinho.
- **Histórias:** US-45 (feirante anexa), US-46 (Diretoria confere).
- **Migration V8:** referência ao comprovante no `lancamento` e índice para a rotina de apagar.
- **Embutido:** rotina diária de apagar comprovantes vencidos (mesmo padrão da anonimização: lotes, idempotente, catch-up ao iniciar, alerta em `verificar-lgpd.sql`).
- **Pronto quando:**
  1. Só o dono do lançamento e a Diretoria veem o comprovante (nunca por endereço público).
  2. O "Informar pagamento" continua funcionando sem anexo e sem rede, como na S7; o WhatsApp continua sendo aberto.
  3. O comprovante some depois do prazo (relógio de teste), e a baixa continua registrada.
  4. O aviso de privacidade diz para que serve e por quanto tempo fica.
- **Detalhe (2026-12-12):** `docs/f2-s4-comprovante-no-informar-pagamento.md`, com as escolhas C-1 a C-9 feitas pela opção mais conservadora. Feita direto na `main`, a pedido do usuário.

#### F2-S5 — Foto na carteirinha (US-07)
- **Jornada:** na ficha do associado, a Diretoria tira ou escolhe a foto (DF-8). A carteirinha do feirante passa a mostrá-la, também sem internet, com "Atualizado em".
- **Histórias:** US-07, reativada como estava no PRD.
- **Pronto quando:**
  1. A foto não aparece em nenhum endereço público nem na vitrine.
  2. Sem rede, a carteirinha mostra a foto guardada no aparelho; ao sair do app, a foto é apagada do aparelho (ADR-6).
  3. Trocar a foto vale na próxima abertura da carteirinha com rede.
- **Detalhe (2026-12-12):** `docs/f2-s5-foto-na-carteirinha.md`, com as escolhas C-1 a C-10 feitas pela opção mais conservadora. Feita direto na `main`, a pedido do usuário.

#### F2-S6 — Documentos no mural
- **Jornada:** ao publicar ou editar um comunicado, a Diretoria anexa um PDF. O feirante (e o visitante, se o comunicado for público) toca em "Baixar documento".
- **Histórias:** US-47.
- **Embutido:** caminho próprio para PDF, que não pode ser "regravado" como a foto: confere o começo do arquivo (`%PDF`), limita o tamanho, entrega sempre como download, com cabeçalho que impede o navegador de executar algo dele (DF-10).
- **Pronto quando:**
  1. O documento de um comunicado interno não é baixado por visitante.
  2. Retirar o comunicado tira o documento na hora.
  3. Arquivo que não é PDF é recusado.
- **Detalhe (2026-12-12):** `docs/f2-s6-documentos-no-mural.md`, com as escolhas C-1 a C-12 feitas pela opção mais conservadora. Feita direto na `main`, a pedido do usuário.

#### F2-S7 — Relatório financeiro simples
- **Jornada:** em Cobrança, a Diretoria abre "Resumo do mês": previsto, recebido, em aberto, recebido por forma de pagamento, inadimplentes e suspensos. Toca em "Baixar planilha" e recebe um CSV que abre no Excel ou no Google Planilhas.
- **Histórias:** US-50 (resumo do mês), US-51 (planilha).
- **Pronto quando:**
  1. Os totais batem com a soma dos lançamentos do mês, incluindo baixas e estornos (teste com dados conhecidos).
  2. O CSV abre com acentos certos no Excel (separador `;`, BOM UTF-8) [Premissa].
  3. O CSV não leva telefone do associado (minimização); leva nome, box, competência, valor, estado, data e forma da baixa.
- **Limite:** sem contabilidade, sem nota fiscal, sem gráfico. Muda a linha "relatórios financeiros" da seção 5 do PRD para "relatórios financeiros **avançados**".
- **Detalhe (2026-12-12):** `docs/f2-s7-relatorio-financeiro-simples.md`, com as escolhas C-1 a C-12 feitas pela opção mais conservadora. Feita direto na `main`, a pedido do usuário.

#### F2-S8 — Pix "Copia e Cola" com valor
- **Jornada:** na tela de mensalidades, além de "Copiar chave Pix", o feirante toca em "Copiar Pix com valor" e cola no app do banco, que já abre com o valor e o identificador do lançamento.
- **Histórias:** US-48.
- **Migration:** campos da configuração exigidos pelo padrão do Pix: **nome do recebedor** e **cidade** (DF-11).
- **Pronto quando:**
  1. O código gerado passa na validação do padrão (CRC) e abre com o valor certo em pelo menos dois apps de banco [Premissa: teste manual no gate].
  2. Sem os campos novos preenchidos, o botão não aparece e o "Copiar chave Pix" da S7 continua.
  3. A baixa continua manual: o sistema não sabe se o Pix foi pago (D2).
- **Limite:** sem banco no meio, sem confirmação automática, sem QR na tela (o feirante paga no próprio celular).
- **Detalhe (2026-12-12):** `docs/f2-s8-pix-copia-e-cola.md`, com as escolhas C-1 a C-12 feitas pela opção mais conservadora. O teste em dois apps de banco (pronto 1) fica no gate de piloto. Feita direto na `main`, a pedido do usuário.

#### F2-S9 — Acompanhamento da reserva pelo cliente
- **Jornada:** a tela de confirmação da reserva passa a mostrar o link `/reserva/CODIGO`. O cliente abre o link depois e vê: pendente, confirmada, recusada, expirada ou concluída, com banca, itens e horário.
- **Histórias:** US-49.
- **Pronto quando:**
  1. A página não mostra nome nem telefone do cliente.
  2. Código inexistente e código adivinhado em sequência caem no limite de requisições (5 por minuto por IP, como a reserva).
  3. Depois da anonimização (30 dias), a página responde "Reserva não encontrada".
  4. A página funciona com a rede ruim (estado guardado com "Atualizado em").
- **Muda:** a premissa PM-11 ("sem página de acompanhamento") e a linha correspondente da seção 5 do PRD. Continua **sem aviso automático** ao cliente (DF-12).
- **Detalhe (2026-12-12):** `docs/f2-s9-acompanhamento-da-reserva.md`, com as escolhas C-1 a C-12 feitas pela opção mais conservadora. O código da reserva continua o de 8 caracteres aleatórios (C-1). Feita direto na `main`, a pedido do usuário.

#### F2-S10 — Painel de leitura dos comunicados
- **Jornada:** ao abrir um comunicado interno, a Diretoria vê "lido por 34 de 50" e a lista de quem ainda não leu, com o botão de WhatsApp de cada um.
- **Histórias:** US-52.
- **Pronto quando:** a contagem bate com `comunicado_leitura`; feirante não vê o painel; o painel diz que "lido" é abrir, não compreender (S8 R-5).
- **Detalhe (2026-12-12):** `docs/f2-s10-painel-de-leitura.md`, com as escolhas C-1 a C-12 feitas pela opção mais conservadora. O botão abre o WhatsApp da Diretoria com a mensagem pronta (link `wa.me`, nada é enviado pelo sistema) e o painel não grava nada. Sem migration. Feita direto na `main`, a pedido do usuário. Com ela, as 10 fatias da Fase 2 estão na `main` (marco M8); falta o gate de piloto.

#### F2-S11 (opcional) — Planta da feira
- **Jornada:** a Diretoria envia a imagem da planta da feira, e a vitrine mostra a planta numa aba "Mapa", com a lista de setores ao lado.
- **Histórias:** US-53.
- **Limite:** imagem estática, sem mapa interativo nem destaque da banca. Só faz sentido se existir uma planta (DF-15).

### 4.3 Migrations, por ordem de chegada (D-1 da Fase 1)

| Chega com | Migration | Conteúdo |
|---|---|---|
| F2-S1 | V6 | Nome da pessoa na conta da Diretoria |
| F2-S3 | V7 | Tabela de arquivos; foto em `produto` e `banca` |
| F2-S4 | V8 | Comprovante em `lancamento`; índice da rotina de apagar |
| F2-S5 | V9 | Foto em `associado` |
| F2-S6 | V10 | Documento em `comunicado` |
| F2-S8 | a seguinte | Nome do recebedor e cidade em `configuracao_associacao` |

Se a ordem das fatias mudar, a numeração segue a nova ordem. Nenhuma migration da Fase 1 muda.

### 4.4 Ordem e paralelismo

```mermaid
flowchart LR
  F1["Fase 1 (S1 a S9)"] --> S1["F2-S1 Contas da Diretoria"]
  F1 --> S2["F2-S2 Cartaz e QR"]
  S1 --> S3["F2-S3 Arquivos e fotos"]
  S3 --> S4["F2-S4 Comprovante"]
  S3 --> S5["F2-S5 Foto na carteirinha"]
  S3 --> S6["F2-S6 Documentos no mural"]
  F1 --> S7["F2-S7 Relatório"]
  F1 --> S8["F2-S8 Pix Copia e Cola"]
  F1 --> S9["F2-S9 Acompanhar reserva"]
  F1 --> S10["F2-S10 Painel de leitura"]
  S3 -.-> S11["F2-S11 Planta (opcional)"]
```

- **Uma pessoa construindo:** F2-S1, S2, S3, S4, S5, S6, S7, S8, S9, S10 (e S11, se aprovada).
- **Por que o envio de arquivos não vem primeiro,** já que o princípio da Fase 1 é "o mais arriscado primeiro": F2-S1 e F2-S2 são pequenas, deixam o piloto mais seguro e útil, e dão tempo para você decidir a DF-5 sem travar ninguém. Se preferir o risco primeiro, a ordem vira S3, S1, S2 e o resto igual (DF-3).
- **Em paralelo:** S7, S8, S9 e S10 não dependem de nada da Fase 2 e podem entrar em qualquer ponto, inclusive em outra conversa, desde que as migrations sigam a ordem de chegada.

### 4.5 Marcos

| Marco | Depois de | O que se pode mostrar |
|---|---|---|
| M5 | F2-S2 | Diretoria com contas próprias e bancas com cartaz: pronto para o piloto, se ele ainda não tiver começado |
| M6 | F2-S3 | Vitrine com fotos |
| M7 | F2-S6 | Todos os usos de arquivo do PRD entregues (fotos, comprovante, carteirinha, documentos) |
| M8 | F2-S10 | Fase 2 completa |

---

## 5. O que fica para a Fase 3 ou depois [Proposta]

| Itens | Por que não agora | O que destravaria |
|---|---|---|
| Pix dinâmico, PSP, conciliação (I-15); cobrança automática e régua (I-16) | Contrato e custo por transação; a associação precisa escolher banco | Decisão da associação sobre banco e custo |
| Notificações push, SMS, e-mail, WhatsApp oficial (I-9, I-39); recuperação de PIN por SMS (I-36) | Plataforma nova; SMS e WhatsApp oficial têm custo por mensagem. Push no iPhone só funciona com o app instalado | Piloto mostrar que reservas se perdem por falta de aviso (ver risco R-F2-3) |
| Conta de cliente, favoritos, avaliações (I-12); fiado (I-26); fidelidade (I-31) | Muda o modelo de privacidade (RM-5) | Sua resposta à RM-5 e aceite da associação |
| Estoque, quantidade, preço calculado (I-10); carrinho (I-11); PDV (I-25); reposição (I-27) | Muda a regra "disponibilidade binária" e o "preço informativo" (PM-7) | Pedido dos feirantes no piloto |
| Presença (I-28); ocorrências (I-29) | Perguntas abertas RM-3 e RM-4 | Suas respostas. Viram fatias da Fase 2 se você as definir agora (DF-15) |
| Segmentação, agendamento, fixar, ciência, enquete, texto formatado (I-20 a I-23) | Regras novas e, no texto formatado, risco de segurança | Uso real dos comunicados |
| Ajustes de tela dos comunicados (I-24) | Pequenos; entram como ajuste quando aparecer a necessidade | Piloto |
| Background Sync, offline completo, aplicativo nativo (I-38) | Suporte desigual e custo de loja | Piloto mostrar perda de ações com app fechado (S9 R-7) |
| Recibo, juros, multa, desconto, parcelamento (I-18) | Regras que a associação não definiu | Regimento da associação |
| Importação de associados (I-32) | Q-1 respondida: a carga é um a um | Associação crescer muito |
| Rodízio de boxes, autocadastro, compras coletivas, entrega, CPF ou login social, multiassociação, alta disponibilidade (I-13, I-30, I-33 a I-35, I-37, I-40) | Mudam o negócio ou a infraestrutura | Pedido explícito |

---

## 6. Impacto na arquitetura

| Assunto | Hoje (Fase 1) | Com a Fase 2 |
|---|---|---|
| Princípio 4 e ADR-12 ("zero upload") | Sem upload, backup só do banco | **Substituído** por um ADR novo (ADR-16, "arquivos pequenos, regravados no servidor"), com a escolha da DF-5 |
| INV-5 ("sem CPF e sem upload") | Invariante da iniciativa | Vira "sem CPF; arquivos só nas finalidades aprovadas (foto de produto, banca e associado, comprovante, documento do mural), com tamanho e tipo limitados" |
| Módulos | 8 módulos, sem ciclos | Módulo `arquivo`; `feirante`, `associacao`, `cobranca` e `comunicado` dependem dele |
| Proxy e `nginx` | Corpo de requisição no padrão (1 MB no `nginx`) | Limite explícito por rota de envio (fotos já reduzidas no celular; PDF até o limite da DF-10) |
| CSP | `img-src 'self' data:` | Continua igual: fotos vêm da mesma origem. Adiciona `blob:` só se a prévia da foto precisar |
| LGPD (Arquitetura 4.6) | Sem foto, sem arquivo | Foto do associado é dado pessoal; comprovante pode ter dados bancários de quem pagou. Cada um com finalidade, quem vê e prazo (DF-8, DF-9) |
| Backup (`deploy/scripts`) | `pg_dump` diário, 14 dias | Depende da DF-5. Com arquivos no banco, nada muda nos scripts, só cresce o tamanho |
| Rotinas | Expiração, inadimplência, anonimização | Mais uma: apagar comprovantes vencidos (F2-S4) |
| Contas da Diretoria (AR-2) | Uma conta, por variável de ambiente | Várias contas; a variável só cria a primeira |
| Fila de escrita (ADR-7) | 4 tipos de ação, JSON | Sem mudança se a DF-7 for "fotos fora da fila" |

---

## 7. Decisões que são suas

Ordenadas pelo que travam. **Decididas em 2026-12-11: todas conforme a recomendação** (registro no PRD, decisão D8). Presença e ocorrências (RM-3, RM-4) continuam sem resposta e, por isso, fora da Fase 2 (DF-15).

| # | Decisão | Minha recomendação | Trava |
|---|---|---|---|
| **DF-1** | **RM-6:** começar a Fase 2 antes do piloto | **Já decidido por você (12/12):** começar agora. Recomendo rodar o gate de piloto em paralelo, assim que F2-S1 e F2-S2 estiverem na `main`, porque o piloto é o que vai dizer se as fatias de F2-S7 em diante são as certas | Nada |
| **DF-2** | **RM-2:** o que é Fase 2 e o que é Fase 3 | **Fase 2 = F2-S1 a F2-S10** (seção 4); **Fase 3+ = seção 5**; F2-S11 só se houver planta | Tudo |
| **DF-3** | **RM-1** e ordem: prioridade entre as três frentes do roadmap | **Frente 3 (associação) e frente 1 (vitrine) na Fase 2; frente 2 (gestão da banca) na Fase 3**, porque depende de estoque e conta de cliente. Ordem da seção 4.4 | Ordem |
| **DF-4** | Contas da Diretoria (achado I-41) entram na Fase 2 | **Sim, como primeira fatia.** Senha única dividida e guardada no servidor é o maior risco de segurança que sobrou | F2-S1 |
| **DF-5** | **Onde guardar os arquivos:** (a) no próprio PostgreSQL; (b) numa pasta do servidor (volume do Docker); (c) num serviço de armazenamento externo (tipo S3) | **(a) no PostgreSQL**, em tabela própria. O backup, a restauração e a verificação já provados na S9 continuam valendo sem mudança. Conta: 200 bancas com 30 fotos de ~80 KB dão ~500 MB, e 14 dias de backup dão ~7 GB, aceitável num servidor pequeno. Revemos se passar de 2 GB. (b) obriga a mudar backup e restauração e a manter banco e pasta coerentes; (c) traz conta, custo e um segredo a mais | F2-S3 |
| **DF-6** | Como gerar o QR Code | **Biblioteca pequena de QR no navegador**, só na rota do cartaz (não entra no JS inicial). Gerar no servidor traria uma dependência Java maior para a mesma coisa | F2-S2 |
| **DF-7** | Foto com a rede caindo | **Fora da fila de escrita:** a foto só sobe com conexão, mostra "Foto não enviada. Tentar de novo" e não fica guardada no celular. Guardar fotos na fila encheria o armazenamento do aparelho e misturaria arquivos grandes com ações pequenas. O texto do produto continua indo pela fila | F2-S3 |
| **DF-8** | Foto da carteirinha: quem coloca | **Só a Diretoria**, no cadastro ou na ficha, porque a carteirinha serve para identificar a pessoa na feira. O feirante não troca a própria foto. A foto nunca é pública e a Diretoria pode removê-la a qualquer momento (o sistema não tem desligamento de associado) | F2-S5 |
| **DF-9** | Comprovante: obrigatório? formato? por quanto tempo fica? | **Opcional; só imagem (o print); apagado 90 dias depois da baixa ou do cancelamento.** PDF de comprovante entra depois da F2-S6, se fizer falta. 90 dias cobre uma contestação sem guardar dado bancário de terceiros por anos | F2-S4 |
| **DF-10** | Documentos no mural: formato, tamanho, antivírus | **Só PDF, até 5 MB, só a Diretoria envia, sempre como download, sem antivírus no servidor.** Um antivírus (ClamAV) pede ~1 GB de memória a mais; o risco cai porque só a Diretoria envia e o arquivo nunca abre dentro do app | F2-S6 |
| **DF-11** | Pix Copia e Cola com valor | **Sim**, com dois campos novos na configuração (nome do recebedor e cidade, exigidos pelo padrão do Pix). Continua sem banco no meio e com baixa manual | F2-S8 |
| **DF-12** | Página de acompanhamento da reserva | **Sim, por código, sem nome nem telefone, até a anonimização.** Continua sem aviso automático. Muda a PM-11 | F2-S9 |
| **DF-13** | Relatório: conteúdo e formato | **Resumo do mês na tela e CSV**, sem gráfico, sem contabilidade. Sem telefone no CSV | F2-S7 |
| **DF-14** | Notificação automática (push) na Fase 2 | ~~**Não.** Fica para a Fase 3.~~ **Revertida (dono, 17/12/2026):** só o **aviso de reserva nova ao feirante** (Web Push, custo zero) entra, mais som e vibração com o app aberto. Cliente, Diretoria, SMS e WhatsApp oficial continuam fora. Ver `docs/plano-aviso-no-celular.md` | Aviso no celular |
| **DF-15** | Presença (RM-3), ocorrências (RM-4) e planta da feira | **Fora da Fase 2**, a menos que você responda RM-3 e RM-4 agora; aí viram fatias depois da F2-S10. A planta (F2-S11) só se a associação tiver o desenho | Nada |
| **DF-16** | **RM-5:** conta de cliente é aceitável para a associação? | **Ainda não.** Fica para a Fase 3, depois de ouvir a associação no piloto. **Nota (19/12/2026):** entrou só a lista "Minhas reservas" guardada no próprio celular do cliente, sem conta e sem dado novo no servidor (`docs/plano-historico-do-cliente.md`); a conta continua para depois | Nada |
| **DF-17** | Mecânica: documento por fatia e tickets | **Sim:** um documento por fatia (`docs/f2-sN-*.md`), revisado antes do código, e, com este plano aprovado, a iniciativa "Fase 2" em `_bmad-output/` com as fatias como épicos, como na Fase 1 (D-5) | F2-S1 |

---

## 8. Mudanças nos documentos aprovados (**feitas** em 2026-12-11, depois do seu sim)

| Documento | Mudança |
|---|---|
| `docs/prd.md` | Versão 2.0: seção nova "Fase 2" com as histórias US-40 a US-52 (e US-07 reativada) e critérios Dado/Quando/Então; RN novas para arquivos (tamanho, tipo, quem vê, prazo); D2, D7, RN-VIT-08, RN-MEN-08 e PM-11 atualizadas; seção 5 dividida entre "entrou na Fase 2" e "Fase 3+" |
| `docs/architecture.md` | ADR-16 (arquivos) no lugar do ADR-12; módulo `arquivo` em 1.3 e 1.4; tabelas novas em 3.2; nova rotina em 3.3; LGPD (4.6) com foto e comprovante; contas da Diretoria em 4.2 e AR-2 |
| `docs/po-execution-plan.md` | Não muda (é o plano da Fase 1). Este arquivo passa a ser o plano da Fase 2 |
| `docs/roadmap-fases.md` | Os itens aprovados saem de "Sugestão" e apontam para este plano. **Já ajustado neste PR:** estado da S9 na `main` e ponteiro para este plano |
| `_bmad-output/` | Iniciativa "Fase 2" com os épicos, só com a DF-17 aprovada |
| `docs/gate-de-piloto.md` e `docs/manual-diretoria.md` | Troca de senha da Diretoria (depois da F2-S1); cartaz (depois da F2-S2) |

---

## 9. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-F2-1 | **Construir sem o piloto:** o piloto pode mostrar outras prioridades | Fatias pequenas e independentes; as que mudam o modelo de privacidade ficaram de fora; gate em paralelo (DF-1) |
| R-F2-2 | **Fotos deixam a vitrine lenta em 4G** | Redução no celular, regravação no servidor, carregamento sob demanda, LCP medido na CI (já existe a etapa da S3) |
| R-F2-3 | **O feirante não vê reserva nova sem abrir o app** (não há aviso, nem hoje) | **Mitigado (DF-14 revertida):** o feirante recebe aviso no celular e som com o app aberto. Medir no piloto quantas reservas ainda expiram sem resposta |
| R-F2-4 | **Arquivo malicioso** | Foto sempre regravada no servidor; PDF só da Diretoria, sempre como download; tipo conferido pelo conteúdo, não pela extensão |
| R-F2-5 | **Banco cresce com as fotos** | Limites por finalidade (1 foto por produto, 1 por banca); medida do tamanho no `verificar.sh`; revisão da DF-5 acima de 2 GB |
| R-F2-6 | **Comprovante guarda dado bancário de terceiros** | Opcional, prazo de 90 dias, só dono e Diretoria veem, rotina com alerta (DF-9) |
| R-F2-7 | **Pix Copia e Cola com nome ou cidade errados** é recusado pelo banco | Teste manual em dois bancos no gate; botão só aparece com a configuração completa |

---

## 10. Próximos passos

1. ~~**Você revisa este plano**~~ **Aprovado em 2026-12-11.**
2. ~~Com o seu sim, eu atualizo o PRD e a Arquitetura (seção 8) e crio a iniciativa da Fase 2 em `_bmad-output/`.~~ **Feito:** PRD v2.0, Arquitetura v2.0, roadmap v1.9 e `_bmad-output/initiative-sistema-feirante-fase-2/`.
3. Escrevo o documento detalhado da **F2-S1** (`docs/f2-s1-contas-da-diretoria.md`) para a sua revisão. O código da F2-S1 só começa depois disso.
4. Em paralelo, se quiser, o gate de piloto segue pelo roteiro de `docs/gate-de-piloto.md`.

Nenhum código de funcionalidade foi escrito. O código da F2-S1 começa só depois da aprovação de `docs/f2-s1-contas-da-diretoria.md`.
