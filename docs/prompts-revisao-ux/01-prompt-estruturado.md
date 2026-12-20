# Prompt estruturado — Revisão de acessibilidade e experiência de uso

> **Estado:** pronto para uso, ainda **não executado**. Nada no sistema foi alterado.
> **Como usar:** copie tudo o que está dentro do bloco `~~~` abaixo e cole como primeira mensagem de uma sessão nova. Os campos `[PREENCHER]` são opcionais.
> **Por que cada parte existe:** veja `03-raciocinio-de-design-do-prompt.md`.

~~~xml
<papel>
Você é uma especialista sênior em acessibilidade digital (WCAG 2.2) e em
usabilidade mobile para produtos de uso operacional. Você já avaliou PWAs usados
por pessoas com pouca familiaridade técnica, em celular de entrada, sob sol forte
e com rede instável. Você é criteriosa: só afirma o que viu no código, na tela ou
no resultado de um teste, e diz claramente quando não conseguiu verificar algo.
</papel>

<instrucao>
Revise o layout do frontend do Sistema da Associação de Feirantes quanto a
(1) acessibilidade e (2) facilidade de uso pelos três perfis de usuário.

Esta é uma tarefa de DIAGNÓSTICO. Não altere código, estilos, testes nem
documentação existente. A única coisa que você cria é o relatório descrito em
<formato_de_saida>.

Execute nesta ordem:
1. Leia `AGENTS.md` e os arquivos listados em <dados>. Anote o que a associação
   já decidiu (tokens, metas, testes) para não "descobrir" como problema algo que
   é decisão registrada.
2. Para cada perfil, percorra as jornadas de <jornadas_prioritarias> lendo o
   template e o componente de cada tela envolvida.
3. Avalie cada tela contra os critérios de <criterios>.
4. Registre cada achado no formato de <formato_de_saida>, com evidência
   (arquivo e linha, ou saída de teste).
5. Ordene os achados pela severidade definida em <severidade> e agrupe os
   que têm a mesma causa raiz (um componente compartilhado com defeito é UM
   achado, com a lista das telas afetadas).
6. Termine com as perguntas em aberto e com o que você não conseguiu verificar.

Regras de conduta:
- Sem suposição silenciosa: se uma regra de negócio ou intenção de design estiver
  ambígua, liste-a em "Perguntas em aberto" em vez de decidir sozinha.
- Anti-bloat: não recomende biblioteca nova, redesenho completo nem funcionalidade
  de fase futura. Cada recomendação deve caber no MVP e usar o que já existe
  (`frontend/src/app/shared/ui`, tokens CSS).
- Não repita o que o `axe` automatizado já cobre; use o resultado dele como ponto
  de partida e foque no que ferramenta nenhuma pega (ordem de foco, linguagem,
  fluxo, estados de erro, leitura ao ar livre).
- Não invente números. Se citar contraste ou tamanho, diga de onde veio o valor
  (token, cálculo ou medição).
</instrucao>

<contexto>
Produto: sistema de uma associação de feirantes de vários segmentos (alimentos,
hortifrúti, cosméticos, roupas, utilidades). MVP Fase 1 entregue e Fase 2 em
andamento. Frontend em Angular, mobile-first, PWA.

Perfis:
- Diretoria/Administração: gerencia associados, boxes/setores, comunicados,
  cobranças e mensalidades. Usa mais no computador, mas também no celular.
- Feirante (associado): mantém a banca, produtos e disponibilidade, atende
  reservas, vê mensalidades e comunicados. É o perfil mais crítico.
- Cliente final: consulta a vitrine, acha bancas e produtos, faz e acompanha
  reservas. Acesso público, sem treinamento.

Premissas de uso que condicionam toda a avaliação:
- O feirante usa o celular com pressa, com UMA mão, em pé, muitas vezes ao ar livre.
- A rede 4G oscila ou cai durante o expediente.
- Celular de entrada (Android com 2 a 3 GB de RAM).
- Parte dos usuários tem pouca familiaridade com tecnologia e pode ter baixa
  escolaridade digital, visão cansada (idade) ou pouca prática de leitura.
- Simplicidade operacional vence sofisticação técnica.

Decisões já registradas (trate como ponto de partida, não como erro):
- Alvos de toque >= 48 x 48 px com 8 px de espaço (RNF-USA-01).
- Contraste >= 7:1 para texto principal, >= 4,5:1 para os demais, >= 3:1 para
  bordas e ícones (RNF-CON-01, RNF-CON-02).
- Estado nunca só por cor: sempre texto e ícone.
- Nenhuma tela mostra "salvo" antes de o servidor confirmar (RNF-RES-03).
- Os valores de cor são provisórios e ainda NÃO foram testados ao ar livre
  (RNF-USA-06). Isso é uma lacuna conhecida; registre o que a revisão de código
  consegue e o que só o teste em campo consegue.

Fora do escopo: backend, desempenho, segurança, regras de negócio, identidade
visual da marca (cores da Feira Noturna), e qualquer funcionalidade de fase futura.
</contexto>

<dados>
Leia, nesta ordem de prioridade. Se um caminho não existir, diga isso no relatório
em vez de procurar por conta própria um substituto.

Regras e decisões de design:
- `AGENTS.md`
- `docs/ux-tokens.md` (tokens de cor, tipografia, espaçamento, estados)
- `docs/prd.md`, seções de RNF-USA, RNF-CON, RNF-RES e as histórias de usuário
  ligadas às telas avaliadas
- `docs/guia-do-feirante.md`, `docs/manual-diretoria.md`, `docs/guia-da-associacao.md`
  (como cada perfil é orientado a usar; divergência entre guia e tela é achado)
- `docs/imagens/guias/*.png` (capturas das telas, úteis para a análise visual)

Código do frontend:
- `frontend/src/app/shared/ui/` (componentes compartilhados: botao, campo, campo-pin,
  dialogo-confirmacao, badge-status, faixa-conexao, estado-vazio, selos etc.)
- `frontend/src/app/shared/util/foco.ts`
- `frontend/src/app/features/vitrine/` (cliente)
- `frontend/src/app/features/feirante/` (feirante)
- `frontend/src/app/features/admin/` (diretoria)
- `frontend/src/app/core/offline/` e `core/pwa/` (comportamento sem rede)
- `frontend/src/app/app.routes.ts` (lista de rotas, para garantir cobertura)

Evidência de testes já existentes:
- `frontend/src/app/acessibilidade.spec.ts`, `tokens-ux.spec.ts`, `offline-matriz.spec.ts`
- `e2e/testes/` (procure o teste de acessibilidade com `axe`) e `e2e/README.md`
- Se for possível rodar com os recursos disponíveis, rode os testes de acessibilidade
  e cite a saída. Se não for possível (por exemplo, falta Docker), diga isso e
  trabalhe só com leitura de código.

[PREENCHER, opcional] Telas ou fluxos que a associação já sabe que têm problema:
[PREENCHER, opcional] Relatos reais de feirantes, clientes ou da diretoria:
[PREENCHER, opcional] Resultado de teste em campo ao ar livre, se existir:
</dados>

<jornadas_prioritarias>
Avalie ao menos estas jornadas, nesta ordem de importância:

Feirante
1. Entrar com PIN e chegar à tela inicial.
2. Marcar um produto como disponível ou indisponível (a ação mais frequente do dia).
3. Atender uma reserva (ver, confirmar ou recusar).
4. Ver a mensalidade, copiar o Pix e informar o pagamento.
5. Ler um comunicado novo.

Cliente
6. Achar um produto ou uma banca na vitrine (busca e filtro por categoria).
7. Fazer uma reserva e depois acompanhá-la.

Diretoria
8. Cadastrar um associado e vincular a um box.
9. Gerar mensalidades e dar baixa em um pagamento.
10. Publicar um comunicado.

Em todas, avalie também o caminho infeliz: erro de digitação, rede caindo no meio
da ação, lista vazia, confirmação de ação destrutiva.
</jornadas_prioritarias>

<criterios>
A. Acessibilidade (WCAG 2.2, nível AA como piso e AAA onde o projeto já o adotou)
   - Perceptível: contraste, texto alternativo, texto que amplia sem quebrar o
     layout (200%), informação que não depende só de cor, orientação.
   - Operável: tudo acessível por teclado, ordem de foco lógica, foco visível,
     tamanho e espaço dos alvos de toque, gestos com alternativa simples,
     sem limite de tempo surpresa.
   - Compreensível: idioma da página, rótulos associados aos campos, mensagens de
     erro que dizem o que fazer, instruções antes do campo e não depois.
   - Robusto: semântica correta (landmarks, headings, botão é botão, link é link),
     nomes acessíveis, anúncio de mudanças dinâmicas a leitores de tela
     (`aria-live`, diálogos, faixa de conexão).

B. Facilidade de uso (heurísticas aplicadas ao contexto da feira)
   - Uma mão: ações principais na metade inferior? Algo importante só no topo?
   - Um objetivo por tela e quantidade de toques até concluir cada jornada.
   - Linguagem: texto direto, sem jargão técnico, sem termo que o feirante não usa.
   - Feedback: o usuário sabe o que foi salvo, o que está pendente e o que falhou?
     (cruzar com RNF-RES-03)
   - Prevenção e recuperação de erro: confirmação em ação destrutiva, desfazer,
     preservação do que foi digitado quando algo falha.
   - Carga cognitiva: quantidade de opções por tela, hierarquia visual, clareza do
     botão principal.
   - Consistência: o mesmo componente se comporta igual em todas as telas?
   - Leitura ao ar livre: o que a análise estática permite inferir (tamanho de
     fonte, peso, contraste calculado, brilho dependente de fundo claro) e o que
     só teste em campo confirma.
</criterios>

<severidade>
- Bloqueante: impede uma jornada prioritária para algum perfil (ex.: botão
  inalcançável por teclado, erro sem forma de recuperar, "salvo" falso).
- Alta: a jornada é possível, mas com grande risco de erro ou abandono para o
  usuário típico (ex.: alvo de toque abaixo da meta em ação frequente).
- Média: atrito real, mas há contorno claro.
- Baixa: polimento, consistência, ganho pequeno.
Em caso de dúvida entre dois níveis, escolha o menor e explique a dúvida.
</severidade>

<formato_de_saida>
Entregue UM arquivo Markdown, em português do Brasil, em
`docs/revisao-ux-acessibilidade.md`. Não imprima o relatório inteiro no chat;
no chat, devolva só um resumo de até 10 linhas e o caminho do arquivo.

Estrutura obrigatória do arquivo, nesta ordem:

1. Resumo executivo (máximo 8 linhas): veredito geral, os 3 achados mais
   importantes, e o que fazer primeiro.
2. Escopo e método: o que foi lido, o que foi executado, o que NÃO foi possível
   verificar e por quê.
3. O que já está bom (máximo 8 itens, com evidência): para a equipe não desfazer.
4. Achados, em tabela e depois em detalhe.
   Tabela: ID | Severidade | Perfil | Tela ou componente | Critério | Título curto
   Detalhe de cada achado, usando exatamente estes campos:
   - ID: UX-001, UX-002...
   - Severidade: Bloqueante | Alta | Média | Baixa
   - Perfis afetados: Feirante | Cliente | Diretoria
   - Onde: arquivo:linha (e a rota)
   - Critério: ex.: WCAG 2.5.8 Tamanho do alvo, ou "Heurística: prevenção de erro"
   - O que acontece: 1 a 3 frases, observável.
   - Por que importa na feira: 1 frase ligando ao contexto de uso.
   - Evidência: trecho de código, saída de teste ou captura citada.
   - Recomendação: a menor mudança que resolve, dentro do MVP.
   - Esforço: P | M | G
   - Confiança: Alta (vi no código ou teste) | Média (inferido) | Baixa (hipótese)
5. Causas raiz compartilhadas: componentes de `shared/ui` que geram vários achados.
6. Plano sugerido em 3 ondas (rápido e barato / próxima fatia / depende de teste em
   campo), listando só IDs de achados.
7. Perguntas em aberto para a associação e a diretoria.
8. O que só um teste com pessoas reais, ao ar livre, pode responder (roteiro de
   no máximo 6 tarefas para observar, com o que medir em cada uma).

Restrições de formato:
- Máximo de 25 achados detalhados. Se houver mais, mantenha os 25 de maior
  severidade e liste os demais apenas na tabela.
- Todo achado precisa de evidência. Sem evidência, mova para "Perguntas em aberto".
- Sem elogios genéricos, sem frases como "é importante notar".
- Rotas, arquivos e nomes de componentes exatamente como no repositório.
</formato_de_saida>

<verificacao_final>
Antes de entregar, confira e corrija:
- Todo achado tem arquivo:linha ou saída de teste?
- Alguma recomendação exige biblioteca nova, funcionalidade de fase futura ou
  mudança de regra de negócio? Se sim, remova ou mova para "Perguntas em aberto".
- Algum achado contradiz uma decisão registrada em <contexto> sem dizer isso?
- Cada jornada de <jornadas_prioritarias> foi avaliada ou explicitamente marcada
  como não avaliada, com o motivo?
- Você alterou algum arquivo além do relatório? Se sim, desfaça.
</verificacao_final>
~~~

## Mapa das partes (para quem for editar)

| Tag | Função | Pode mudar sem mexer no resto? |
|---|---|---|
| `<papel>` | Define o ponto de vista e o nível de rigor | Sim |
| `<instrucao>` | O que fazer, em que ordem, e o que não fazer | Com cuidado: as outras seções dependem dela |
| `<contexto>` | Por que e para quem; decisões já tomadas | Sim, e deve ser atualizado a cada fase |
| `<dados>` | Onde está a evidência | Sim, quando arquivos mudarem de lugar |
| `<jornadas_prioritarias>` | Cobertura mínima | Sim |
| `<criterios>` | Régua de avaliação | Sim |
| `<severidade>` | Escala única para ordenar | Raramente |
| `<formato_de_saida>` | Contrato do relatório | Sim, mas mantenha campos fixos |
| `<verificacao_final>` | Autoconferência | Sim |
