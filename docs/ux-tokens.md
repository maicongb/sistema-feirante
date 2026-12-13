# Tokens de UX — Sistema da Associação de Feirantes (MVP Fase 1)

| Campo | Valor |
|---|---|
| Versão | 2.0 (identidade visual da Feira Noturna, seção 11) |
| Data | 2026-12-13 (v1.0 em 2026-12-09) |
| Origem | Decisão **D-3** do plano do PO, aprovada pelo patrocinador |
| Fontes | `AGENTS.md`, `docs/prd.md` (RNF-USA, RNF-CON, RNF-PWA, RNF-RES), `docs/architecture.md` (seção 5) |
| Natureza | Tokens e regras base, **não** o desenho das telas. É o ponto de partida que as fatias herdam. |
| Estado | Valores **provisórios**: o contraste foi calculado pela fórmula WCAG (tabela da seção 2), mas **não foi testado ao ar livre**. O teste em campo (RNF-USA-06) pode ajustar os valores. |

---

## 1. Princípios

1. **Leitura ao ar livre:** contraste alto, texto grande, sem peso leve.
2. **Uma mão:** ações principais na metade inferior da tela, alvos grandes, um objetivo por tela.
3. **Estado nunca só por cor:** todo estado tem **texto e ícone**, além da cor.
4. **A rede falha:** o usuário sempre sabe o que está salvo, o que está pendente e de quando é o dado que vê.
5. **Leveza:** fonte do sistema no texto, uma única fonte guardada no próprio app só para títulos (16 KB), ícones SVG embutidos e nenhum recurso externo.
6. **Cara de feira:** as cores, o toldo listrado e o jeito de falar vêm do cartaz que a associação usa no Instagram (seção 11).

---

## 2. Cores (tema padrão, claro)

Todos os pares de **texto** abaixo passam de **7:1**. Os de **componente** (bordas e ícones) passam de **3:1**. A coluna de contraste vem do cálculo WCAG sobre o par indicado.

### 2.1 Base

| Token | Valor | Uso | Par e contraste |
|---|---|---|---|
| `--feira-pagina` | `#FFF9F0` | Fundo da página (creme do cartaz, clareado para manter 7:1) | n/a |
| `--feira-fundo` | `#FFFFFF` | Campos, diálogos, botões secundários | n/a |
| `--feira-superficie` | `#FFFFFF` | Cartões e blocos, sobre o creme | n/a |
| `--feira-superficie-borda` | `#EADCC4` | Contorno de 1 px dos cartões (só enfeite: o cartão já se separa pelo branco sobre o creme) | n/a |
| `--feira-texto` | `#1F1E1B` | Texto principal | sobre branco **16,67** · sobre a página **15,92** |
| `--feira-texto-2` | `#4A453D` | Texto secundário, rótulos | sobre branco **9,50** · sobre a página **9,08** |
| `--feira-primaria` | `#136232` | Verde do toldo: botão principal, links, foco, item ativo | texto branco sobre ela **7,44** · como texto sobre branco **7,44** · sobre a página **7,11** |
| `--feira-primaria-forte` | `#0D5229` | Link sobre o cartão amarelo-claro | texto branco **9,31** · sobre `#FFF4D6` **8,49** |
| `--feira-sobre-primaria` | `#FFFFFF` | Texto sobre a cor primária e sobre faixas escuras | n/a |
| `--feira-borda` | `#5C5650` | Borda de campo e de controle | sobre branco **7,24** · sobre a página **6,91** |
| `--feira-desabilitado` | `#6B6459` | Texto de controle desabilitado | sobre branco **5,85** (isento de 7:1; nunca é a única forma de informar) |

### 2.2 Estados semânticos

Cada estado tem **cor do texto/ícone**, **cor de fundo** e **borda de 2 px na cor do texto**.

| Estado | Texto e ícone | Fundo | Contraste do par | Texto sozinho sobre `#FFFFFF` |
|---|---|---|---|---|
| Sucesso | `#0B5D1E` | `#E6F4EA` | **7,12** | 8,08 |
| Alerta | `#6B4200` | `#FFF4D6` | **7,97** | 8,73 |
| Erro | `#8B1A1A` | `#FDE8E8` | **7,91** | 9,29 |
| Informação | `#1E3A8A` | `#E0E7FF` | **8,41** | n/a |
| Neutro | `#4A453D` | `#F3ECE0` | **8,09** | 9,50 |

### 2.3 Faixas e ações

| Token | Valor | Uso | Contraste com texto branco |
|---|---|---|---|
| `--feira-faixa-offline` | `#1F1E1B` | Faixa "Sem conexão" | **16,67** |
| `--feira-faixa-reconectando` | `#1E3A8A` | Faixa "Enviando N ações" | **10,36** |
| `--feira-perigo` | `#8B1A1A` | Botão destrutivo (descartar, remover) | **9,29** |

### 2.4 Marca (cartaz da Feira Noturna)

| Token | Valor | Uso | Par e contraste |
|---|---|---|---|
| `--feira-marca` | `#023A0D` | Verde-mata: títulos, cabeçalho da vitrine e da Diretoria, faixa da carteirinha | como texto sobre a página **13,01** · creme (`--feira-sobre-marca`, `#FFF9F0`) sobre ele **12,43** |
| `--feira-destaque` | `#F6BB2F` | Amarelo das lâmpadas: "Noturna" no cabeçalho escuro, marca da aba ativa, número de comunicados novos | sobre o verde-mata **7,48** · verde-mata sobre ele **7,48** |
| `--feira-destaque-fundo` | `#FFF4D6` | Cartão da próxima feira (com contorno amarelo de 2 px) | texto **15,21** · texto 2 **8,67** |
| `--feira-laranja-texto` | `#8A3400` | Laranja escurecido, quando o laranja precisa ser texto ("Próxima feira:", "Noturna" sobre claro) | sobre a página **7,80** · sobre branco **8,17** · sobre `#FFF4D6` **7,45** |
| `--feira-enfeite-laranja` | `#F17406` | Laranja do cartaz | **só enfeite** (toldo, logo): não passa como texto nem como borda de controle |
| `--feira-enfeite-folha` | `#649931` | Verde-folha do cartaz | **só enfeite** (toldo, logo) |

**Foco:** anel de **3 px** na `--feira-primaria`, com **2 px de afastamento**, visível sobre branco e sobre a página (**7,44** e **7,11**). Sobre o verde-mata (cabeçalhos), o anel fica amarelo (`--feira-destaque`, **7,48**). Nunca removido.

---

## 3. Tipografia

| Token | Valor | Uso |
|---|---|---|
| Família | Fonte do sistema (`system-ui` com reservas padrão) | Todo o texto corrido, campos e botões |
| Família dos títulos | **Nunito Black (900)**, guardada no próprio app (`public/fonts`, 16 KB, licença OFL) e no cache do Service Worker; sem ela, a fonte do sistema (`font-display: swap`) | `h1`, `h2`, nome no cartão, número do box, nome da banca. Nada de Google Fonts nem outro recurso externo |
| Corpo | **18 px** / entrelinha 1,5 / peso 400 | Texto corrido, campos, listas |
| Texto de apoio | **16 px** (mínimo absoluto) / peso 400 | Rótulo secundário, "Atualizado em..." |
| Ação | **18 px** / peso 700 | Texto de botão |
| Título de tela | **28 px** / entrelinha 1,2 / Nunito 900 / verde-mata | Uma por tela |
| Título de seção | **22 px** / entrelinha 1,3 / Nunito 900 / verde-mata | Seções |
| Número em destaque | **24 px** ou mais / peso 700 / algarismos de largura fixa | Box, PIN, valores |

**Regras:** nenhum texto abaixo de 16 px; nada em peso leve nem em itálico para informação; tamanho em unidade relativa para respeitar o zoom do usuário até 200% sem quebrar a tela.

---

## 4. Toque, espaçamento e forma

| Token | Valor | Regra |
|---|---|---|
| Alvo mínimo | **48 × 48 px** | Todo elemento tocável (RNF-USA-01) |
| Botão principal | altura **56 px**, largura total no celular | Uma ação principal por tela |
| Tecla de PIN | **64 × 64 px** | Teclado numérico próprio do PIN |
| Campo de formulário | altura **56 px**, texto 18 px | Rótulo **sempre visível** (nunca só placeholder) |
| Espaço entre alvos | **≥ 8 px** | Evita toque no alvo errado |
| Escala de espaço | 4 · 8 · 12 · 16 · 24 · 32 px | Margens e vãos |
| Margem lateral | 16 px | Celular |
| Raio de borda | 14 px (`--feira-raio`); pílula 999 px (`--feira-raio-pilula`) | Botões, campos e cartões; filtros, itens do menu da Diretoria e contadores em pílula |
| Borda de controle | 2 px | Campos, botões secundários, badges |

---

## 5. Layout mobile-first

- **Base de 360 px** de largura. Uma coluna. Conteúdo com largura máxima de 720 px.
- **Navegação do feirante:** barra **inferior fixa** (altura 64 px) com poucas áreas, alcançável pelo polegar. A ação principal da tela fica na metade inferior.
- **Diretoria:** o mesmo conjunto de tokens, com mais espaço a partir de **1024 px**. Em telas **abaixo de 768 px**, tabelas viram **cartões empilhados**.
- **Mensagens de erro** aparecem **abaixo do campo**, com ícone e texto, e o foco vai para o primeiro campo com erro.
- **Sem dependência de gesto** (arrastar, segurar, deslizar) para nenhuma ação.

---

## 6. Componentes base

| Componente | Regras |
|---|---|
| **Botão principal** | Fundo `--feira-primaria`, texto branco, 56 px, largura total. Estado de carregamento mostra texto ("Entrando...") e bloqueia novo toque |
| **Botão secundário** | Fundo branco, borda 2 px na primária, texto na primária, 48 px ou mais |
| **Botão perigo** | Fundo `--feira-perigo`, texto branco. Exige confirmação em duas etapas para ação irreversível |
| **Campo** | Rótulo visível, 56 px, borda `--feira-borda`, erro com borda e ícone na cor de erro |
| **Campo de telefone** | Teclado numérico, máscara visual `(DD) 9XXXX-XXXX`, aceita colar |
| **Campo de PIN** | Seis posições, teclado numérico próprio, botão "Mostrar" (olho) com 48 px |
| **Badge de estado** | Ícone + **texto em caixa alta** + borda 2 px, cores da seção 2.2 |
| **Cartão** | Fundo branco com contorno de 1 px `--feira-superficie-borda` sobre a página creme, raio 14 px, espaço interno de 16 px |
| **Estado vazio** | Texto curto e uma ação sugerida, sem ilustração pesada |

---

## 7. Estados visuais

### 7.1 Status do associado (RN-STA)

| Status | Cor | Ícone | Texto do badge |
|---|---|---|---|
| `ativo` | Sucesso | Confere | **ATIVO** |
| `inadimplente` | Alerta | Exclamação | **INADIMPLENTE** |
| `suspenso` | Erro | X | **SUSPENSO** |

### 7.2 Conectividade (faixa fixa no topo)

| Estado | Faixa | Texto |
|---|---|---|
| Online normal | Nenhuma | n/a |
| Conexão lenta (requisição passa do tempo esperado) | Informação | "Conexão lenta. Aguarde." |
| **Sem conexão** | `--feira-faixa-offline`, texto branco, ícone "sem sinal" | "Sem conexão. Você vê dados salvos." |
| **Reconectando e enviando** | `--feira-faixa-reconectando`, texto branco, ícone de sincronização | "Conexão restabelecida. Enviando N ações." |

A faixa tem **altura mínima de 48 px**, fica **fixa** no topo, nunca cobre botões e pode ser lida por leitor de tela como aviso de estado.

### 7.3 Cache: "de quando é este dado"

- Todo conteúdo lido do cache mostra, perto do título, **"Atualizado em dd/mm hh:mm"** (16 px, texto secundário, ícone de relógio).
- **[Premissa UX]** Se o dado tiver mais de **24 horas**, o selo troca para o estilo **Alerta**. O limite é provisório e deve ser validado no piloto.
- Conteúdo nunca carregado e sem rede mostra: "Sem conexão. Tente novamente." e um botão de tentar de novo.

### 7.4 Fila de escrita (RNF-RES-03)

| Estado | Cor | Ícone | Texto |
|---|---|---|---|
| Pendente de envio | Informação | Relógio | **Pendente de envio** |
| Enviado | Sucesso | Confere | **Enviado** |
| Falhou | Erro | Alerta | **Falhou. Toque para tentar de novo** (botão de 48 px) |

**Regras:** o valor novo pode aparecer na tela como **provisório**, sempre junto do selo "Pendente de envio". Nunca aparece "Salvo" antes de o servidor confirmar. Uma ação que falhou mostra o **motivo em português simples** e oferece "Tentar de novo" e "Descartar".

### 7.5 Estados de reserva (para a S4)

| Estado | Cor | Texto |
|---|---|---|
| `pendente` | Alerta | **PENDENTE** |
| `confirmada` | Sucesso | **CONFIRMADA** |
| `recusada` | Erro | **RECUSADA** |
| `expirada`, `encerrada` | Neutro | **EXPIRADA**, **ENCERRADA** |
| `concluída` | Sucesso | **CONCLUÍDA** |

---

## 8. Acessibilidade e movimento

- Documento em **`pt-BR`**. Títulos em ordem lógica. Todo controle com nome acessível.
- Foco visível e ordem de foco coerente. Nada depende de passar o mouse.
- Animações curtas e **desligadas** quando o aparelho pede movimento reduzido. Nenhuma informação depende de animação.
- Ícones **decorativos** escondidos de leitor de tela. Ícones que carregam sentido têm texto ao lado.
- Zoom do texto até **200%** sem perder conteúdo nem função.

---

## 9. Como verificar (por fatia)

| Verificação | Meta | Como |
|---|---|---|
| Contraste dos pares da seção 2 | Texto ≥ 7:1, componentes ≥ 3:1 | Teste automático sobre os tokens, na CI. Falha se um par cair |
| Alvos de toque | ≥ 48 × 48 px | Inspeção na revisão da tela e verificação automática nas telas principais |
| Texto mínimo | ≥ 16 px | Verificação automática de tamanhos |
| Auditoria de acessibilidade | Sem violações críticas nas telas da fatia | Ferramenta automática de acessibilidade na CI (ex.: axe) |
| Operação com uma mão | Ação principal na metade inferior | Revisão da tela em 360 × 640 px |
| Estados sem cor | Todo estado tem texto e ícone | Revisão com a tela em escala de cinza |
| Teste ao ar livre | Leitura sob sol | Teste em campo no piloto (RNF-USA-06) |

---

## 10. Fora destes tokens (por enquanto)

- **Modo escuro** e um **tema de alto contraste adicional**: o PRD não os exige no MVP (RNF-CON-04).
- **Desenho das telas, fluxos e textos finais**: ficam com cada fatia. Se você quiser desenho formal de telas, é trabalho da Sally (UX), em conversa nova.
- **Biblioteca de ícones e de componentes**: não usar. Ícones SVG embutidos, em pequena quantidade, e componentes próprios (AR-8).
- **Fotos e ilustrações**: não há upload no MVP e a leveza é requisito.

---

## 11. Identidade visual da Feira Noturna (v2.0)

Pedido do patrocinador em 2026-12-13: o app com a cara do cartaz que a associação divulga no Instagram. Proposta mostrada com antes e depois e aprovada ("Pode aplicar"), com três escolhas:

| # | Escolha | Por quê |
|---|---|---|
| ID-1 | **Nome em texto + desenho da banquinha de toldo** (`app-marca`), sem usar o logo da associação | O logo do cartaz não passa no contraste em tamanho pequeno e não temos o arquivo original. O nome da feira fica num lugar só (`NOME_DA_FEIRA`) |
| ID-2 | **Nunito Black só nos títulos**, guardada no próprio app | É a letra redonda e grossa do cartaz. 16 KB, sem rede externa, e o texto corrido segue na fonte do sistema |
| ID-3 | Na barra do feirante, **"Minha banca" vira "Banca"** | Com o desenho em cima de cada aba, quatro nomes de 16 px precisam caber em 360 px. A tela continua se chamando "Minha banca" |

**Cores do cartaz e o que virou token:** verde-mata `#023A0D` (marca), verde do toldo `#136232` (primária), amarelo `#F6BB2F` (destaque), creme `#FDF1DF` (clareado para `#FFF9F0`, porque no creme original a primária cairia para 6,7:1), laranja `#F17406` e verde-folha `#649931` (só enfeite, porque não passam como texto).

**Elementos da marca:**

- **Toldo** (`.toldo`): faixa de 22 px com as listras verde, amarelo, laranja e folha e a borda em ondas. Só enfeite (`aria-hidden`), no alto das telas de entrada, da moldura do feirante, da vitrine e abaixo do cabeçalho da Diretoria. Some na impressão.
- **Cabeçalho escuro** (vitrine e Diretoria): verde-mata com letras creme e "Noturna" em amarelo.
- **Aba ativa do feirante:** verde, peso 800 e uma marca amarela de 5 px em cima, além do `aria-current`.
- **Filtros escolhidos:** pílula verde com ✓, além do `aria-pressed`.
- **Ícone do app** (`public/icons`, `favicon.ico`): a banquinha sobre o verde-mata.

**Tom de voz:** convite curto e caloroso só na vitrine ("Vem pra feira noturna!", como no cartaz). No resto, segue o tom de hoje: frases curtas e diretas.

**Pendente:** as fotos das telas nos guias em PDF são do visual antigo e precisam ser refeitas quando esta versão entrar na main.

