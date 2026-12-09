# Tokens de UX — Sistema da Associação de Feirantes (MVP Fase 1)

| Campo | Valor |
|---|---|
| Versão | 1.0 |
| Data | 2026-12-09 |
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
5. **Leveza:** fonte do sistema, ícones SVG embutidos e nenhum recurso externo.

---

## 2. Cores (tema padrão, claro)

Todos os pares de **texto** abaixo passam de **7:1**. Os de **componente** (bordas e ícones) passam de **3:1**. A coluna de contraste vem do cálculo WCAG sobre o par indicado.

### 2.1 Base

| Token | Valor | Uso | Par e contraste |
|---|---|---|---|
| `--feira-fundo` | `#FFFFFF` | Fundo de página | n/a |
| `--feira-superficie` | `#F3F4F6` | Cartões, faixas, linhas alternadas | n/a |
| `--feira-texto` | `#111827` | Texto principal | sobre fundo **17,74** · sobre superfície **16,12** |
| `--feira-texto-2` | `#374151` | Texto secundário, rótulos | sobre fundo **10,31** · sobre superfície **9,37** |
| `--feira-primaria` | `#0B3D91` | Botão principal, links, foco | texto branco sobre ela **10,04** · como texto sobre fundo **10,04** · sobre superfície **9,13** |
| `--feira-sobre-primaria` | `#FFFFFF` | Texto sobre a cor primária e sobre faixas escuras | n/a |
| `--feira-borda` | `#4B5563` | Borda de campo e de controle | sobre fundo **7,56** |
| `--feira-desabilitado` | `#6B7280` | Texto de controle desabilitado | sobre fundo **4,83** (isento de 7:1; nunca é a única forma de informar) |

### 2.2 Estados semânticos

Cada estado tem **cor do texto/ícone**, **cor de fundo** e **borda de 2 px na cor do texto**.

| Estado | Texto e ícone | Fundo | Contraste do par | Texto sozinho sobre `#FFFFFF` |
|---|---|---|---|---|
| Sucesso | `#0B5D1E` | `#E6F4EA` | **7,12** | 8,08 |
| Alerta | `#6B4200` | `#FFF4D6` | **7,97** | 8,73 |
| Erro | `#8B1A1A` | `#FDE8E8` | **7,91** | 9,29 |
| Informação | `#1E3A8A` | `#E0E7FF` | **8,41** | n/a |
| Neutro | `#374151` | `#F3F4F6` | **9,37** | 10,31 |

### 2.3 Faixas e ações

| Token | Valor | Uso | Contraste com texto branco |
|---|---|---|---|
| `--feira-faixa-offline` | `#111827` | Faixa "Sem conexão" | **17,74** |
| `--feira-faixa-reconectando` | `#1E3A8A` | Faixa "Enviando N ações" | **10,36** |
| `--feira-perigo` | `#8B1A1A` | Botão destrutivo (descartar, remover) | **9,29** |

**Foco:** anel de **3 px** na `--feira-primaria`, com **2 px de afastamento**, visível sobre fundo e superfície (**10,04** e **9,13**). Nunca removido.

---

## 3. Tipografia

| Token | Valor | Uso |
|---|---|---|
| Família | Fonte do sistema (`system-ui` com reservas padrão) | Todos os textos. **Sem fonte web**, por peso em 4G |
| Corpo | **18 px** / entrelinha 1,5 / peso 400 | Texto corrido, campos, listas |
| Texto de apoio | **16 px** (mínimo absoluto) / peso 400 | Rótulo secundário, "Atualizado em..." |
| Ação | **18 px** / peso 600 | Texto de botão |
| Título de tela | **28 px** / entrelinha 1,25 / peso 700 | Uma por tela |
| Título de seção | **22 px** / entrelinha 1,3 / peso 700 | Seções |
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
| Raio de borda | 8 px | Botões, campos, cartões |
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
| **Cartão** | Fundo `--feira-superficie`, raio 8 px, espaço interno de 16 px |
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
