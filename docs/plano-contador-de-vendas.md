# Plano do Contador de Vendas por Produto — Sistema da Associação de Feirantes

| Campo | Valor |
|---|---|
| Versão | 1.0 (**aprovado** em 2026-12-14, 01:23, horário de Brasília: "Seguir as recomendações", com as recomendações de DC-1 a DC-8). Versão 0.1 (2026-12-12): proposta para revisão. **Nada é construído** antes do teste com feirantes no piloto (DC-1) |
| Data | 2026-12-12 (revisto em 2026-12-14 sobre a `main` em `d30bb31`) |
| Pedido | O usuário pediu, em 2026-12-12, para **planejar** a ideia do contador: cada produto escolhe como é vendido (por unidade, por partes de um inteiro ou a granel), o contador é opcional, o feirante abre o dia com o que trouxe, toca "-1" a cada venda, a vitrine mostra quanto resta e o produto esgota sozinho |
| Fontes lidas | `AGENTS.md`, `docs/prd.md` v2.0 (D6 a D8, RN-VIT-03 e 04, RN-RES-02, 03, 06 e 09, PM-7, PM-9, seção 5), `docs/fase-2-plano.md` v1.1 (seções 2.5, 3, 5, DF-3), `docs/roadmap-fases.md` v1.10 (frente 2, seção 5), `docs/s3-banca-e-vitrine.md`, `docs/s4-reserva.md`, `docs/s5-expiracao-anonimizacao.md`, `docs/s9-pendencias-e-operacao.md` (seção 6), `docs/architecture.md` (5.2 a 5.4, ADR-5, ADR-7), `docs/gate-de-piloto.md` |
| Código lido | `main` em `7c2b5ad`: `V2__catalogo.sql` (tabela `produto`), `V3__reservas.sql` (`reserva_item.quantidade` em texto), `V7` (foto do produto), `ProdutoController`, `EstadoReserva`, `AcaoDoFeirante`, `CabecalhosPublicosConfig` (vitrine com `max-age=60`), `fila-de-envio.ts`. **Revisto em 2026-12-14** sobre a `main` em `d30bb31`: `V12` a `V15` (feira itinerante: lugares, dias da banca, lugar da reserva), `V18` (Pix da banca), `V19` (preço e quantidade em número), `docs/plano-feira-itinerante.md` e `docs/pix-da-banca.md` (seção 11) |
| Natureza | Descoberta (PM), impacto na arquitetura e fatiamento (PO) num documento só, como o plano da Fase 2. **Nenhum código foi escrito.** O único documento aprovado alterado junto com este plano é o `docs/gate-de-piloto.md`, que ganhou o roteiro do teste da seção 10 (DC-1). A seção 9 lista o que precisaria mudar nos outros quando a CV-S1 for aprovada |
| Convenção | **[Hoje]** = já está na `main` · **[Proposta]** = o que o plano faz · **[Premissa]** = escolha de mecânica, a confirmar no documento de cada fatia · **DC-n** = decisão sua (todas aprovadas em 2026-12-14 conforme a recomendação) |

> `AGENTS.md` (seção 5): "Não antecipar funcionalidades de fases futuras sem solicitação explícita." O pedido para **planejar** existe. Construir é outro pedido: só depois de você aprovar este plano e o documento detalhado de cada fatia.

---

## 1. Resumo

- **O problema:** a feira tem produtos que se contam (pastel, brinquedo, pote de doce, fatia de bolo) e produtos que não se contam (fruta, verdura, queijo a peso). Hoje todos têm só "disponível" ou "indisponível", marcado à mão. O cliente pode ir até a banca e não achar o que viu na vitrine, e o feirante não sabe, no fim do dia, quanto vendeu de cada coisa.
- **A proposta:** cada produto escolhe **como é vendido**: por unidade, por partes de um inteiro, ou sem contador (granel e quem não quiser contar). Para quem conta, o feirante **abre o dia** dizendo quanto trouxe, toca **"-1"** a cada venda, e o app mostra **quanto resta**. Na última unidade o produto aparece como **esgotado** sozinho. No fim do dia ele vê um **resumo** do que vendeu e do que sobrou.
- **O que não é:** não é caixa, não guarda quem comprou e não mexe na cobrança da associação. O contador **não depende do preço**: conta quantidades, com ou sem preço em número no produto.
- **Fatias:** **3 fatias** (CV-S1 a CV-S3) e **1 opcional** (CV-S4, a reserva separando unidades), para depois do piloto.
- **Choque com o que foi aprovado:** o PRD (seção 5.2) e a DF-3 deixaram "estoque e quantidades" e a gestão da banca para a Fase 3, esperando o pedido dos feirantes no piloto. Por isso a **DC-1** é "testar antes de construir".
- **Decisões:** as 8 da seção 8 foram **aprovadas em 2026-12-14** conforme a recomendação. A DC-3 ficou restrita ao contador, porque o preço em número já entrou na `main` por outro pedido seu, também de 14/12 (seção 8).
- **O que mudou na `main` desde a versão 0.1:** a feira agora é itinerante (cada dia da semana num lugar, cada banca em certos dias) e o produto pode ter preço em número com unidade, com soma na reserva. O plano foi ajustado nas seções 2, 4, 5, 6, 7 e 8.

---

## 2. O que existe hoje e onde a ideia encosta

| Assunto | [Hoje] | Onde está |
|---|---|---|
| Disponibilidade | Binária, alternada em 1 toque, valor absoluto (`PUT .../disponibilidade {disponivel}`), passa pela fila offline | RN-VIT-03, US-28, S3 seção 5 |
| Preço | **Desde 14/12:** preço em número opcional com **unidade** (quilo, unidade, maço, dúzia, bandeja, pacote ou litro), mais o texto livre de antes ("3 por R$ 10") | PM-7 (nota de 14/12), `V19`, `docs/pix-da-banca.md` 11 |
| Reserva | Por banca, itens só entre produtos disponíveis. **Desde 14/12:** produto com preço pede a quantidade **em número** na unidade dele e a reserva mostra a soma; produto sem preço continua com quantidade em texto livre ("2 fatias", "bolo inteiro") | RN-RES-02, PM-9 (nota de 14/12), `reserva_item.quantidade_numero` |
| Dia de feira | **Feira itinerante (13/12):** cada dia da semana tem um lugar; cada banca vai em certos dias (marcados pela Diretoria) e pode faltar numa data; a reserva vai para a próxima data em que a banca está na feira; no fechamento, pendente vira expirada e confirmada vira encerrada | RN-RES-03, RN-RES-06, `V12` a `V15`, `docs/plano-feira-itinerante.md` |
| Fila offline | 4 tipos de ação, FIFO por aparelho, 5 tentativas em mais de 10 min, 4xx falha na hora, nunca "salvo" antes do servidor, **só envia com o app aberto** | Arquitetura 5.3, S9 6.1 |
| Repetir sem duplicar | Tudo idempotente "por desenho" (valor absoluto ou máquina de estados); `Idempotency-Key` só na reserva pública | Arquitetura 5.4, ADR-5 |
| Vitrine | Leituras públicas com `Cache-Control: public, max-age=60` e cache no aparelho com "Atualizado em" | Arquitetura 5.2, `CabecalhosPublicosConfig` |
| Fora do escopo | "Controle de estoque, quantidades, preços dinâmicos" continua fora; PDV (I-25) e reposição (I-27) na Fase 3 | PRD 5.2, Fase 2 seção 5, DF-3 |

O ponto mais delicado é a fila: **"-1" não é um valor absoluto.** Se o app reenviar o mesmo "-1" porque a resposta se perdeu no 4G, ou se dois aparelhos venderem ao mesmo tempo sem sinal, a conta pode sair errada. A seção 5 resolve isso.

---

## 3. O que muda para cada pessoa [Proposta]

### 3.1 Feirante
1. **No cadastro do produto**, escolhe "Como você vende?":
   - **Sem contador** (padrão, como hoje): fruta, verdura, queijo a peso, ou quem não quer contar.
   - **Por unidade:** pastel, brinquedo, pote de doce, sabonete.
   - **Por partes de um inteiro:** bolo em fatias, pizza em pedaços, torta. Informa quantas partes um inteiro rende (ex.: 12) e o nome da parte (ex.: "fatia").
2. **Abrir o dia:** na lista "Meus produtos", cada produto com contador mostra "Abrir o dia". Ele digita quanto trouxe ("40 pastéis" ou "2 bolos"). O app sugere o número do último dia, para ser um toque só quando a quantidade se repete.
3. **Vender:** um botão grande **"-1"** em cada produto contado. Ao tocar, aparece por alguns segundos "Vendeu 1 fatia de Bolo de cenoura. **Desfazer**". Bolo também tem "-1 bolo" (as 12 fatias de uma vez), enquanto restar pelo menos um inteiro.
4. **Esgotou:** na última unidade o produto mostra "Esgotado" e some como reservável. Se ainda tiver produto (contou errado), toca "Corrigir quanto trouxe".
5. **Fechar o dia:** depois do fechamento da feira, vê "Hoje: vendeu 38 de 40 pastéis, sobraram 2; vendeu 22 de 24 fatias de bolo".
6. **Sem sinal:** tudo isso funciona sem internet, com o selo "Pendente de envio" de sempre, e vai para o servidor quando a rede volta (seção 5).

### 3.2 Cliente
- Vê **"Restam 3"** no produto quando sobra pouco (DC-6) e **"Esgotado"** quando acaba, sem o feirante precisar lembrar de marcar.
- Não consegue reservar produto esgotado (mesma regra de hoje para "indisponível").
- Nada mais muda: continua anônimo, a reserva continua igual (DC-2).

### 3.3 Diretoria
- **Nada muda** (DC-7). As vendas são do negócio do feirante, não da associação. A Diretoria não vê contagens nem resumos.

---

## 4. Os três modos de venda [Proposta]

| Modo | Exemplos | Abrir o dia | Cada venda | O que o cliente vê |
|---|---|---|---|---|
| **Sem contador** (padrão) | Frutas, verduras, queijo a peso, quem não quer contar | Não existe | Não existe | "Disponível" ou "Indisponível", marcado à mão, como hoje |
| **Por unidade** | Pastel, brinquedo, pote de doce | "Trouxe 40" | "-1" | "Disponível", "Restam 3" ou "Esgotado" |
| **Por partes** | Bolo em fatias, pizza, torta | "Trouxe 2 bolos" = 24 fatias | "-1 fatia" ou "-1 bolo" | "Restam 4 fatias" ou "Esgotado" |

**Regras comuns:**
- **[Premissa]** O contador guarda tudo na **menor unidade**: no bolo, fatias. "Restam 14 fatias" aparece para o feirante como "14 fatias (1 bolo e 2 fatias)".
- **[Premissa]** O "disponível/indisponível" manual **continua valendo por cima** do contador: o feirante pode esconder um produto que ainda tem saldo (ex.: guardou para uma encomenda). Esgotar pelo contador **não grava** `disponivel = false`; é calculado. Assim, no dia seguinte, ao abrir o dia, o produto volta sozinho.
- **[Proposta, DC-8]** Produto com contador **sem o dia aberto** funciona como hoje (só o botão manual). Se o feirante esquecer de abrir o dia, nada some da vitrine.
- **[Premissa]** Trocar o modo no meio do dia é permitido; as vendas já registradas continuam no resumo.
- **[Premissa]** Limites: até 999 unidades por dia; partes por inteiro de 2 a 64; nome da parte até 20 letras ("fatia", "pedaço", "porção").
- **[Premissa, revista em 14/12] Contador e unidade do preço:** desde a `V19`, o produto com preço em número tem uma unidade. O contador só é oferecido quando a unidade se conta (unidade, maço, dúzia, bandeja, pacote) ou quando o produto não tem preço em número. Produto vendido por **quilo ou litro** fica sempre "sem contador", porque contar peso na feira dá trabalho demais. No modo por partes, o preço em número, se houver, é o da parte ("R$ 8,00 a unidade" = a fatia), e o contador conta partes.
- **[Premissa, revista em 14/12] Dia de feira itinerante:** o contador vale por **data**. "Abrir o dia" só aparece nas datas em que a banca está na feira (dia da semana marcado pela Diretoria, sem falta marcada e sem feira cancelada), e o "Restam N" só aparece na vitrine dessa data. Para datas futuras, a vitrine mostra a disponibilidade de sempre.

---

## 5. Offline e dois aparelhos (o ponto de maior risco)

### 5.1 O problema
- Hoje a fila só tem ações que podem ser repetidas sem estragar nada (valor absoluto ou máquina de estados, Arquitetura 5.4). "-1" repetido vira "-2".
- O feirante e um ajudante podem usar **dois celulares** na mesma conta, os dois sem sinal, vendendo do mesmo bolo.
- A fila **só envia com o app aberto** (ADR-7). Uma venda feita sem sinal pode chegar ao servidor minutos ou horas depois, até depois do fechamento.

### 5.2 A solução proposta [Proposta, DC-5]
Cada toque em "-1" vira um **registro de venda** com um **identificador criado no próprio celular** (UUID), gravado na fila como as outras ações.

| Situação | O que acontece |
|---|---|
| Resposta perdida no 4G, a fila reenvia | Mesmo identificador: o servidor reconhece e responde 200 sem contar de novo. É idempotente por desenho, como o resto (ADR-5 continua valendo: não precisa de cabeçalho `Idempotency-Key`) |
| Dois celulares vendem sem sinal | Cada venda tem seu identificador. Quando os dois sincronizam, o servidor **soma todas**. A ordem não importa |
| Desfazer | Outro registro, "desfeita", que aponta para o identificador da venda. Também pode ser repetido sem efeito |
| "Abrir o dia" e "Corrigir quanto trouxe" | Valor **absoluto** por produto e dia ("trouxe 40"), como a disponibilidade hoje. O último valor vale |
| Venda chega depois do fechamento | O registro leva o **dia de feira** em que foi feito; o servidor guarda no dia certo e o resumo daquele dia se ajusta |
| A soma passa do que ele disse que trouxe | **Nunca recusar uma venda real.** O servidor aceita, o saldo aparece como "0" e o app avisa: "Você registrou 2 vendas a mais do que trouxe. Corrija quanto trouxe." |

**Saldo = quanto trouxe − soma das vendas não desfeitas**, sempre calculado no servidor.

**Por que não "restam N" absoluto:** se cada celular mandasse "restam 10", o último a sincronizar apagaria as vendas do outro. Registros somados não perdem nada.

### 5.3 O que cada celular mostra
- O saldo que o celular conhece (o último lido do servidor) **menos** as vendas dele que ainda estão na fila, com o selo "Pendente de envio". Nunca "salvo" antes do servidor (Arquitetura 5.3, regra 5).
- Ao voltar a rede, a fila envia e o app relê o saldo do servidor, que já inclui as vendas do outro celular.
- **Limite honesto:** com os dois celulares sem sinal, cada um vê só as próprias vendas. Pode vender a última fatia duas vezes. O aviso da tabela acima cobre esse caso. Para o cliente, a vitrine só muda quando algum celular sincroniza.

### 5.4 Prova
O harness de rede intermitente da S9 (`fila-resiliencia.spec.ts`, 20 sementes, relógio falso) ganha o novo tipo, com a semântica real: **0 vendas duplicadas, 0 vendas perdidas**, inclusive com **dois aparelhos** intercalando vendas sem sinal. Meta igual à da S9: ≥ 99% das ações concluem depois de reconectar.

---

## 6. Reservas [Proposta, DC-2]

**Na primeira versão, a reserva não separa unidades.** O contador e a reserva ficam independentes:
- A reserva continua como está na `main`: quantidade **em número** para produto com preço em número (desde 14/12) e em **texto livre** para os outros ("2 fatias", "bolo inteiro"). O contador não lê nenhuma das duas.
- O cliente **não consegue reservar** produto esgotado (mesmo código de hoje, `PRODUTO_INDISPONIVEL`).
- Na tela da reserva, o feirante vê ao lado de cada item contado quanto resta ("Bolo de cenoura: 2 fatias · restam 5"), para decidir se confirma.
- Quando o cliente retira, o feirante toca "-1" como em qualquer venda.

**Por que não separar já:** separar exige devolver unidades em quatro saídas (recusa, expiração, encerramento, concluída), decidir o que fazer com reserva de quem não aparece e tratar os itens que ainda chegam em texto livre. É a parte mais cara e o piloto ainda não disse se faz falta. Fica como **CV-S4, opcional** (seção 7). **Revisto em 14/12:** a quantidade em número da `V19` deixa a CV-S4 mais barata para produtos com preço, mas não muda a recomendação.

---

## 7. Fatias verticais [Proposta]

| Fatia | Entrega | Histórias novas (a criar no PRD) | Migration | Depende de |
|---|---|---|---|---|
| **CV-S1** | Contador **por unidade**, de ponta a ponta e **offline**: modo no produto, abrir o dia, "-1", desfazer, corrigir, esgotado calculado, "Restam N" na vitrine, reserva bloqueada quando esgota | US-54 Escolher como o produto é vendido · US-55 Abrir o dia · US-56 Registrar venda com um toque · US-57 Ver quanto resta na vitrine | V20 | Fase 2, feira itinerante e Pix da banca na `main`; teste do piloto (DC-1) |
| **CV-S2** | Contador **por partes**: partes por inteiro e nome da parte, "Trouxe 2 bolos", "-1 fatia" e "-1 bolo", "14 fatias (1 bolo e 2 fatias)" | US-54 (ampliada) | V21 (ou junto da V20, se a CV-S2 vier logo depois) | CV-S1 |
| **CV-S3** | **Fechamento do dia**: resumo por produto (trouxe, vendeu, sobrou, vendas a mais), lista dos últimos dias de feira | US-58 Ver o resumo do dia | nenhuma | CV-S1 |
| *CV-S4 (opcional)* | *Reserva separa unidades: quantidade em número para produto contado, confirmar separa, recusar/expirar/encerrar devolve, concluir vira venda* | *US-59* | *V22* | *CV-S1 e o resultado do piloto* |

Os números das migrations seguem a ordem de chegada: a `main` está na `V19` em 14/12. Se outra fatia chegar antes, a numeração anda junto.

**Por que a CV-S1 já inclui o offline:** é a parte mais arriscada, e o princípio da Fase 1 é "o mais arriscado primeiro". Um contador que só funciona com sinal não serve na feira (AGENTS.md, seção 3).

**Pronto quando (CV-S1):**
1. Um produto "por unidade" aberto com 5 mostra "Restam 5" na vitrine; depois de 5 toques em "-1", mostra "Esgotado" e não aparece para reserva.
2. Com a rede desligada, 3 toques mostram "Restam 2" com "Pendente de envio"; ao religar, viram "Enviado" e a vitrine mostra o mesmo número.
3. A mesma venda reenviada 3 vezes conta uma vez só. Dois aparelhos sem sinal vendendo do mesmo produto somam certo ao religar.
4. "Desfazer" devolve a unidade, também sem sinal.
5. Produto "sem contador" e produto contado sem o dia aberto se comportam exatamente como hoje.
6. Sair do app com vendas na fila pergunta antes, como já acontece (S3, critério 5).

### 7.1 O que muda no banco (V20, proposta)

| Tabela | Mudança |
|---|---|
| `produto` | `modo_venda varchar(12) NOT NULL DEFAULT 'SEM_CONTADOR'` com `CHECK IN ('SEM_CONTADOR', 'UNIDADE', 'PARTES')` e um `CHECK` que impede contador com unidade `KG` ou `LITRO` (seção 4). Na CV-S2: `partes_por_inteiro smallint` (2 a 64) e `nome_da_parte varchar(20)`, obrigatórios só no modo `PARTES` (`CHECK`) |
| `contagem_do_dia` (nova) | `produto_id` FK · `dia_feira date` · `trouxe integer` (0 a 999 na menor unidade) · `atualizado_em`. Chave `(produto_id, dia_feira)` |
| `venda_contada` (nova) | `id uuid` PK, **gerado no celular** · `produto_id` FK · `dia_feira date` · `quantidade smallint` (> 0, na menor unidade) · `registrada_em` (hora do celular) · `recebida_em` (hora do servidor) · `desfeita_em` null. Índice `(produto_id, dia_feira)` |

- Nenhuma tabela existente perde coluna; todo produto atual fica "sem contador" e continua igual.
- **[Premissa]** Não há dado pessoal nessas tabelas (nada do cliente). **[Premissa]** Guardar 13 meses e apagar o que for mais velho na rotina diária que já existe, para permitir comparar com o mesmo mês do ano anterior sem crescer para sempre.

### 7.2 Contratos de API (prefixo `/api/v1`, esboço)

| Rota | Corpo | Resposta | Fila? |
|---|---|---|---|
| `PUT /feirante/produtos/{id}` | Ganha `modoVenda` (e, na CV-S2, `partesPorInteiro`, `nomeDaParte`) | 200 produto | Não (cadastro é online, S3 P-5) |
| `PUT /feirante/produtos/{id}/contagens/{dia}` | `{trouxe}` | 200 `{trouxe, vendidas, restam}`. Valor absoluto | Sim |
| `PUT /feirante/vendas/{uuid}` | `{produtoId, diaFeira, quantidade, registradaEm}` | 201 na primeira vez, 200 ao repetir; 409 se o mesmo `uuid` vier com corpo diferente | Sim |
| `PUT /feirante/vendas/{uuid}/desfeita` | | 200, repetir não muda | Sim |
| `GET /feirante/contagens?dia=` | | 200 lista `{produtoId, trouxe, vendidas, restam, vendasAMais}` | Leitura com cache no aparelho |
| `GET /public/bancas/{id}`, `GET /public/produtos` | | Cada produto ganha `restam` (só quando ≤ limite da DC-6) e `disponivel` passa a ser **calculado** (manual **e**, se contado e aberto, `restam > 0`) | — |

- Produto de outra banca continua respondendo 404 (S3).
- **[Premissa]** O servidor recusa com 4xx (vira "Falhou" na hora, com motivo) só o que não é venda real: produto de outra banca, produto removido, quantidade fora do limite, data em que a banca não estava na feira, dia de feira com mais de 7 dias. **Nunca** recusa porque o saldo acabou.

### 7.3 Telas (esboço)
- **T-F6 Produto:** campo "Como você vende?" com as três opções em botões grandes e uma frase de exemplo em cada.
- **T-F5 Meus produtos:** produto contado ganha "Restam 14" e o botão "-1" (≥ 48 px, na metade inferior do cartão). Sem dia aberto, "Abrir o dia" no lugar. **[Premissa]** Sem aba nova na barra inferior, que já está cheia; o piloto diz se precisa de uma tela "Vender" só com os produtos contados.
- **Aviso de desfazer:** faixa de 5 s acima da barra inferior.
- **T-C1 e T-C2 (vitrine):** selo "Restam 3" ou "Esgotado", sempre com texto e ícone, nunca só cor (RNF-CON-03).
- **Resumo do dia (CV-S3):** uma tela simples a partir de "Meus produtos".

---

## 8. Decisões (aprovadas em 2026-12-14)

**Decididas em 2026-12-14, 01:23 (horário de Brasília): todas conforme a recomendação** ("Seguir as recomendações").

| # | Decisão | Decidido (a recomendação) |
|---|---|---|
| **DC-1** | **Quando começar.** O PRD (5.2) e a DF-3 deixaram quantidades e a gestão da banca para a Fase 3, esperando o piloto | **Testar antes de construir:** fazer o teste da seção 10 com 5 feirantes no piloto e só então escrever o documento da CV-S1. O roteiro entrou no `docs/gate-de-piloto.md` (seção 3). Começar antes do teste pede um novo pedido seu, e aí o PRD e a Arquitetura mudam primeiro (seção 9) |
| **DC-2** | **A reserva separa unidades?** | **Não na primeira versão.** A reserva continua como está na `main` (número para produto com preço, texto para os outros); produto esgotado não pode ser reservado; o feirante vê "restam N" ao confirmar. Separar vira a CV-S4, opcional, depois do piloto |
| **DC-3** | **O contador depende do preço?** (na versão 0.1: "O preço passa a ser número?") | **Não.** O contador conta quantidades, com ou sem preço em número, e o resumo do dia fala em quantidades, não em reais. **Nota de 14/12:** a versão 0.1 recomendava manter o preço só em texto, mas o preço em número com unidade já tinha entrado na `main` por outro pedido seu do mesmo dia ("O sistema calcula sozinho podendo o feirante dar um desconto", `docs/pix-da-banca.md` 11.7). Este plano segue o pedido mais novo e não mexe no preço; a DC-3 vale só para o contador |
| **DC-4** | **O contador zera todo dia?** | **Sim, vale por dia de feira.** Cada dia começa sem contagem; o app sugere o "trouxe" do último dia para ser um toque. Sobra de um dia não passa para o outro sozinha (bolo de ontem nem sempre volta) |
| **DC-5** | **"-1" sem sinal em dois aparelhos** | **Cada toque é um registro com identificador próprio, criado no celular, e os registros se somam.** Repetir não duplica; dois aparelhos não se apagam; venda real nunca é recusada; venda a mais vira aviso para corrigir o "trouxe" |
| **DC-6** | **O que o cliente vê** | **"Restam N" só quando N ≤ 5; acima disso, só "Disponível"; em 0, "Esgotado".** A vitrine tem até 60 s de cache e o feirante pode atrasar o toque, então um número exato grande passa uma precisão que não existe |
| **DC-7** | **A Diretoria vê as vendas?** | **Não.** As vendas são do negócio de cada feirante. Abrir isso para a Diretoria precisa de acordo da associação |
| **DC-8** | **Produto contado sem o dia aberto** | **Funciona como hoje** (só o botão manual de disponível). Esquecer de abrir o dia não pode sumir com produto da vitrine |

---

## 9. O que precisaria mudar nos documentos aprovados quando a CV-S1 for aprovada

| Documento | Mudança |
|---|---|
| `docs/prd.md` | Nova decisão aprovando o contador (o próximo número de decisão livre); RN-VIT-03 ("sem estoque") e RN-VIT-04 (indisponível ou esgotado); RN-RES-02 e RN-RES-09 (produto esgotado não reservável); PM-9 (como ficou em 14/12, salvo CV-S4); seção 5.2: a linha "Controle de estoque, quantidades" sai, ficando só "preços dinâmicos" e "caixa"; histórias US-54 a US-58 (e US-59 se a CV-S4 entrar); RNF-USA-04 ganha "registrar venda: 1 toque" |
| `docs/architecture.md` | Seção 3.2: `contagem_do_dia`, `venda_contada`, colunas em `produto`; 5.3: três tipos novos de ação na fila (contagem, venda, venda desfeita); 5.4: linha "registrar venda" (identificador gerado no aparelho); ADR-17 "venda como registro somável com identificador do aparelho", alternativa rejeitada "restam N absoluto"; 5.2: `restam` nas leituras públicas com o mesmo cache de 60 s |
| `docs/fase-2-plano.md` | Nada no corpo. Na seção 5, a linha de I-10, I-25 e I-27 ganharia um ponteiro para este plano |
| `docs/roadmap-fases.md` | Frente 2: "PDV móvel" e "Lista de reposição" apontam para este plano (o contador é a versão mínima dos dois, sem preço) |
| `docs/gate-de-piloto.md` | **Feito em 14/12 (DC-1):** linha "Contador de vendas (teste antes de construir)" no roteiro da seção 3, apontando para a seção 10 deste plano |
| `docs/guia-do-feirante.md` | Como escolher o modo, abrir o dia, vender, desfazer e corrigir (depois do código) |
| `_bmad-output/` | Iniciativa "Contador de vendas" com as fatias como épicos, como na Fase 2 (DF-17) |

---

## 10. O que testar no piloto antes de construir

**Quem:** 5 feirantes de tipos diferentes: um de bolo ou torta (partes), um de pastel ou salgado (unidade), um de brinquedo ou artesanato (unidade, venda lenta), um de frutas (sem contador) e um de cosmético ou utilidade.

**Como:** um protótipo clicável (ou papel) da lista "Meus produtos" com o botão "-1", e uma hora de feira real anotando num caderno, ao lado, cada venda.

**Perguntas:**
1. Na correria, você tocaria "-1" a cada venda? E quando vende três de uma vez?
2. Quem mais vende na sua banca usa celular? Usaria o mesmo login?
3. Você sabe, ao chegar, quanto trouxe de cada coisa?
4. Prefere que o cliente veja "restam 3" ou só "esgotado"?
5. Reserva de bolo inteiro ou de várias fatias acontece? Já ficou sem o que tinha prometido?
6. O resumo do fim do dia mudaria o que você traz na próxima feira?

**Seguir para a CV-S1 se:** pelo menos 3 dos 4 feirantes de produto contável disserem que usariam, e na hora de teste a contagem do app ficar a no máximo 10% do caderno. Se a resposta 2 mostrar que dois celulares são comuns, o teste de dois aparelhos da seção 5.4 vira critério obrigatório da CV-S1. Se a pergunta 5 mostrar perda de venda por reserva, a CV-S4 sobe de prioridade.

---

## 11. Riscos

| # | Risco | Mitigação |
|---|---|---|
| R-CV-1 | **O feirante esquece de tocar "-1"**: a vitrine diz que tem e não tem | "Restam N" só perto do fim (DC-6); o feirante ainda pode marcar "Indisponível" à mão; o teste do piloto mede a diferença |
| R-CV-2 | **O feirante toca a mais**: o produto some da vitrine com mercadoria na banca | "Desfazer" de 5 s e "Corrigir quanto trouxe" em um toque a partir do "Esgotado" |
| R-CV-3 | **Venda contada duas vezes** por reenvio no 4G, ou **perdida** entre dois aparelhos | Registro com identificador do aparelho (seção 5); harness com dois aparelhos na CI |
| R-CV-4 | **App fechado com vendas na fila** (sem Background Sync, ADR-7) | Mesmo aviso de hoje na tela de pendências; a vitrine fica atrasada até o app abrir; o resumo se corrige quando a venda chega |
| R-CV-5 | **Vitrine atrasada** (cache de 60 s e cache no aparelho) | Número só quando ≤ 5; reserva de produto que esgotou nesse intervalo continua sendo confirmada ou recusada pelo feirante, como hoje |
| R-CV-6 | **Escopo cresce para caixa, preço e estoque de verdade** | Fora deste plano: contador sem reais nem total de vendas em dinheiro (DC-3), sem fornecedor, sem estoque entre dias (DC-4). Cada um pede um novo pedido seu |
| R-CV-7 | **Muda regras aprovadas** (PRD 5.2, DF-3) | DC-1 e a seção 9: nada muda sem o seu sim |
| R-CV-8 | **Lista "Meus produtos" fica cheia** com botões de "-1" e o feirante toca no produto errado | Botão dentro do cartão do produto, com o nome na faixa de desfazer ("Vendeu 1 pastel de carne"); o piloto diz se vale uma tela "Vender" à parte |

---

## 12. Próximos passos

1. ~~**Você revisa este plano** e responde as decisões DC-1 a DC-8.~~ **Feito em 2026-12-14:** "Seguir as recomendações".
2. ~~Se a DC-1 for "testar antes", o roteiro da seção 10 entra no gate de piloto.~~ **Feito em 2026-12-14** (`docs/gate-de-piloto.md`, seção 3).
3. No piloto, fazer o teste da seção 10 e anotar as respostas.
4. Com o resultado do teste e um novo pedido seu para construir, eu atualizo o PRD e a Arquitetura (seção 9) e escrevo o documento detalhado da CV-S1 para a sua revisão, antes de qualquer código.
