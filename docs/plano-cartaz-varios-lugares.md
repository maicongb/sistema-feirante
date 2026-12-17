# Plano: cartaz da banca para quem tem box em mais de um lugar

Estado: **construído na branch `claude/cartaz-por-lugar`, fora da `main`** (17/12/2026, ele disse "Pode construir").
Escrito em 17/12/2026 sobre a main em `3f55247`, a pedido dele ("se tiver mais de um box, como ficaria a
funcionalidade do cartaz da banca, aparentemente só mostra 1 cartaz referente a uma feira").
**Decidido por ele em 17/12/2026 (seção 6):** opção A, uma folha por lugar; o feirante baixa e imprime as folhas da
própria banca, e a Diretoria continua podendo imprimir as de uma feira inteira para quem pedir. Escolhas da construção
na seção 10. Levar à `main` só com o sim dele.

Código lido: `CartazService`, `CartazController`, `DiretorioDosAssociados.boxesComSetor`, `AgendaDasBancas`,
`AgendaDaFeira.dias`, `VitrineService` (o "Onde encontrar"), `ReservaClienteService`; no frontend `cartaz.ts`,
`cartaz-feirante.ts`, `cartazes-diretoria.ts`, `banca-publica.ts`, `reservar.ts`; os testes `CartazIT`,
`cartaz.spec.ts` (E2E) e a tela `feirante-cartaz.png` dos guias.

## 1. O que acontece hoje (conferido no código)

- **Uma folha só por banca.** Tanto em **Banca > Cartaz da banca** (feirante) quanto em **Cartazes das bancas**
  (Diretoria), cada banca gera um cartaz único.
- **Todos os boxes na mesma folha**, um por linha, com o lugar: "Box 12 · Setor B · Estacionamento de Samambaia" e
  "Box 3 · Setor Central · Estacionamento do Estádio" (é o que a tela do guia mostra). Vem de `boxesComSetor`, que
  devolve todos os boxes vigentes do associado, de todos os lugares.
- **Os dias não aparecem no cartaz.** O cliente que lê "Box 3 · Estádio" não sabe em que dia a banca está lá.
- **Um QR Code só**, que leva à página pública da banca (`/bancas/{id}`). Essa página **já trata bem** vários lugares:
  a seção "Onde encontrar" lista cada dia com o lugar, o box, "a partir de"/"até" e "Ver no mapa", e mostra a
  "Próxima feira da banca".
- **A reserva** vai sempre para a próxima data da banca (FI-S4, DI-9), que pode ser em outro lugar. A tela de reserva
  mostra a data e o lugar antes de confirmar.

### O que isso causa na feira

1. **A mesma folha serve para todos os lugares.** Colada em Samambaia, ela também fala do Estádio, sem dizer o dia.
   Quem lê pode achar que o Box 3 é ali.
2. **Com muitos lugares a folha cresce.** Cada box com nome de lugar comprido ocupa duas linhas grandes. A conta
   aproximada (nome, QR de 90 mm, instruções e cerca de 26 mm por box) indica que, a partir de 4 ou 5 lugares, o
   cartaz passa de uma folha A4 e o QR pode cair na segunda página. **Estimativa, a conferir na construção.**
3. **A Diretoria não consegue imprimir "os cartazes de Samambaia"** para levar a uma feira: a lista é por banca, com
   tudo junto.

## 2. Opção A: uma folha por lugar (escolhida)

Cada banca passa a ter **uma folha para cada lugar** onde tem box ou dia marcado. Todas com o **mesmo QR** (a página
da banca, que já mostra todos os dias).

Exemplo, Horta da Maria (quinta em Samambaia, segunda no Estádio):

| Folha 1 | Folha 2 |
|---|---|
| **Horta da Maria** | **Horta da Maria** |
| Segundas · Estacionamento do Estádio | Quintas · Estacionamento de Samambaia |
| Box 3 · Setor Central | Box 12 · Setor B |
| QR Code e endereço | QR Code e endereço |
| *Também: quintas em Samambaia* (letra pequena, Q-2) | *Também: segundas no Estádio* (letra pequena, Q-2) |

Quem imprime (decidido, Q-3): **os dois.** O feirante é quem sabe primeiro quando o box ou o dia mudou, e baixar o
próprio cartaz na hora tira esse trabalho da Diretoria. Mas muitos feirantes não têm impressora ou têm pouca
familiaridade com o celular; se só eles pudessem imprimir, algumas bancas ficariam sem cartaz.

- **Feirante:** em **Banca > Cartaz da banca**, vê as folhas da própria banca, uma por lugar, uma embaixo da outra. No
  topo, a escolha **"Todos os lugares"** (padrão) ou um lugar só. **Imprimir** imprime o que está na tela, uma folha
  por página; **Salvar como PDF** na impressão guarda o arquivo para levar a uma gráfica ou mandar para alguém
  imprimir. Ele só vê as folhas dele.
- **Diretoria, para quem pedir:** na ficha do associado, **Cartaz da banca** mostra as folhas daquele feirante, igual
  ao que ele vê, com a mesma escolha de lugar.
- **Diretoria, uma feira inteira:** **Cartazes das bancas** ganha a escolha de lugar. Escolhendo Samambaia, sai a folha
  de Samambaia de cada banca que vai lá, só com o box de lá, uma por página: é o pacote para levar àquela feira. Em
  "Todos os lugares", sai tudo de todas as bancas, agrupado por lugar.
- **Quem tem um lugar só, ou nenhum box:** fica igual a hoje, uma folha. Com dia e sem box naquele lugar, a folha mostra
  o dia e não mostra box. Com box e sem dia, mostra o box e não mostra dia.
- **Dias com "a partir de" ou "até":** a folha mostra igual à página da banca ("Quintas, a partir de 05/01"). Mudanças
  de uma data só (feira cancelada, "não vai nesta data", feira em outro lugar) **não vão para o papel**, porque o
  papel fica colado semanas; elas aparecem na página que o QR abre.
- **Prós:** cada folha fala só do lugar onde está colada, com o dia; nunca passa de uma página; a Diretoria imprime
  por feira.
- **Contras:** mais folhas para imprimir; quando a Diretoria muda o dia ou o box, a folha antiga fica errada (hoje
  também fica).

## 3. Opção B: uma folha só, mais clara

Continua **uma folha por banca**, mas cada linha passa a ter o dia: "Seg · Estádio · Box 3 · Setor Central" e
"Qui · Samambaia · Box 12 · Setor B". Com mais de 3 linhas a letra diminui, para caber sempre em uma página.

- **Prós:** a menor mudança; uma folha só; quem lê em Samambaia descobre que a banca também vai ao Estádio.
- **Contras:** a folha colada em Samambaia continua falando dos outros lugares; com muitos lugares a letra fica menor
  e pior de ler a 1 m; a Diretoria continua sem imprimir por feira.

## 4. Opção C: uma folha por lugar, com QR do lugar (não recomendada agora)

Como a A, mas o QR de cada folha leva a `/bancas/{id}?lugar={id}`, e a página da banca abre destacando aquele lugar.

- **Prós:** quem lê em Samambaia vê primeiro Samambaia.
- **Contras:** mais trabalho; a reserva continua indo para a **próxima data da banca**, que pode ser em outro lugar,
  então o destaque pode confundir; e um QR impresso com um lugar que depois for desativado leva a uma página que
  precisa saber lidar com isso. Só faz sentido junto com "o cliente escolhe a data da reserva" (seção 8).

## 5. O que muda por dentro (para a opção A)

**Nenhuma migration.** Os dias já existem (`AgendaDasBancas.dias`, que não depende da visibilidade, como o cartaz
precisa) e os boxes também (`boxesComSetor`).

| Parte | Hoje | Com a opção A |
|---|---|---|
| `CartazService.CartazDaBanca` | `bancaId`, `nome`, `boxes`, `visivelNaVitrine` | + `folhas`: uma por lugar, cada uma com `local`, `dias` (dia da semana, desde, até) e `boxes` daquele lugar, na ordem da semana; lugares sem dia no fim |
| Dias de várias bancas | `dias(associadoId)`, um associado por vez | Na lista da Diretoria, uma versão para vários associados de uma vez, para não ler o calendário uma vez por banca |
| `GET /feirante/banca/cartaz` e `GET /admin/cartazes` | `{ bancaId, nome, boxes, visivelNaVitrine }` | + `folhas`. A escolha de lugar da Diretoria filtra na tela (CP-1), sem `?localId=` |
| `cartaz.ts` | Desenha uma folha com todos os boxes | Desenha uma folha (um lugar). O QR e o endereço não mudam |
| `cartaz-feirante.ts` | Uma folha | Escolha de lugar e uma folha por lugar escolhido |
| `cartazes-diretoria.ts` | Uma folha por banca | Escolha de lugar; com lugar, só as bancas que vão lá |

`boxes` continua na resposta por enquanto, para não quebrar nada no meio da troca, e sai depois.

## 6. Perguntas para ele

| # | Pergunta | Recomendação |
|---|---|---|
| **Q-1** | Qual opção: **A** (uma folha por lugar), **B** (uma folha só, com o dia em cada linha) ou **C** (folha por lugar com QR do lugar)? | **Decidido em 17/12: A** |
| **Q-2** | Na opção A, a folha mostra em letra pequena os outros lugares ("Também: segundas no Estádio")? | **Aberta.** Recomendo sim: o cliente de Samambaia descobre que pode comprar na segunda também, sem confundir com o box dali. Construído com o "Também" (CP-4); tirar é uma linha |
| **Q-3** | Quem imprime: só o feirante, só a Diretoria ou os dois? | **Decidido em 17/12: os dois.** O feirante baixa as folhas da própria banca; a Diretoria continua imprimindo as de uma feira inteira, e as de um feirante, para quem pedir |

## 7. Testes, guias e gate (opção A)

**Testes**

| Onde | O que conferir |
|---|---|
| `CartazIT` | Banca com box em 2 lugares e dias marcados: 2 folhas, cada uma com o box e os dias certos, na ordem da semana; banca com 1 lugar: 1 folha; dia sem box e box sem dia; banca oculta continua com folhas |
| `cartaz.spec.ts` (unidade) | A folha mostra o lugar, os dias, o box e a linha "Também" |
| `cartaz-feirante.spec.ts` e `cartazes-diretoria.spec.ts` | Escolha de lugar: "Todos os lugares" mostra todas as folhas; um lugar mostra só a dele. O feirante só recebe as folhas da própria banca; na Diretoria, com um lugar, só aparecem as bancas que vão lá, e "Todos os lugares" vem agrupado por lugar |
| E2E `cartaz.spec.ts` | Na impressão, banca com 2 lugares sai em 2 páginas, cada uma com o QR inteiro; banca com 5 lugares não corta nenhum QR |
| Telas dos guias | `feirante-cartaz` e `diretoria-cartazes` refeitas com a Horta da Maria em 2 lugares |

**Guias** (com os PDFs refeitos)

| Documento | O que muda |
|---|---|
| `guia-do-feirante.md` | "Comece por aqui", passo 7, e seção 4: uma folha por lugar, escolher o lugar antes de imprimir; quando o box ou o dia mudar, imprimir de novo; sem impressora, salvar em PDF ou pedir à Diretoria |
| `guia-da-associacao.md` | Seção 3: cartazes por lugar para levar a uma feira, e o cartaz de um feirante que pedir |
| `manual-diretoria.md` | Seção 7 (cartazes: imprimir para quem pedir e por feira) e seção 15 (feirante em vários lugares) |
| `gate-de-piloto.md` | Linha do cartaz (F2-S2): imprimir o cartaz de uma banca com 2 lugares e conferir as 2 folhas; ler os 2 QR |

## 8. Fora deste plano

- **O cliente escolher a data da reserva.** Hoje a reserva vai para a próxima data da banca. Quem lê o QR em
  Samambaia na quinta à noite reserva para a segunda no Estádio, se essa for a próxima. A tela de reserva mostra a data
  e o lugar antes de confirmar, então o cliente vê, mas não escolhe. Mudar isso é outro trabalho, e é o que daria
  sentido à opção C.
- Avisar o feirante quando o cartaz impresso ficou velho (mudou dia ou box).

## 9. Próximos passos

1. Q-1 e Q-3 respondidas por ele em 17/12; Q-2 segue a recomendação se ele não disser outra coisa.
2. Com o sim dele, o plano vai para a `main`.
3. A construção é uma fatia só (backend, telas, testes, guias e PDFs), com o sim dele para levar à `main`.

## 10. Construção (17/12/2026, branch `claude/cartaz-por-lugar`)

Escolhas feitas na construção, não revisadas por ele:

| # | Escolha | Por quê |
|---|---|---|
| CP-1 | A escolha de lugar da Diretoria filtra na tela, com as folhas que já vêm na resposta; `GET /admin/cartazes` não ganhou `?localId=` | A resposta já traz todas as folhas, os nomes dos lugares são únicos e a lista é pequena; um parâmetro a menos para testar |
| CP-2 | Ordem das folhas de uma banca: os lugares com dia, na ordem da semana do primeiro dia de cada um; depois os lugares só com box, na ordem dos boxes | Igual ao "Onde encontrar" da página da banca |
| CP-3 | Banca sem box nem dia: uma folha sem lugar, só com o nome e o QR, como antes. Na Diretoria, essas folhas ficam no fim de "Todos os lugares", com o título "Bancas sem box nem dia marcado" | Não some nenhuma banca que já imprimia |
| CP-4 | Linha "Também" em letra pequena, depois do endereço: os outros lugares com os dias de lá, sem box e sem data ("Também: segundas, Estacionamento do Estádio") | Q-2 segue a recomendação até ele responder |
| CP-5 | Dias no plural, com data como na página da banca: "Segundas e quintas", "Quintas, a partir de 07/01/2027", "Sábados, de 02/01/2027 até 30/01/2027" | O texto que o cliente já vê na página da banca |
| CP-6 | Box na folha sem o nome do lugar ("Box 12 · Setor B"); o lugar vem numa linha só, acima dos boxes | O lugar já está na folha; a linha do box fica curta e cabe a 1 m |
| CP-7 | A escolha "Lugar" só aparece com mais de um lugar. No feirante e na ficha do associado, os lugares vêm na ordem da semana; em "Cartazes das bancas", em ordem alfabética, agrupados com um título por lugar que não sai na impressão | Quem tem um lugar só vê a tela de antes |
| CP-8 | `boxes` continua na resposta, com todos os boxes | Compatibilidade, como a seção 5 previa; sai depois |
| CP-9 | Dias de várias bancas de uma vez: `AgendaDasBancas.dias(Collection)`, uma consulta das participações e uma leitura do calendário | Seção 5 |

Testes escritos: `CartazIT` (folhas por lugar com dias e boxes, folha só com dia, folha sem lugar), `cartaz.spec.ts`,
`cartaz-feirante.spec.ts`, `cartazes-diretoria.spec.ts`, `acessibilidade.spec.ts` e o E2E `cartaz.spec.ts` (banca
com box em 2 lugares: 2 folhas, cada uma com o box de lá e quebra de página, escolha de lugar no feirante e na
Diretoria). O E2E usa só boxes, porque os dias de feira são globais e os testes rodam em paralelo.

Guias: feirante 1.19, associação 1.16, manual 1.20, gate 1.5. As telas `feirante-cartaz.png` e
`diretoria-cartazes.png` precisam ser refeitas com a stack no ar (os dados de exemplo já põem a Horta da Maria em 2
lugares).

