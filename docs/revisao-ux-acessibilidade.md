# Revisão de acessibilidade e experiência de uso do frontend

| Campo | Valor |
|---|---|
| Data | 2026-12-20 |
| Natureza | Diagnóstico. Nenhum arquivo do sistema foi alterado. |
| Prompt usado | `docs/prompts-revisao-ux/01-prompt-estruturado.md`, sem os campos opcionais |
| Base | `AGENTS.md`, `docs/ux-tokens.md`, PRD (RNF-USA, RNF-CON, RNF-RES), código de `frontend/src/app` |

## 1. Resumo executivo

O frontend está acima da média: contraste calculado, alvos de 48 a 56 px, rótulos sempre visíveis, estado com texto e ícone, e honestidade sobre o que está salvo. Não encontrei nenhum achado bloqueante.

Os problemas estão na **hierarquia e na clareza das ações**, não na conformidade técnica:

1. **UX-001.** A ação principal de várias telas usa o estilo secundário (contorno). Na reserva do feirante, "Recusar" (vermelho cheio) chama mais atenção que "Confirmar" (contorno).
2. **UX-002.** O botão que o feirante mais usa, "Disponível/Indisponível", tem cara de selo de status e mostra o estado atual, não a ação.
3. **UX-003 e UX-004.** O anel de foco some sobre as faixas escuras de conexão, e o estado "desabilitado" dos botões quase não se distingue do normal.

**Fazer primeiro:** UX-001 e UX-002. São mudanças pequenas, atingem as jornadas mais frequentes e só o teste em campo diz se o resultado ficou bom.

## 2. Escopo e método

**Lido:** `AGENTS.md`; `docs/ux-tokens.md`; `docs/guia-do-feirante.md` (trechos); `app.routes.ts`; `styles/tokens.css` e `base.css`; 15 componentes de `shared/ui`; as duas molduras (`feirante-layout`, `diretoria-layout`); e os templates de entrar-feirante, meus-produtos, reservas, reserva, mensalidades, comunicados (feirante), vitrine, banca-publica, reservar, lista-associados e cobrancas.

**Capturas vistas (4):** `feirante-reserva.png`, `feirante-produtos.png`, `cliente-reservar.png`, `cliente-vitrine-por-data.png`.

**Executado:** `ng test` restrito a `acessibilidade.spec.ts` e `tokens-ux.spec.ts`. Resultado: 2 arquivos, 112 testes, todos passaram. Esses testes cobrem componentes isolados; não provam que as telas funcionam no navegador.

**Não foi possível verificar:**

- **E2E com `axe` no navegador real.** Na primeira rodada o Docker não respondeu. Depois da aplicação das correções (seção 4.1), subi o daemon e rodei a suíte completa; ver o resultado na seção 4.1. Isso não substitui a CI do projeto.
- **Leitor de tela e teclado de verdade.** Os achados de semântica vêm da leitura do código. Nenhum foi testado com TalkBack ou NVDA.
- **Leitura ao ar livre.** Só teste em campo responde (RNF-USA-06). Calculei razões de contraste, mas elas não medem reflexo de sol.
- **Jornadas 8, 9 e 10 (Diretoria).** Na primeira rodada li só a lista de cobranças e a de associados. Na segunda rodada (seção 4.2) li também `novo-associado.ts`, `detalhe-associado.ts`, `comunicados-diretoria.ts` e os diálogos de gerar mensalidades, nova taxa, dar baixa, estornar e cancelar. Foi leitura de código, sem captura nem teste de leitor de tela. `acompanhar-reserva.ts` (jornada 7) segue só vista por busca textual.

## 3. O que já está bom

Não desfaçam estes pontos.

1. **Tokens com contraste calculado e testado.** `tokens.css` é a fonte única e `tokens-ux.spec.ts` lê esse arquivo. Texto principal chega a 15,9:1 sobre a página (`docs/ux-tokens.md`, seção 2.1).
2. **Alvos de toque.** Regra global de 48 px em `base.css:131-143`, botão principal de 56 px, campos de 56 px.
3. **Estado nunca só por cor.** `selo-fila.ts` e `faixa-aviso.ts` sempre juntam ícone, texto e borda. O mesmo vale para os filtros ativos da vitrine, que ganham um "check".
4. **Formulários.** Rótulo sempre visível, `aria-invalid`, `aria-describedby`, mensagem com `role="alert"` e foco no primeiro erro (`campo.ts`, `foco.ts`). As mensagens são diretas: "Informe o telefone com DDD.", "O PIN tem 6 números."
5. **Honestidade offline.** O app nunca diz "copiado" sem ter copiado (`mensalidades.ts:268-290`) e mostra "Pendente de envio" em vez de "Salvo" (RNF-RES-03).
6. **Nomes completos em botões repetidos na Diretoria.** "Dar baixa" leva um texto oculto com o associado (`cobrancas.ts:196-199`). A tabela de associados tem `caption` e `scope`, e vira cartões abaixo de 1024 px (`lista-associados.ts:71-79`, `:203`).
7. **Ações na metade inferior** (`.tela__acoes`, `base.css:157`) e barra inferior do feirante com 56 px e `aria-current` (`feirante-layout.ts`).
8. **Foco já tratado em fundo escuro** no cabeçalho da Diretoria (`diretoria-layout.ts:103`) e no topo da vitrine (`vitrine.ts:282`), e `prefers-reduced-motion` respeitado (`base.css:168`).

## 4. Achados

| ID | Severidade | Perfil | Tela ou componente | Critério | Título curto |
|---|---|---|---|---|---|
| UX-001 | Alta | Feirante, Cliente | `Botao` e 9 telas | Heurística: hierarquia visual | Ação principal sai com estilo secundário |
| UX-002 | Alta | Feirante | `alternar-disponibilidade` | Heurística: affordance e linguagem | Botão de disponibilidade parece selo e mostra o estado, não a ação |
| UX-003 | Média | Feirante | `faixa-conexao`, `base.css` | WCAG 1.4.11, 2.4.7 | Anel de foco some sobre faixas escuras |
| UX-004 | Média | Diretoria | `Botao` (desabilitado) | Heurística: feedback de estado | Botão desabilitado quase igual ao normal |
| UX-005 | Média | Feirante, Diretoria | `dialogo-confirmacao`, `dialogo-redefinir-pin` | WCAG 2.4.3 | Foco não volta ao fechar diálogo; dois diálogos duplicados |
| UX-006 | Média | Todos | Roteador | WCAG 2.4.3, 4.1.3 | Troca de tela não move nem anuncia o foco |
| UX-007 | Média | Cliente | `vitrine.ts` | Heurística: carga cognitiva | Busca vem depois de três blocos informativos |
| UX-008 | Média | Feirante | `mensalidades.ts` | Heurística: linguagem | Dois botões de copiar Pix e um rótulo com duas ações |
| UX-009 | Baixa | Feirante, Cliente | `campo-pin`, `comunicados`, `alternar` | WCAG 4.1.2 | Estado dito duas vezes (rótulo muda e `aria-*` também) |
| UX-010 | Baixa | Feirante | `comunicados.ts` | WCAG 2.4.6 | Vários botões "Ler" sem contexto |
| UX-011 | Baixa | Cliente, Feirante | 3 telas | WCAG 4.1.2 | `aria-label` em `<p>` sem papel |
| UX-012 | Baixa | Diretoria | `diretoria-layout.ts` | WCAG 2.4.1 | Dez paradas de Tab antes do conteúdo, sem atalho |
| UX-013 | Baixa | Diretoria | `cobrancas.ts` | Heurística: consistência | "Principal" usado para duas coisas |
| UX-014 | Baixa | Cliente | `reservar.ts` | Heurística: carga cognitiva | Um campo de texto por produto no formulário de reserva |

### UX-001 — Ação principal sai com estilo secundário

- **Severidade:** Alta
- **Perfis afetados:** Feirante, Cliente
- **Onde:** `shared/ui/botao.ts:68` (padrão `'secundario'`). Usos sem `variante`: `feirante/reservas/reserva.ts:157,160`, `vitrine/reservar.ts:249`, `vitrine/banca-publica.ts:102`, `feirante/produtos/meus-produtos.ts:74`, `produto.ts:107`, `banca/minha-banca.ts:83`, `banca/pix-da-banca.ts:71`, `banca/posicao-dos-boxes.ts:73`. Rotas: `/reservas/:id`, `/bancas/:id/reservar`, `/bancas/:id`, `/produtos`, `/produtos/novo`, `/minha-banca`.
- **Critério:** Heurística: hierarquia visual e clareza do botão principal.
- **O que acontece:** o `Botao` só vira "principal" (verde cheio, 56 px, largura total) se a tela pedir. Na reserva do feirante, "Confirmar" e "Marcar como retirada" saem como botão de contorno, enquanto "Recusar" (`perigo`) sai vermelho cheio. No formulário do cliente, "Reservar" sai de contorno e "Acompanhar a reserva", na tela seguinte, sai cheio. Ao todo, 20 botões e links usam o padrão sem declarar `variante`. Vários são secundários de propósito (WhatsApp, copiar, paginação), mas ao menos 9 são a ação principal da tela, os listados em "Onde".
- **Por que importa na feira:** quem atende reserva com pressa e uma mão procura o botão maior e mais forte. Hoje o mais forte é o de recusar.
- **Evidência:** código acima e `docs/imagens/guias/feirante-reserva.png`, onde "Confirmar" é contorno branco e "Recusar" é vermelho sólido.
- **Recomendação:** marcar `variante="principal"` na ação que a tela existe para fazer: Confirmar, Marcar como retirada, Reservar, Reservar produtos, Salvar, Novo produto. Manter "Recusar" como está. Não mudar o padrão do `Botao`, para não alterar telas não revisadas.
- **Esforço:** P
- **Confiança:** Alta (código e captura). Pode ter sido deliberado; ver "Perguntas em aberto".

### UX-002 — Botão de disponibilidade parece selo e mostra o estado, não a ação

- **Severidade:** Alta
- **Perfis afetados:** Feirante
- **Onde:** `shared/ui/alternar-disponibilidade.ts:13-22`, usado em `feirante/produtos/meus-produtos.ts:49-53`. Rota: `/produtos`.
- **Critério:** Heurística: affordance e linguagem.
- **O que acontece:** o controle é um retângulo com borda, ícone e a palavra "Disponível" ou "Indisponível". É a mesma anatomia dos selos de estado (por exemplo "Aguardando resposta"). Nada diz que é tocável, e o texto mostra como está agora, não o que o toque fará. O guia precisa ensinar: "um toque no botão do produto troca entre Disponível e Indisponível" (`docs/guia-do-feirante.md:103`).
- **Por que importa na feira:** é a ação mais frequente do dia, feita em pé e depressa, e quem erra deixa o cliente reservar produto que acabou.
- **Evidência:** `docs/imagens/guias/feirante-produtos.png`; texto do guia acima.
- **Recomendação:** acrescentar a ação no próprio botão, por exemplo "Disponível · toque para trocar", ou uma segunda linha pequena. Testar a redação em campo (tarefa 1 do roteiro) antes de fixar.
- **Esforço:** P
- **Confiança:** Média (inferido da captura; falta observar uma pessoa usando).

### UX-003 — Anel de foco some sobre faixas escuras

- **Severidade:** Média
- **Perfis afetados:** Feirante (uso com teclado, botão físico ou acesso por interruptor)
- **Onde:** `styles/base.css:125-128` (anel sempre `--feira-primaria`) e `shared/ui/faixa-conexao.ts:62-69` (links "Ver pendências" dentro das faixas).
- **Critério:** WCAG 1.4.11 Contraste de não texto e 2.4.7 Foco visível.
- **O que acontece:** o link das faixas recebe o anel verde `#136232` sobre fundos escuros. Razões que calculei com a fórmula WCAG: 2,24:1 sobre a faixa offline (`#1f1e1b`), 1,39:1 sobre "reconectando" (`#1e3a8a`) e 1,25:1 sobre "falha" (`#8b1a1a`). O mínimo é 3:1.
- **Por que importa na feira:** é justamente a faixa que aparece quando a rede cai e o feirante precisa chegar a "Ver pendências".
- **Evidência:** cálculo acima. O cabeçalho da Diretoria e o topo da vitrine já trocam a cor do anel (`diretoria-layout.ts:103`, `vitrine.ts:282`); a faixa de conexão ficou sem essa regra.
- **Recomendação:** em `faixa-conexao.ts`, acrescentar `.faixa :focus-visible { outline-color: var(--feira-sobre-primaria); }`, o mesmo padrão já usado nos outros dois lugares.
- **Esforço:** P
- **Confiança:** Alta (cálculo). A visibilidade real em tela de celular não foi testada.

### UX-004 — Botão desabilitado quase igual ao normal

- **Severidade:** Média
- **Perfis afetados:** Diretoria (paginação); qualquer tela com botão desabilitado
- **Onde:** `shared/ui/botao.ts:61-64` (`opacity: 0.85`); uso em `admin/associados/lista-associados.ts:116-117` e `admin/cobranca/cobrancas.ts:229` ("Anterior" na primeira página). Rotas: `/diretoria/associados`, `/diretoria/cobranca`.
- **Critério:** Heurística: feedback de estado.
- **O que acontece:** o único sinal visual de desabilitado é 15% de transparência, mais um cursor que não existe em tela de toque. O token `--feira-desabilitado` está definido em `tokens.css:14` e descrito em `ux-tokens.md`, mas nenhum componente o usa (busca em `frontend/src`: só a definição). O mesmo atributo `disabled` serve também para "carregando", caso em que o texto muda para "Aguarde...".
- **Por que importa na feira:** quem toca em "Anterior" na página 1 não vê resposta e não sabe o motivo.
- **Evidência:** `botao.ts:61-64`; busca por `feira-desabilitado` sem usos.
- **Recomendação:** distinguir "desabilitado" de "carregando" (por exemplo, uma classe só para o primeiro) e aplicar o token. Alternativa mais simples para a paginação: não mostrar "Anterior" na primeira página nem "Próxima" na última.
- **Esforço:** P
- **Confiança:** Alta no código; Média na percepção (15% de transparência pode ser perceptível em alguns aparelhos).

### UX-005 — Foco não volta ao fechar o diálogo; dois diálogos duplicados

- **Severidade:** Média
- **Perfis afetados:** Feirante (Recusar, Marcar como paga), Diretoria (suspender, redefinir PIN, baixa)
- **Onde:** `shared/ui/dialogo-confirmacao.ts:97-98` (só leva o foco ao abrir), `:115-130` (a armadilha de foco só considera `button, input, select, textarea`). Duplicata: `admin/associados/dialogo-redefinir-pin.ts:26` com a própria implementação.
- **Critério:** WCAG 2.4.3 Ordem do foco.
- **O que acontece:** ao fechar, o código não devolve o foco ao botão que abriu o diálogo. Como o diálogo é removido da tela por `@if`, o foco cai no início da página. Se um diálogo tiver um link no conteúdo extra, o Tab sai do diálogo. O diálogo de redefinir PIN é uma cópia separada, que não recebe as correções do outro.
- **Por que importa na feira:** quem recusa uma reserva na tela de rolagem longa perde o lugar e precisa rolar de novo até onde estava.
- **Evidência:** `dialogo-confirmacao.ts` (sem `ngOnDestroy` nem guarda do elemento anterior).
- **Recomendação:** guardar `document.activeElement` ao abrir e devolvê-lo ao destruir; incluir `a[href]` e `[tabindex]` na lista de focáveis; fazer o diálogo de redefinir PIN usar o `DialogoConfirmacao` com o campo de PIN no slot.
- **Esforço:** M
- **Confiança:** Alta sobre o que o código não faz; Média sobre o efeito exato (não testei em navegador).

### UX-006 — Troca de tela não move nem anuncia o foco

- **Severidade:** Média
- **Perfis afetados:** Feirante, Cliente e Diretoria que usam leitor de tela ou teclado
- **Onde:** `app.config.ts:11` (`provideRouter` sem tratamento de foco); só duas telas têm `<h1 tabindex="-1">` (`feirante/comunicados/comunicados.ts:24`, `admin/comunicados/comunicados-diretoria.ts:59`), e nada as liga à navegação. Todas as rotas têm `title` (`app.routes.ts`).
- **Critério:** WCAG 2.4.3 Ordem do foco e 4.1.3 Mensagens de status.
- **O que acontece:** ao tocar num link, o link some com a tela antiga e o foco volta ao início do documento. O leitor de tela não recebe aviso de que a página mudou.
- **Por que importa na feira:** afeta quem tem baixa visão e usa leitor de tela, perfil que os guias da associação não excluem.
- **Evidência:** `app.config.ts`; ausência de qualquer escuta de `NavigationEnd` com `focus()` fora de `diretoria-layout.ts`, que só busca avisos.
- **Recomendação:** um pequeno serviço, sem biblioteca, que a cada `NavigationEnd` leva o foco ao `h1` da `main` (com `tabindex="-1"`). As telas já têm `h1`.
- **Esforço:** M
- **Confiança:** Média (inferida; não testei com leitor de tela).

### UX-007 — Busca vem depois de três blocos informativos

- **Severidade:** Média
- **Perfis afetados:** Cliente
- **Onde:** `vitrine/vitrine.ts:96` (avisos da feira), `:99-140` (cartão "Próxima feira", lista de dias e lista de mudanças), `:142` (busca), `:154` e `:166` (filtros). Rota: `/`.
- **Critério:** Heurística: carga cognitiva e uma tarefa por tela.
- **O que acontece:** quem abre a vitrine para achar um produto atravessa o topo, os avisos, o cartão da próxima feira e as listas de dias e de mudanças antes do campo de busca. O tamanho desses blocos varia com os dados.
- **Por que importa na feira:** o cliente chega pelo celular e muitas vezes quer só saber se o produto está lá.
- **Evidência:** ordem dos blocos no template. Não vi a tela completa com dados reais; a captura que tenho começa nos filtros.
- **Recomendação:** não mudar nada antes de medir. Se a busca ficar abaixo da primeira tela em 360×640, recolher "Dias e horários" num bloco que abre ao toque e deixar só a próxima feira visível.
- **Esforço:** P
- **Confiança:** Baixa (hipótese de ordem, sem medida de altura).

### UX-008 — Dois botões de copiar Pix e um rótulo com duas ações

- **Severidade:** Média
- **Perfis afetados:** Feirante (mensalidades) e Cliente (acompanhar reserva)
- **Onde:** `feirante/mensalidades/mensalidades.ts:66` ("Copiar chave Pix"), `:130` ("Copiar Pix com valor"), `:149` ("Informar pagamento / Enviar no WhatsApp"); mesma dupla em `vitrine/acompanhar-reserva.ts:184,189`.
- **Critério:** Heurística: linguagem e carga cognitiva.
- **O que acontece:** a mesma tela oferece dois botões de copiar com nomes parecidos e sem dizer qual usar. O botão do WhatsApp junta duas ideias com uma barra: informar o pagamento e abrir uma conversa.
- **Por que importa na feira:** o feirante paga a mensalidade no celular, entre um cliente e outro, e quem copia a chave errada digita o valor à mão.
- **Evidência:** rótulos acima.
- **Recomendação:** quando houver Pix com valor, destacá-lo e rebaixar a chave a um texto pequeno ("Ou copie só a chave"). Trocar o rótulo do WhatsApp por uma ação só ("Avisar a Diretoria no WhatsApp") e deixar claro, em frase curta acima, que isso registra o pagamento como informado.
- **Esforço:** P
- **Confiança:** Média (rótulos lidos; a confusão real depende de teste).

### UX-009 — Estado dito duas vezes

- **Severidade:** Baixa
- **Perfis afetados:** Feirante e Cliente com leitor de tela
- **Onde:** `shared/ui/campo-pin.ts:29-33` (`aria-pressed` e rótulo Mostrar/Ocultar); `alternar-disponibilidade.ts:16` (`aria-pressed` e rótulo que muda); `feirante/comunicados/comunicados.ts:57-59` (`aria-expanded` e rótulo Ler/Fechar).
- **Critério:** WCAG 4.1.2 Nome, função, valor.
- **O que acontece:** quando o rótulo já muda (Mostrar vira Ocultar), acrescentar `aria-pressed` faz o leitor dizer algo como "Ocultar, botão pressionado", que soa contraditório.
- **Por que importa na feira:** é pequeno, mas confunde justamente quem já depende do leitor.
- **Evidência:** código acima.
- **Recomendação:** em cada controle, escolher um só mecanismo: rótulo fixo com `aria-pressed`, ou rótulo que muda sem `aria-pressed`. Vale decidir junto com UX-002.
- **Esforço:** P
- **Confiança:** Média (padrão conhecido; não testei com leitor).

### UX-010 — Vários botões "Ler" sem contexto

- **Severidade:** Baixa
- **Perfis afetados:** Feirante com leitor de tela
- **Onde:** `feirante/comunicados/comunicados.ts:52-60`. Rota: `/comunicados`.
- **Critério:** WCAG 2.4.6 Títulos e rótulos.
- **O que acontece:** cada comunicado tem um botão chamado só "Ler" ou "Fechar". A lista de botões do leitor mostra "Ler, Ler, Ler". Na Diretoria o problema foi resolvido com texto oculto (`cobrancas.ts:196-199`); aqui não.
- **Por que importa na feira:** impede quem usa leitor de saber qual comunicado abrirá.
- **Evidência:** código acima.
- **Recomendação:** o mesmo padrão da Diretoria: `Ler <span class="oculto">{{ c.titulo }}</span>`.
- **Esforço:** P
- **Confiança:** Alta (código).

### UX-011 — `aria-label` em `<p>` sem papel

- **Severidade:** Baixa
- **Perfis afetados:** Cliente e Feirante com leitor de tela
- **Onde:** `vitrine/reservar.ts:87,129`; `vitrine/acompanhar-reserva.ts:128,187,195`; `feirante/mensalidades/mensalidades.ts:64,137`.
- **Critério:** WCAG 4.1.2.
- **O que acontece:** o código da reserva, o link e a chave Pix são `<p>` com `aria-label`. Em elemento sem papel o rótulo não é anunciado de forma confiável, então o leitor pode ler a chave sem dizer o que ela é.
- **Por que importa na feira:** o código da reserva é o que o cliente mostra na banca.
- **Evidência:** linhas acima. O arquivo de exceções do `axe` está vazio (`e2e/testes/acessibilidade-excecoes.json`), o que sugere que a equipe não vê essa regra acusar o caso; não rodei o e2e e não afirmo que o leitor falhe.
- **Recomendação:** trocar por um rótulo visível ou por texto oculto ao lado: `<span class="oculto">Código da reserva:</span>`.
- **Esforço:** P
- **Confiança:** Baixa (hipótese; depende do leitor de tela).

### UX-012 — Dez paradas de Tab antes do conteúdo, sem atalho

- **Severidade:** Baixa
- **Perfis afetados:** Diretoria com teclado
- **Onde:** `admin/diretoria-layout.ts:34-62` (cabeçalho com "Minha conta" e "Sair" e menu com 8 links). Não há "pular para o conteúdo" em nenhuma tela (busca por `skip`, `pular`, `ir para o conteúdo` sem resultados).
- **Critério:** WCAG 2.4.1 Ignorar blocos.
- **O que acontece:** a cada tela nova, quem navega por teclado passa por 10 elementos para chegar ao conteúdo. O critério é atendido tecnicamente pelos marcos (`header`, `nav` com nome, `main`), então é melhoria, não falha.
- **Por que importa na feira:** é a Diretoria, em computador, onde esse uso é mais provável.
- **Evidência:** código acima.
- **Recomendação:** um link "Ir para o conteúdo" visível ao receber foco, no início do layout da Diretoria. Só vale se a Diretoria usar teclado (ver perguntas).
- **Esforço:** P
- **Confiança:** Alta (código).

### UX-013 — "Principal" usado para duas coisas

- **Severidade:** Baixa
- **Perfis afetados:** Diretoria
- **Onde:** `admin/cobranca/cobrancas.ts:115` ("Gerar mensalidades"), `:135` (filtro selecionado vira `principal`), `:196` ("Dar baixa" em cada linha); `dialogo-redefinir-pin.ts:33-49` (opção escolhida vira `principal`).
- **Critério:** Heurística: consistência.
- **O que acontece:** o estilo verde cheio significa "a ação desta tela", "filtro escolhido" e "opção escolhida". Numa lista de 20 cobranças aparecem 20 botões verdes cheios, e o filtro ativo fica com a mesma força que a ação principal.
- **Por que importa na feira:** dilui a hierarquia que UX-001 pede para reforçar.
- **Evidência:** código acima.
- **Recomendação:** para filtros e opções escolhidas, usar o selo de seleção já usado na vitrine (cor cheia mais "check"), sem reutilizar o botão principal. Decidir depois de UX-001.
- **Esforço:** M
- **Confiança:** Média.

### UX-014 — Um campo de texto por produto no formulário de reserva

- **Severidade:** Baixa
- **Perfis afetados:** Cliente
- **Onde:** `vitrine/reservar.ts:166-190`. Rota: `/bancas/:id/reservar`.
- **Critério:** Heurística: carga cognitiva e uma mão.
- **O que acontece:** cada produto disponível vira um campo de 56 px com rótulo, dica de preço e "Deixe em branco se não quer", digitado em teclado decimal. Com 2 produtos (captura `cliente-reservar.png`) funciona bem. Com 15 produtos o formulário fica muito longo antes do nome e do botão.
- **Por que importa na feira:** o cliente reserva em pé na fila de outra banca.
- **Evidência:** código; captura com 2 produtos.
- **Recomendação:** não mudar antes de saber quantos produtos uma banca típica tem. Se passar de uns 8, avaliar a rolagem até o botão (por exemplo, o total e o botão "Reservar" fixos no rodapé).
- **Esforço:** M
- **Confiança:** Baixa (hipótese; depende do número de produtos real).

## 4.1 Correções aplicadas (2026-12-20)

| Achado | Situação | O que mudou |
|---|---|---|
| UX-001 | Aplicado | `variante="principal"` em Confirmar e Marcar como retirada (`reserva.ts`), Reservar (`reservar.ts`), Reservar produtos (`banca-publica.ts`), Novo produto (`meus-produtos.ts`) e Salvar (`produto.ts`, `minha-banca.ts`, `pix-da-banca.ts`, `posicao-dos-boxes.ts`). O padrão do `Botao` não mudou. |
| UX-002 | Aplicado | `alternar-disponibilidade.ts`: o botão ganhou a dica visual "Toque para trocar" (`aria-hidden`, então o nome lido pelo leitor de tela e os testes e2e não mudam). A largura do botão foi mantida a de antes (a dica quebra em "Toque para / trocar"), então o nome do produto não perde espaço; o botão fica mais alto. Redação e altura ainda precisam do teste em campo (tarefa 1 do roteiro). |
| UX-003 | Aplicado | `faixa-conexao.ts`: anel de foco branco dentro das faixas escuras. |
| UX-010 | Aplicado | `comunicados.ts`: o botão "Ler" leva o título do comunicado em texto oculto. |
| UX-004 | Aplicado | `botao.ts`: botão desabilitado fica cinza (`--feira-desabilitado`, fundo neutro, cursor bloqueado) e o carregamento mantém a cor da variante. Nova entrada `desabilitado` no `Botao`; paginação (`lista-associados`, `cobrancas`), `posicao-dos-boxes` e `avisos-de-reserva` passam a usá-la. Antes, o `[attr.disabled]` externo disputava o atributo com o binding interno do `Botao`. |
| UX-005 | Aplicado | `dialogo-confirmacao.ts`: guarda quem tinha o foco ao abrir e devolve o foco ao fechar; a armadilha de Tab passa a incluir links e `tabindex`. `dialogo-redefinir-pin.ts` agora usa o diálogo comum (a escolha Gerar/Digitar entra pelo slot), o que remove a cópia. Mesmo seletor, entradas e saídas. |
| UX-006 | Aplicado | Novo `core/navegacao/foco-na-rota.ts`: a cada troca de tela leva o foco ao `h1` da `main` (com `tabindex="-1"`). Não age na primeira carga nem quando só muda query ou fragmento. Sem biblioteca. Não testado com leitor de tela. |
| UX-008 | Aplicado | Quando há Pix com valor na tela, o botão da chave passa a dizer "Copiar só a chave Pix" (mensalidades e acompanhar reserva); sem Pix com valor continua "Copiar chave Pix". O link do WhatsApp deixou de juntar duas ações com barra: "Informar pagamento no WhatsApp". Não mudei a ordem nem criei a frase extra: a tela já tem "A Diretoria vai conferir..." logo abaixo. Atualizei o PRD (D2 e nota na US-18), os planos e o guia com o rótulo novo do WhatsApp e uma nota sobre "Copiar só a chave Pix". |
| UX-007 | Aplicado | `vitrine.ts`: os avisos da feira passaram a vir depois da busca e dos filtros, por decisão da associação. Com 3 dias, 1 mudança e 2 avisos a 360×640, a busca saiu de 1063 px para 636 px. Ela ainda começa na borda da primeira tela (640 px), então só aparece inteira com uma rolagem curta. O cabeçalho verde e o cartão "Próxima feira", com a lista de dias e as mudanças, continuam acima da busca. Quem busca não atravessa mais os avisos; quem quer ler os avisos precisa rolar. |
| UX-012 | Aplicado | `diretoria-layout.ts`: link "Ir para o conteúdo" como primeiro item, visível só ao receber foco (anel amarelo sobre o cabeçalho escuro); Enter leva o foco ao `main` sem mudar a URL. No navegador, a primeira parada de Tab é o atalho. Captura: `imagens/revisao-ux/10-atalho-conteudo.png` (sem foco em cima, com foco embaixo). |
| UX-009 | Aplicado | Regra adotada: se o rótulo diz a **ação** (Mostrar/Ocultar, Ler/Fechar), o controle não leva `aria-pressed` nem `aria-expanded`. Removidos de `campo-pin.ts` e de `comunicados.ts` (também o `aria-controls`). `alternar-disponibilidade.ts` **mantém** `aria-pressed`: ali o rótulo mostra o **estado** (Disponível), os dois dizem a mesma coisa e o atributo avisa que é um alternador. Revisão do UX-002 junto: sem mudança de tela; a decisão ficou registrada no comentário do componente. O texto da dica "Toque para trocar" ainda precisa do teste de campo. |
| UX-013 | Aplicado | Nova variante `selecionado` no `Botao` (cor cheia, 48 px, sem largura total) para filtro e opção escolhida, sempre com o ícone "confere". Usada nos filtros de `cobrancas.ts` e nas opções Gerar/Digitar de `nova-conta`, `novo-associado` e `dialogo-redefinir-pin`. "Dar baixa" e "Gerar mensalidades" continuam `principal`. Efeito extra: a opção escolhida não fica mais 8 px mais alta que a outra. Captura: `imagens/revisao-ux/11-cobranca-selecionado.png`. |
| UX-014 | Aplicado | Você informou que a maioria das bancas passa de 8 produtos. `reservar.ts`: a área do botão "Reservar" ficou fixa no rodapé (`position: sticky`), com um resumo "N produtos · total R$ X" (só visual, `aria-hidden`, porque o total já é anunciado acima). Medição antes: botão a 1247 px com 2 produtos, 2201 px com 8 e 3314 px com 15. No navegador a 360×640 com 15 produtos o botão fica sempre visível e o campo em foco no fim do formulário não fica coberto pela barra. A barra ocupa cerca de 100 px dos 640. Captura: `imagens/revisao-ux/12-reservar-botao-fixo.png`. |
| UX-011 | **Não aplicado** | Os testes e2e localizam o código da reserva e a chave Pix por `getByLabel` (`minhas-reservas`, `pix-da-banca`, `reserva`, `vitrine-por-dia`) e há um teste unitário que usa o mesmo `aria-label`. Trocar o rótulo exige ajustar esses testes e rodar o e2e, que não roda neste ambiente. O achado também tem confiança baixa. |

Verificação: 734 testes unitários passam (51 arquivos) com as quatro primeiras correções. E2E completo contra a stack do Docker Compose (nginx, backend e PostgreSQL), com as quatro correções: **195 passaram e 1 falhou**. A falha é `pwa-instalavel` no projeto celular (`in-incognito`: o Chrome do teste roda em contexto anônimo e o Chrome não permite instalar nele); a versão anterior às correções falha do mesmo jeito neste ambiente. O `acessibilidade-axe` passou nos dois projetos, em todas as rotas, sem exceções. Como o backend exige JDK 25 e o ambiente tem o 21, compilei o jar no contêiner de build do projeto e a stack usou o jar e o frontend já compilados, sem alterar nenhum arquivo do projeto. Capturas antes e depois, com os mesmos dados simulados, em `docs/imagens/revisao-ux/`.

**Imagens dos guias (2026-12-20):** regerei as 45 imagens de `docs/imagens/guias/` com o gerador oficial (`e2e/telas-dos-guias`), numa stack nova, com todas as correções desta revisão. Como a fonte do sistema deste ambiente é a Inter (mais larga que a das imagens anteriores), o texto das telas quebra de forma um pouco diferente; por exemplo, "Carteirinha" aparece em duas linhas na barra inferior do feirante. Para ter a fonte da sua máquina, rode o gerador lá (`e2e/telas-dos-guias/README.md`). Na captura, "Carteirinha" quebra em duas linhas por causa da fonte do sistema deste ambiente; acontece igual antes e depois e não aparece nas capturas oficiais do guia.

![Reserva do feirante, antes e depois](imagens/revisao-ux/1-reserva-feirante.png)

![Foco na faixa sem conexão, antes e depois](imagens/revisao-ux/5-foco-faixa.png)

![Botão de disponibilidade, antes e depois](imagens/revisao-ux/6-disponibilidade.png)

Depois de UX-004 e UX-005: 736 testes unitários passam (52 arquivos, dois testes novos em `dialogo-confirmacao.spec.ts`). Medi no navegador, com dados simulados: ao fechar o diálogo com Esc, o foco antes ia para o `body` e agora volta para "Redefinir PIN de Associado 1". E2E completo de novo, com as seis correções: **195 passaram e 1 falhou**, o mesmo `pwa-instalavel` (celular, `in-incognito`) de antes, ambiental. O `cobranca-por-dia` não rodou no conjunto por depender desse projeto; rodado à parte, passou.

![Paginação com "Anterior" desabilitado, antes (em cima) e depois (embaixo)](imagens/revisao-ux/7-paginacao.png)


UX-006: 737 testes unitários passam. No navegador, ao tocar num link da página inicial, o foco foi do `body` para o `h1` "Entrar". E2E completo de novo: 195 passaram, 1 falhou (o mesmo `pwa-instalavel`, ambiental).

![Vitrine: avisos antes (à esquerda) e depois (à direita) de mudar de lugar](imagens/revisao-ux/8-vitrine-avisos.png)

Página completa depois da mudança: os avisos seguem na vitrine, logo abaixo da busca e dos filtros (`imagens/revisao-ux/9-vitrine-pagina-completa.png`).

UX-014: 738 testes unitários passam (um novo); e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

UX-013: 737 testes unitários passam; e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

UX-009: 737 testes unitários passam; e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

UX-012: 737 testes unitários passam; e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

UX-007: 738 testes unitários passam; e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

UX-008: 738 testes unitários passam; e2e completo de novo com o mesmo resultado (195 passaram, 1 falha ambiental).

## 4.2 Segunda rodada: jornadas da Diretoria (2026-12-20)

Só diagnóstico: nada foi alterado. Método: leitura de código, na mesma régua da primeira rodada. Nenhum item foi testado com leitor de tela.

**O que já está bom:** os diálogos de risco (suspender, desligar acesso, estornar, cancelar) dizem o que acontece; "Cancelar lançamento" usa "Voltar" como saída, o que evita confundir os dois "cancelar"; os campos de dar baixa limitam a data a hoje e avisam para não escrever dado de terceiros; o aviso de comunicado público aparece na hora em que se escolhe "Todo mundo"; o botão de dar baixa leva o nome do associado em texto oculto.

| ID | Severidade | Tela | Critério | Título curto |
|---|---|---|---|---|
| UX-015 | Média | `cobrancas.ts` (gerar mensalidades) | Heurística: feedback de estado | O botão diz "Gerando..." enquanto só carrega a prévia |
| UX-016 | Média | `comunicados-diretoria.ts` | Heurística: hierarquia visual | "Novo comunicado" e "Publicar" saem como botão secundário |
| UX-017 | Média | `comunicados-diretoria.ts` | Estado nunca só por cor | Filtros de situação marcam o escolhido só pela cor |
| UX-018 | Baixa | `cobrancas.ts` (nova taxa) | Heurística: carga cognitiva | Escolher o associado numa lista simples com todos os nomes |
| UX-019 | Baixa | `comunicados-diretoria.ts` | WCAG 4.1.2 | "Ver quem não leu" repete o estado (rótulo e `aria-expanded`) |
| UX-020 | Baixa | `detalhe-associado.ts` | Heurística: ordem das tarefas | Ficha longa: o que a Diretoria mais consulta (cobrança) vem depois de status e acesso |

### UX-015 — O botão diz "Gerando..." enquanto só carrega a prévia

- **Onde:** `cobrancas.ts:256-258` (`textoCarregando="Gerando..."` com `[carregando]="executando() || carregandoPrevia()"`) e `:660-671`.
- **O que acontece:** ao abrir "Gerar mensalidades", e a cada troca de mês, o botão de confirmar fica desabilitado e mostra "Gerando..." enquanto a prévia carrega. Nada está sendo gerado ainda. Quem lê "Gerando..." pode achar que a ação já começou, ou desistir e tocar de novo.
- **Por que importa:** é a ação que cria cobrança para todos os associados.
- **Recomendação:** separar os dois estados: com a prévia carregando, o botão fica desabilitado (variante nova `desabilitado`) e continua dizendo "Gerar mensalidades"; "Gerando..." só durante a geração. Pode ficar uma linha "Calculando..." no lugar da prévia.
- **Esforço:** P. **Confiança:** Alta (código).

### UX-016 — "Novo comunicado" e "Publicar" saem como botão secundário

- **Onde:** `comunicados-diretoria.ts:132` (`Publicar`/`Salvar`) e `:138` (`Novo comunicado`), sem `variante`.
- **O que acontece:** é o mesmo defeito do UX-001: a ação que a tela existe para fazer sai de contorno. Fora da lista corrigida.
- **Recomendação:** `variante="principal"` nos dois.
- **Esforço:** P. **Confiança:** Alta.

### UX-017 — Filtros de situação marcam o escolhido só pela cor

- **Onde:** `comunicados-diretoria.ts:285-300` (`.filtro[aria-pressed='true']` só troca fundo e cor).
- **O que acontece:** o filtro escolhido fica verde cheio, sem ícone. A vitrine e a cobrança (UX-013) já juntam o "confere". Aqui, quem não distingue bem as cores depende só da diferença de tom, o que quebra a regra "estado nunca só por cor" (`docs/ux-tokens.md`).
- **Recomendação:** trocar o botão artesanal pelo `Botao` com `variante="selecionado"` e o ícone "confere", como na cobrança.
- **Esforço:** P. **Confiança:** Alta.

### UX-018 — Escolher o associado numa lista simples com todos os nomes

- **Onde:** `cobrancas.ts:316-325` e `:710-720` (carrega todas as páginas de 50 e põe tudo num `<select>`).
- **O que acontece:** com centenas de associados, o `<select>` vira uma lista longa sem busca. No computador dá para digitar a inicial; no celular, a lista nativa rola muito.
- **Recomendação:** não mudar antes de saber quantos associados a feira tem. Se passar de uns 100, trocar por campo de busca com lista curta.
- **Esforço:** M. **Confiança:** Baixa (depende do número real).

### UX-019 — "Ver quem não leu" repete o estado

- **Onde:** `comunicados-diretoria.ts:~144-150` (`aria-expanded` e rótulo "Fechar a leitura"/"Ver quem não leu").
- **O que acontece:** o mesmo padrão que corrigi no UX-009 para os comunicados do feirante. Aqui ficou como estava, porque `painel-de-leitura.spec.ts` (e2e) confere o `aria-expanded`.
- **Recomendação:** aplicar a regra do UX-009 (rótulo de ação, sem atributo de estado) e ajustar esse teste. Ou manter, se a Diretoria preferir o atributo.
- **Esforço:** P. **Confiança:** Média.

### UX-020 — Ficha longa: cobrança vem depois de status e acesso

- **Onde:** `detalhe-associado.ts`: ordem das seções (Dados, Foto, Status, Acesso, Cobrança, Boxes, Dias, Histórico).
- **O que acontece:** a Diretoria abre a ficha, na maioria das vezes, para ver se o associado deve e dar baixa. A seção Cobrança é a 5ª e o único atalho é "Ver lançamentos". Antes dela vêm dois botões de risco (Suspender, Desligar acesso), um deles vermelho cheio.
- **Recomendação:** não mudar sem saber o que a Diretoria mais faz ali. Se for cobrança, subir "Cobrança" para logo abaixo do título, e deixar as ações de risco no fim.
- **Esforço:** P. **Confiança:** Baixa (hipótese de uso).

**Correções aplicadas (UX-015, UX-016 e UX-017):**

| Achado | O que mudou |
|---|---|
| UX-015 | `DialogoConfirmacao` ganhou a entrada `desabilitado` (bloqueia só o botão de confirmar, sem texto de espera). Em "Gerar mensalidades", a prévia carregando só desabilita o botão, que segue dizendo "Gerar mensalidades"; "Gerando..." fica só para a geração. Teste novo no `cobranca.spec.ts`. |
| UX-016 | `variante="principal"` em "Novo comunicado" e "Publicar/Salvar". |
| UX-017 | Os filtros de situação usam `Botao` com `variante="selecionado"` e o ícone "confere"; saiu o CSS próprio `.filtro`. Captura: `imagens/revisao-ux/13-comunicados-diretoria.png` (antes em cima, depois embaixo). |

738 testes unitários passam; e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

**Correções aplicadas (UX-019 e UX-020):**

| Achado | O que mudou |
|---|---|
| UX-019 | A regra do UX-009 (rótulo de ação, sem `aria-expanded`) agora vale também em "Ver quem não leu" (comunicados da Diretoria), "Ver comprovante" (cobrança da Diretoria) e "Ler/Fechar" dos avisos da vitrine. O "Anexar/Ver ou trocar comprovante" do feirante mantém `aria-expanded`, porque o rótulo dele não muda ao abrir. Ajustei três testes unitários e dois e2e (`painel-de-leitura`, `comunicados-visitante`). |
| UX-020 | `detalhe-associado.ts`: a seção Cobrança subiu para logo abaixo do título (antes de Dados, Status e Acesso). Só mudei a ordem. Era hipótese; confirme com a Diretoria o que mais se faz na ficha. |

738 testes unitários passam; e2e completo de novo com o mesmo resultado (195 passaram, 1 falha ambiental).
**Correção aplicada (UX-018):** você informou que pode haver centenas de associados. Em "Nova taxa", quando a lista passa de 15 nomes, aparece o campo "Procurar pelo nome" acima do seletor. Ele filtra sem diferenciar maiúsculas nem acentos ("jose" acha "José Ângelo"), mostra "N de M nomes" (ou "Nenhum nome encontrado.") e mantém na lista o associado já escolhido. Com 15 nomes ou menos, nada muda. O seletor e o rótulo "Associado" continuam os mesmos, então os testes e2e não mudaram. Sem biblioteca. Captura com 200 nomes: `imagens/revisao-ux/14-taxa-busca-por-nome.png`. 739 testes unitários passam (um novo); e2e completo com o mesmo resultado (195 passaram, 1 falha ambiental).

**Com isso, os vinte achados das duas rodadas estão tratados**, exceto UX-011 (não aplicado, com motivo).

**Não encontrei problema** em `novo-associado.ts` além do que já foi corrigido (UX-013): foco no primeiro erro, rótulos, `legend`, aviso de que o PIN aparece uma vez e botão principal correto.

## 5. Causas raiz compartilhadas

| Componente ou arquivo | Gera |
|---|---|
| `shared/ui/botao.ts` | UX-001 (padrão secundário), UX-004 (desabilitado), UX-013 (principal com dois sentidos) |
| `shared/ui/dialogo-confirmacao.ts` e `dialogo-redefinir-pin.ts` | UX-005 |
| `shared/ui/faixa-conexao.ts` e `base.css` (anel de foco global) | UX-003 |
| Padrão "rótulo que muda + `aria-*`" em três componentes | UX-009 e parte de UX-002 |
| Rotas sem tratamento de foco (`app.config.ts`) | UX-006 |

## 6. Plano sugerido em três ondas

1. **Rápido e barato (ajustes de uma linha ou de um arquivo):** UX-001, UX-003, UX-010, UX-011.
2. **Próxima fatia (precisa decidir texto ou padrão):** UX-002 e UX-009 juntos, UX-004, UX-005, UX-006, UX-008, UX-013.
3. **Depende de teste em campo ou de dado real:** UX-007, UX-014, UX-012. Também a decisão final sobre UX-002.

## 7. Perguntas em aberto

1. O estilo secundário como padrão do `Botao` foi uma decisão (por exemplo, para não ter dois botões cheios na mesma tela) ou falta de marcação? Isso muda a recomendação de UX-001.
2. Quantos produtos uma banca típica tem? Isso decide UX-014.
3. A Diretoria usa mais celular ou computador, e com teclado? Isso decide UX-012 e o peso de UX-003.
4. Há feirantes ou clientes que usam leitor de tela, ou a associação quer apenas garantir a conformidade? Isso decide a prioridade de UX-006, UX-009 e UX-011.
5. O `docs/ux-tokens.md` lista `--feira-desabilitado` como token em uso. Foi intenção aplicá-lo ao botão desabilitado?
6. Quais telas as jornadas 8, 9 e 10 (Diretoria) merecem uma segunda rodada de leitura? Elas ficaram só parcialmente cobertas.

## 8. O que só teste com pessoas, ao ar livre, pode responder

Roteiro curto, com 4 a 6 feirantes e 4 a 6 clientes, celular de entrada, sol direto, sem treino prévio:

| # | Tarefa | O que medir |
|---|---|---|
| 1 | Feirante: "acabou o tomate, avise a vitrine" | Tempo até marcar indisponível; se toca no botão sem ajuda (UX-002); toques errados |
| 2 | Feirante: "chegou uma reserva, aceite-a" | Qual botão procura primeiro; se hesita entre Confirmar e Recusar (UX-001) |
| 3 | Feirante: "pague a mensalidade deste mês" | Qual botão de copiar usa; se entende "Informar pagamento / Enviar no WhatsApp" (UX-008) |
| 4 | Cliente: "ache onde vender pão e reserve 2" | Tempo até a busca; rolagem até o botão de reservar (UX-007, UX-014) |
| 5 | Qualquer um: ler a tela ao sol | Texto que não consegue ler; se o estado (verde, cinza, vermelho) se distingue sem ajuda |
| 6 | Feirante: "reconecte e confira o que ficou pendente" com a rede cortada | Se encontra "Ver pendências" na faixa escura (UX-003) |

Registrar para cada tarefa: concluiu sozinho (sim ou não), tempo, erros e o que disse em voz alta.

