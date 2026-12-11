# Testes E2E (Playwright)

Cobrem as jornadas das fatias S1 e S2 de ponta a ponta, no navegador, contra a stack completa do Docker Compose (nginx + backend + PostgreSQL):

| Arquivo | O que verifica |
|---|---|
| `testes/diretoria.spec.ts` | Jornada completa (Diretoria cadastra com PIN gerado, feirante entra, troca o PIN e abre a carteirinha), PIN gerado visto uma única vez, telefone duplicado, PIN inicial fraco |
| `testes/feirante.spec.ts` | Primeiro acesso com troca obrigatória, carteirinha sem rolagem em 360 × 640, PIN antigo recusado depois da troca, telefone com e sem máscara, mensagem genérica de erro, bloqueio após 5 erros |
| `testes/acesso.spec.ts` | Rotas protegidas, feirante barrado na área e na API da Diretoria, redefinição de PIN derrubando a sessão do feirante; na S2, telas e rotas novas da Diretoria barradas para o feirante (403) e para quem não entrou (401), leitura pública da feira sem login |
| `testes/estrutura.spec.ts` | S2: menu da Diretoria, setores e boxes (criar, renomear, alterar o box de setor), box e setor repetidos recusados, setor com boxes não sai |
| `testes/ficha-associado.spec.ts` | S2: ficha aberta pela lista, edição de nome e telefone (o telefone novo vira o login), telefone duplicado, suspender e reativar com histórico, vincular dois boxes, box já vinculado a outro, desvincular |
| `testes/dias-de-feira.spec.ts` | S2: fechamento igual ou anterior à abertura recusado (tela e API), dias salvos e dia desativado fora de `GET /public/feira` |
| `testes/carteirinha.spec.ts` | S2: "Box N · Setor" de cada box, sem rolagem em 360 × 640, box desvinculado some, feirante suspenso vê SUSPENSO |

Cada cenário roda em dois projetos: **celular** (360 × 640, toque) e **computador** (1280 × 800). Cada teste cria o próprio associado com telefone aleatório (e, na S2, setores com nome aleatório e boxes com número aleatório de 6 dígitos), então os testes não dependem uns dos outros nem da ordem.

A exceção são os dias de feira: é uma configuração única da feira inteira. O teste que grava os dias roda só no projeto **computador**, para os dois projetos não gravarem ao mesmo tempo. No celular, a mesma tela é testada sem gravar (largura e validação).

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
