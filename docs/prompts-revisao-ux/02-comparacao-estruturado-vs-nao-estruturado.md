# Comparação — prompt não estruturado × prompt estruturado

Mesma tarefa nos dois casos: revisar o layout quanto a acessibilidade e experiência de uso. O prompt estruturado completo está em `01-prompt-estruturado.md`.

## 1. Versão não estruturada

Este é o tipo de pedido que se escreve de primeira, em linguagem natural:

~~~text
Faz uma revisão do layout do sistema da feira pra ver se tá acessível e se
os usuários vão conseguir usar direito. Olha as telas do feirante, do cliente
e da diretoria e me fala o que tá ruim e o que dá pra melhorar. Pode ser
bem completo.
~~~

## 2. Versão estruturada (resumo)

Mesma intenção, organizada em partes (versão completa no arquivo 01):

~~~text
<papel>        especialista em WCAG 2.2 e usabilidade mobile em contexto adverso
<instrucao>    diagnóstico apenas, 6 passos em ordem, regras de conduta
<contexto>     3 perfis, premissas da feira, decisões já registradas, fora de escopo
<dados>        lista de arquivos a ler, testes a rodar, campos opcionais
<jornadas>     10 jornadas por perfil, com caminho infeliz
<criterios>    A) WCAG 2.2  B) heurísticas de uso adaptadas à feira
<severidade>   Bloqueante / Alta / Média / Baixa, com definição
<saida>        1 arquivo, 8 seções, ficha fixa por achado, máx. 25 achados
<verificacao>  checklist de autoconferência antes de entregar
~~~

## 3. Comparação lado a lado

| Dimensão | Não estruturado | Estruturado |
|---|---|---|
| **Tamanho** | ~40 palavras | ~1.100 palavras |
| **Tempo para escrever** | 30 segundos | Escrito uma vez, reaproveitado a cada fase |
| **Papel** | Implícito. O modelo escolhe um tom genérico | Explícito: especialista que só afirma o que verificou |
| **Escopo** | "Telas do feirante, do cliente e da diretoria": quais? Todas? As principais? | 10 jornadas nomeadas, fora de escopo declarado |
| **Contexto** | Ausente. O modelo não sabe de feira, sol, uma mão, 4G | Premissas de uso e decisões já tomadas (48 px, 7:1, estado nunca só por cor) |
| **Dados** | Ausentes. O modelo pode "revisar" de memória ou chutar | Lista de arquivos e testes, na ordem de prioridade |
| **Critério de avaliação** | "Acessível" e "usar direito" ficam a cargo do modelo | WCAG 2.2 + heurísticas adaptadas, nomeadas |
| **Severidade** | Cada achado vem com uma escala diferente, ou sem | Quatro níveis definidos, com regra de desempate |
| **Formato** | Livre: lista, parágrafos ou tabela, imprevisível | Arquivo fixo, seções fixas, ficha fixa por achado |
| **Evidência** | Opcional. Afirmações sem arquivo ou linha | Obrigatória; sem evidência vira "pergunta em aberto" |
| **Limites** | "Pode ser bem completo" convida a 60 achados rasos | Máximo de 25, ordenados por severidade |
| **Risco de alterar código** | Real. "O que dá pra melhorar" pode virar edição | Proibido de forma explícita; só cria o relatório |
| **Segue o AGENTS.md** | Só se o modelo lembrar de ler | Mandado: sem suposição silenciosa, anti-bloat |
| **Autoconferência** | Nenhuma | Checklist final |

## 4. O que cada versão tende a produzir

**Não estruturado.** Uma lista de boas práticas genéricas: "aumente o contraste", "adicione textos alternativos", "use rótulos claros", "considere modo escuro". Muitas delas já estão resolvidas ou foram decisões deliberadas (o projeto já mede 7:1 e já tem teste `axe`). O resultado tem aparência de completo, mas não aponta um arquivo, e a equipe não consegue transformá-lo em tarefa. Há ainda um risco concreto: "modo escuro" contradiz RNF-CON-04.

**Estruturado.** Um relatório que começa pelo que já está bom, depois lista achados com `arquivo:linha`, severidade, esforço e confiança, agrupa causas raiz (um componente de `shared/ui` com defeito vira um achado, não doze) e separa o que se resolve lendo código do que só se resolve com teste em campo. Cada achado vira ticket sem retrabalho.

## 5. Quando a versão não estruturada é suficiente

O estruturado não é sempre melhor. Use o curto quando:

- a pergunta é pontual ("esse botão tem contraste suficiente?");
- você quer explorar ideias sem compromisso de formato;
- a resposta será lida e descartada, não virará ticket.

Use o estruturado quando a saída alimenta decisão, é repetida a cada fase, será comparada no tempo, ou vai ser executada por um agente sem supervisão.

## 6. Como comparar na prática (sugestão, não executada)

Se quiserem medir a diferença em vez de apenas argumentar, rodem os dois prompts em sessões separadas e comparem:

| Medida | Como contar |
|---|---|
| Achados com `arquivo:linha` | Quantos, dividido pelo total |
| Achados já resolvidos ou decididos | Quantos contradizem `ux-tokens.md` ou o PRD |
| Achados virando ticket sem reescrita | Revisão de 5 minutos pela diretoria técnica |
| Arquivos alterados fora do relatório | Deve ser 0 |
| Repetibilidade | Rodar o mesmo prompt duas vezes e ver quantos IDs coincidem |

A hipótese é que o estruturado ganhe em evidência e repetibilidade. Ainda é uma hipótese: ninguém rodou os dois.
