# Testes E2E (Playwright)

Cobrem as jornadas das fatias S1 a S9 de ponta a ponta, no navegador, contra a stack completa do Docker Compose (nginx + backend + PostgreSQL):

| Arquivo | O que verifica |
|---|---|
| `testes/diretoria.spec.ts` | Jornada completa (Diretoria cadastra com PIN gerado, feirante entra, troca o PIN e abre a carteirinha), PIN gerado visto uma única vez, telefone duplicado, PIN inicial fraco |
| `testes/feirante.spec.ts` | Primeiro acesso com troca obrigatória, carteirinha sem rolagem em 360 × 640, PIN antigo recusado depois da troca, telefone com e sem máscara, mensagem genérica de erro, bloqueio após 5 erros |
| `testes/acesso.spec.ts` | Rotas protegidas, feirante barrado na área e na API da Diretoria, redefinição de PIN derrubando a sessão do feirante; na S2, telas e rotas novas da Diretoria barradas para o feirante (403) e para quem não entrou (401), leitura pública da feira sem login |
| `testes/estrutura.spec.ts` | S2: menu da Diretoria, setores e boxes (criar, renomear, alterar o box de setor), box e setor repetidos recusados, setor com boxes não sai |
| `testes/ficha-associado.spec.ts` | S2: ficha aberta pela lista, edição de nome e telefone (o telefone novo vira o login), telefone duplicado, suspender e reativar com histórico, vincular dois boxes, box já vinculado a outro, desvincular |
| `testes/dias-de-feira.spec.ts` | S2: fechamento igual ou anterior à abertura recusado (tela e API), dias salvos e dia desativado fora de `GET /public/feira` |
| `testes/carteirinha.spec.ts` | S2: "Box N · Setor" de cada box, sem rolagem em 360 × 640, box desvinculado some, feirante suspenso vê SUSPENSO |
| `testes/banca-e-produtos.spec.ts` | S3: "Minha banca" com a dica do nome, banca salva, produto novo, editado e removido; o visitante acha a banca na vitrine |
| `testes/vitrine.spec.ts` | S3: busca sem diferença de maiúsculas e acentos, banca pelo nome, "Nada encontrado", filtro de categoria; associado suspenso some e volta ao reativar |
| `testes/disponibilidade-offline.spec.ts` | S3: troca com rede vira "Enviado"; sem rede fica "Pendente de envio" e é enviada quando a rede volta; a página pública mostra "Indisponível" |
| `testes/vitrine-offline.spec.ts` | S3 (com o service worker ligado): vitrine e banca visitadas abrem sem rede com "Atualizado em"; banca nunca visitada pede conexão |
| `testes/sair-limpa.spec.ts` | S3: "Sair" com ação pendente avisa e, confirmando, apaga banca, produtos e fila do aparelho |
| `testes/categorias.spec.ts` | S3: Diretoria cria, renomeia e remove categoria; categoria em uso não sai |
| `testes/reserva.spec.ts` | S4: reserva do cliente (código, aviso de privacidade, reenvio automático com a mesma chave, sem rede, limite de 3 pendentes, banca sem produto ou suspensa, campo isca) e do feirante (confirmar, avisar por WhatsApp, recusar com diálogo, concluir, ação offline na fila, isolamento entre bancas) |
| `testes/cobranca-diretoria.spec.ts` | S6: configuração de cobrança, valor individual do box, geração de mensalidades (prévia, sem duplicar), baixa, estorno, cancelamento e taxa avulsa, valor em aberto e em atraso na ficha, status inalterado, rotas barradas ao feirante. A jornada que grava roda em série e só no projeto **computador** (a configuração é única da feira) |
| `testes/cobranca-feirante.spec.ts` | S7: feirante vê as mensalidades, informa o pagamento (mensagem sugerida e WhatsApp), faixa de cobrança; inadimplência e tolerância na vitrine |
| `testes/comunicados-diretoria.spec.ts`, `comunicados-feirante.spec.ts`, `comunicados-visitante.spec.ts` | S8: Diretoria publica, edita e retira; o feirante lê e marca como lido; o visitante vê os públicos |
| `testes/minhas-reservas.spec.ts` | Histórico do cliente: reservar, fechar sem tocar em nada e achar em "Minhas reservas" com banca, box do dia e itens, sem nome nem telefone; o feirante confirma e a lista mostra; tirar uma aberta pede confirmação, "Desfazer" devolve, a reserva continua com o feirante, abrir o link de novo a devolve; "Limpar o histórico" e o link some da vitrine |
| `testes/resiliencia-intermitente.spec.ts` | S9: 12 trocas de disponibilidade com quedas, 503, aborto e resposta perdida; todas chegam, no último valor, sem ninguém tocar (só `celular`, em série) |
| `testes/pwa-instalavel.spec.ts` | S9 (com o service worker ligado): o Chrome não aponta impedimento de instalação, manifesto completo e nenhuma rota autenticada no Cache Storage (E01-REQ-21) |
| `testes/acessibilidade-axe.spec.ts` | S9: `axe` no navegador real (contraste e alvo contam) em todas as rotas, nos dois projetos; falha com violação crítica ou séria. Exceções em `acessibilidade-excecoes.json` (vazio) |
| `desempenho/capacidade.mjs` | S9: 100 leituras públicas simultâneas, p95 ≤ 1 s (`node desempenho/capacidade.mjs`, informativo) |
| `desempenho/lcp-vitrine.spec.ts` | S3: LCP da vitrine com 20 bancas em Slow 4G e CPU 4x (`npm run desempenho`, fora da suíte normal) |

Cada cenário roda em dois projetos: **celular** (360 × 640, toque) e **computador** (1280 × 800). Cada teste cria o próprio associado com telefone aleatório (e, na S2, setores com nome aleatório e boxes com número aleatório de 6 dígitos), então os testes não dependem uns dos outros nem da ordem.

A exceção são os dias de feira: é uma configuração única da feira inteira. O teste que grava os dias roda só no projeto **computador**, para os dois projetos não gravarem ao mesmo tempo. No celular, a mesma tela é testada sem gravar (largura e validação).

**Em série (mexem em estado global):** `cobranca-diretoria`, `resiliencia-intermitente` (rede do contexto) e os de comunicados. **Sem oscilação:** o Playwright está com `failOnFlakyTests`; um teste que só passa na repetição reprova a execução. Nomes e títulos de teste usam `sufixoUnico()` (8 hexadecimais) para a busca por trecho nunca casar dois testes.

## Rodar no computador

Precisa de Docker e Node 24.

```powershell
cd e2e
npm ci
npx playwright install chromium
npm run stack:subir      # sobe a stack na porta 8090 (projeto "feira-e2e", separado do de desenvolvimento)
npm test
npm run stack:descer     # derruba a stack e apaga o banco de teste
```

- Os valores de ambiente da stack de teste estão em `.env.e2e` e são **só de teste**.
- `compose.e2e.yml` sobe o limite de login por IP para 1000 por minuto, porque todos os testes saem do mesmo IP. O limite real (10 por minuto) tem teste próprio no backend (`LimiteDeLoginIT`). O bloqueio por conta (5 erros) continua valendo e é testado aqui.
- Para apontar para outro endereço: `E2E_URL`, `E2E_DIRETORIA_EMAIL` e `E2E_DIRETORIA_SENHA`.
- Em caso de falha, `npm run relatorio` abre o relatório com print e trace de cada teste.

## No CI

O job `e2e` do `.github/workflows/ci.yml` faz os mesmos passos. Se falhar, ele publica os logs da stack e o relatório do Playwright como artefato (`relatorio-e2e`).
