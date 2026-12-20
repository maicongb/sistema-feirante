# Raciocínio de design do prompt

Este documento explica **por que** o prompt de `01-prompt-estruturado.md` é como é. Cada decisão tem o problema que resolve, a alternativa descartada e o risco que sobra.

## 0. O que sustentou as decisões (e o que não)

Li antes de escrever: `AGENTS.md`, `docs/ux-tokens.md` (contraste, princípios), o PRD (RNF-USA, RNF-CON, RNF-RES), a estrutura de `frontend/src/app` (existem `shared/ui`, `acessibilidade.spec.ts`, `tokens-ux.spec.ts`) e o `README` (o e2e inclui `acessibilidade-axe`).

**Não** abri as telas, não rodei nenhum teste e não avaliei nenhum componente. Nada no prompt afirma que o sistema tem ou não tem problema. O prompt só instrui quem for executar a revisão.

## 1. Decisões gerais

### 1.1 Tags XML em vez de títulos em Markdown
- **Problema:** o prompt mistura instruções, material de referência e formato de saída. Se tudo é texto corrido, o modelo pode tratar um exemplo como ordem, ou uma ordem como dado.
- **Decisão:** cada parte fica em uma tag com nome (`<contexto>`, `<dados>`...). Os limites ficam inequívocos e dá para citar ("conforme <severidade>").
- **Alternativa descartada:** títulos `##`. Funcionam, mas o prompt contém blocos Markdown e listas dentro das seções; as tags evitam ambiguidade de aninhamento.
- **Risco restante:** nenhum de correção. O custo é leitura menos amigável para humanos, mitigado pelo mapa de partes no fim do arquivo 01.

### 1.2 Prompt longo, de propósito
- **Problema:** um prompt curto deixa o modelo preencher lacunas com o que é típico, não com o que é verdade neste projeto.
- **Decisão:** aceitar ~1.100 palavras. Cada trecho elimina uma decisão que o modelo tomaria por conta própria.
- **Teste de corte:** se um trecho pudesse ser removido sem mudar a resposta, ele não estaria lá. Tirei, por exemplo, uma explicação do que é WCAG: o papel já pressupõe.
- **Risco restante:** quanto mais regras, mais chance de duas colidirem. Por isso a seção `<verificacao_final>` obriga a conferir contradições.

### 1.3 Ordem das seções
Papel → instrução → contexto → dados → jornadas → critérios → severidade → saída → verificação.
- A instrução vem logo depois do papel porque é o que o modelo mais precisa ter em mente.
- O contexto vem antes dos dados: primeiro entender o mundo, depois ler os arquivos com essa lente.
- O formato de saída vem perto do fim, onde tem mais peso na hora de escrever.

### 1.4 Diagnóstico, não correção
- **Problema:** "o que dá pra melhorar" pode virar edição de código. O `AGENTS.md` diz "gere artefatos claros e revisáveis antes de criar código" e a conversa disse "não faremos nada ainda".
- **Decisão:** dizer, na primeira frase da instrução, que é diagnóstico, e repetir na verificação final ("você alterou algum arquivo além do relatório?").
- **Por que repetir:** uma proibição dita uma vez no início perde força em tarefas longas; a conferência final a reforça.

## 2. Decisões por seção

### 2.1 `<papel>`
- **Decisão:** especialista em WCAG 2.2 *e* em usabilidade mobile de uso operacional, que "só afirma o que viu".
- **Por que dois campos de especialidade:** acessibilidade pura ignora o contexto da feira; usabilidade pura ignora conformidade. O sistema precisa dos dois.
- **Por que a frase da honestidade:** o maior risco de uma revisão é o relatório plausível e não verificado. O papel já planta o comportamento (admitir o que não conseguiu verificar) que depois é cobrado em `<formato_de_saida>`.
- **Descartado:** "você é o melhor especialista do mundo". Elogio não melhora a resposta; a descrição de comportamento melhora.

### 2.2 `<instrucao>`
- **Decisão:** seis passos numerados, na ordem de execução, mais quatro regras de conduta.
- **Passo 1 (ler as decisões antes de avaliar):** sem isso, o revisor "descobre" como falha algo que o projeto decidiu (por exemplo, valores de cor provisórios). Ler primeiro economiza achados falsos.
- **Passo 5 (agrupar por causa raiz):** o sistema tem componentes compartilhados em `shared/ui`. Doze telas com o mesmo botão ruim são um defeito, não doze. Sem a instrução, o relatório infla e esconde o que importa.
- **Passo 6 (o que não verificou):** transforma a incerteza em seção do relatório, em vez de deixá-la escondida em frases vagas.
- **Regra "sem suposição silenciosa":** copiada do `AGENTS.md` (seção 6), para a revisão seguir a mesma disciplina do projeto.
- **Regra "anti-bloat":** idem. Sem ela, o revisor tende a recomendar biblioteca de acessibilidade, redesenho ou modo escuro, o que contraria o MVP e o RNF-CON-04.
- **Regra "não repita o axe":** o `axe` roda no e2e em todas as rotas. Refazer esse trabalho gasta atenção; o valor da revisão está no que a ferramenta não vê.
- **Regra "não invente números":** contraste e tamanho de alvo são facilmente inventados com aparência de precisão. Exigir a origem do número elimina isso.

### 2.3 `<contexto>`
- **Decisão:** três blocos: perfis, premissas de uso, decisões já registradas.
- **Premissas de uso:** a diferença entre uma revisão genérica e uma útil é saber que o usuário está de pé, com uma mão, ao sol, com 4G ruim. Isso muda o que é "grave": alvo pequeno vira alta severidade, e um modal que exige rolagem vira problema real.
- **Decisões já registradas:** servem como linha de base. O revisor deve tratá-las como ponto de partida, e se achar que uma delas está errada, dizer explicitamente. Isso evita dois erros opostos: redescobrir o que já é regra, ou ignorar uma regra que a tela viola.
- **Lacuna conhecida declarada:** o `ux-tokens.md` diz que os valores de cor não foram testados ao ar livre. Colocar isso no contexto impede que o revisor declare "contraste ok ao sol" só porque a razão calculada passa de 7:1. A análise estática dá o piso; a luz do sol pode ficar abaixo.
- **Fora de escopo:** backend, segurança, desempenho, marca. Sem a lista, uma revisão "de layout" escorrega para temas vizinhos, cada um com seu próprio plano e dono.
- **Nomes dos perfis:** os três perfis usam os mesmos nomes do `AGENTS.md` (Diretoria, Feirante, Cliente), para os achados rastrearem direto.

### 2.4 `<dados>`
- **Decisão:** caminhos concretos, em ordem de prioridade, e não "analise o frontend".
- **Por que caminhos:** o prompt será executado mais tarde, possivelmente por outra sessão. Sem os caminhos, ela gasta tempo procurando ou, pior, avalia o que achou primeiro.
- **Por que incluir guias e capturas (`docs/imagens/guias`):** a análise de layout precisa do visual. Código sozinho não mostra hierarquia nem densidade.
- **Por que incluir os guias de uso:** quando o guia diz uma coisa e a tela faz outra, a divergência é um achado de usabilidade. Só aparece se os dois forem lidos.
- **"Se um caminho não existir, diga isso":** evita o modelo improvisar um substituto e apresentá-lo como se fosse o arquivo pedido.
- **Rodar os testes "se for possível":** prefiro evidência de execução a opinião. Mas o ambiente pode não ter Docker (o e2e depende dele), então o prompt aceita leitura de código desde que o limite seja declarado.
- **Campos `[PREENCHER]`:** relatos reais e resultados de campo valem mais do que qualquer análise estática. Deixei o espaço, opcional, para a diretoria poder alimentar.
- **Descartado:** colar o conteúdo dos arquivos dentro do prompt. Ficaria enorme e desatualizado; o prompt aponta para a fonte da verdade.

### 2.5 `<jornadas_prioritarias>`
- **Decisão:** dez jornadas, agrupadas por perfil, com o feirante primeiro.
- **Por que jornadas e não telas:** o usuário não usa "a tela de produtos", usa "marcar produto indisponível quando acabou". Problemas de fluxo (toques demais, retorno confuso) só aparecem seguindo a tarefa.
- **Por que o feirante vem primeiro:** é o perfil mais crítico e o que opera sob pressão. Se o orçamento de atenção do revisor acabar, acaba no perfil menos urgente.
- **Por que a jornada 2 é nomeada como "a mais frequente":** dá peso. A mesma falha de alvo de toque pesa mais num botão tocado cem vezes por dia do que num formulário usado uma vez por mês.
- **Caminho infeliz:** erro de digitação, rede caindo, lista vazia, ação destrutiva. É onde as interfaces falham e onde o caminho feliz não revela nada.
- **Risco restante:** a lista pode não cobrir uma tela importante. Por isso a instrução manda conferir `app.routes.ts`.

### 2.6 `<criterios>`
- **Decisão:** duas réguas, A (WCAG 2.2, organizada em Perceptível/Operável/Compreensível/Robusto) e B (heurísticas de uso adaptadas).
- **Por que WCAG 2.2 e não 2.1:** a 2.2 acrescentou o tamanho mínimo do alvo (2.5.8) e requisitos de foco, ambos centrais num app de uso com uma mão. O projeto já usa 48 px, acima do mínimo de 24 px da 2.2, mas a régua ainda é o parâmetro de referência.
- **Por que "AA como piso e AAA onde o projeto já adotou":** o projeto escolheu 7:1 para texto, que é AAA. Exigir só AA ficaria abaixo da própria meta; exigir AAA em tudo seria irreal.
- **Por que B é separada de A:** uma tela pode passar em toda a WCAG e ainda ser difícil de usar (nome de botão em jargão, dez opções na mesma tela). São problemas diferentes, com correções diferentes.
- **Itens de B escolhidos pelo contexto:** "uma mão", "linguagem" e "leitura ao ar livre" não estão em listas genéricas de heurísticas, mas são os que mais pesam aqui. "Feedback" liga direto ao RNF-RES-03, a regra mais particular do sistema.
- **"O que a análise estática permite inferir":** é uma admissão de limite. Leitura de código não mede brilho de tela nem reflexo.

### 2.7 `<severidade>`
- **Decisão:** quatro níveis, definidos pelo efeito na jornada, não pelo tipo de falha.
- **Por que definir pelo efeito:** a mesma falha de contraste é "baixa" num rodapé e "alta" no botão principal. Severidade por tipo daria ordenação errada.
- **Regra de desempate para o menor nível:** evita a inflação de severidade, que faz tudo parecer urgente e esvazia a priorização.
- **Exemplos entre parênteses:** ancoram a escala. Sem exemplo, cada execução do prompt calibraria de um jeito, e os relatórios não seriam comparáveis.

### 2.8 `<formato_de_saida>`
- **Decisão:** um arquivo em caminho fixo, estrutura fixa, ficha fixa por achado, e um resumo curto no chat.
- **Arquivo e não chat:** o relatório é para ser revisado, versionado e transformado em tickets. Colado no chat, se perde e não entra no diff. Também respeita o `AGENTS.md` ("artefatos claros e revisáveis").
- **Resumo executivo primeiro, em 8 linhas:** quem decide não lê 25 fichas. Precisa saber o veredito e o que fazer primeiro.
- **"O que já está bom":** serve a duas funções. Evita que a equipe desfaça o que funciona, e dá credibilidade ao relatório, porque mostra que o revisor também reconhece acertos, com evidência.
- **Ficha por achado com campos fixos:** campos fixos permitem ordenar, filtrar e converter em ticket sem reescrever. Cada campo tem uma razão:
  - *Onde (arquivo:linha):* sem localização, o achado não é acionável.
  - *Por que importa na feira:* obriga a ligar o problema ao contexto real, e filtra achados sem consequência prática.
  - *Recomendação mínima:* a menor mudança que resolve; combate o redesenho.
  - *Esforço (P/M/G):* permite montar as ondas sem uma segunda rodada.
  - *Confiança:* separa fato de hipótese. É o campo que mais protege contra o relatório plausível e errado.
- **Máximo de 25 achados:** sem limite, o "pode ser bem completo" do pedido original produz dezenas de itens rasos. Com limite, o revisor precisa priorizar.
- **Evidência obrigatória, ou vira pergunta:** transforma a opinião sem prova em pergunta aberta, que é o lugar honesto para ela.
- **Ondas, e não só lista:** a lista diz o que está errado; as ondas dizem o que fazer primeiro. A terceira onda ("depende de teste em campo") reconhece o limite da revisão estática.
- **Roteiro de teste com pessoas (item 8):** a revisão de código não substitui o teste ao ar livre que o RNF-USA-06 já prevê. Pedir o roteiro faz o relatório terminar apontando o próximo passo real, e não fingindo ser conclusivo.
- **"Sem elogios genéricos":** corta enchimento e deixa o relatório curto o bastante para ser lido.

### 2.9 `<verificacao_final>`
- **Decisão:** cinco perguntas de sim/não que o próprio revisor responde antes de entregar.
- **Por que:** é o ponto onde as regras mais fáceis de esquecer (evidência, anti-bloat, não alterar arquivos, cobertura das jornadas) são conferidas. Revisão do próprio trabalho pega erros baratos antes que cheguem à pessoa.
- **Por que perguntas de sim/não:** são verificáveis. "Revise com cuidado" não é.
- **Limite:** autoconferência não substitui revisão humana. Um revisor pode responder "sim" sem ter conferido. Por isso a resposta final ainda exige um humano ler o relatório.

## 3. Decisões sobre as três entregas

| Entrega | Decisão | Motivo |
|---|---|---|
| Prompt estruturado | Arquivo próprio, prompt dentro de bloco `~~~` | O bloco permite copiar sem arrastar o texto explicativo; `~~~` evita conflito com blocos de código internos |
| Comparação | Arquivo separado, com tabela e critérios de medição | A comparação é argumento; deve poder ser lida sem o prompt de 1.100 palavras |
| Raciocínio | Este arquivo | Quem herdar o prompt precisa saber o que pode mudar sem quebrar nada |
| Local | `docs/prompts-revisao-ux/` | O repositório já guarda planos em `docs/`; fica rastreável e revisável |
| Idioma | Português do Brasil | Idioma do projeto, do `AGENTS.md` e dos usuários |

## 4. Riscos e limites do prompt

1. **Nunca foi executado.** A qualidade real só aparece na primeira rodada. Espere ajustar `<dados>` e `<jornadas_prioritarias>`.
2. **Depende de a sessão executora ter acesso ao repositório.** Sem ele, o revisor só terá as capturas em `docs/imagens/guias`.
3. **Pode ainda assim inflar ou deflar severidade.** A escala e o desempate reduzem, não eliminam.
4. **Não substitui teste com pessoas.** Nenhuma análise de código mede legibilidade ao sol nem a confusão de quem nunca usou o app.
5. **Os números do contexto (48 px, 7:1) vêm do PRD e do `ux-tokens.md`.** Se esses documentos mudarem, o `<contexto>` precisa mudar junto; é a manutenção mais provável.
6. **Os caminhos em `<dados>` foram conferidos só como estrutura de pastas.** Eu não abri os arquivos de `e2e/testes/`; por isso o prompt diz "procure o teste com `axe`" em vez de citar o nome.

## 5. Como evoluir o prompt

- Após a primeira execução, anote quais achados foram falsos ou redundantes e acrescente a causa em `<contexto>` ("decisões já registradas").
- Se o relatório vier longo demais, reduza o máximo de achados, não o número de jornadas.
- Para uma fase nova, atualize só `<contexto>` (o que mudou) e `<jornadas_prioritarias>` (o que é novo). O restante deve permanecer estável para os relatórios continuarem comparáveis.
- Guarde cada relatório com data; a comparação entre fases é o maior ganho de um formato fixo.
