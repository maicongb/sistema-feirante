# Sistema da Associação de Feirantes

MVP Fase 1: monolito modular (Spring Boot) + PWA (Angular) + PostgreSQL. Regras do projeto em `AGENTS.md`; plano da fatia S1 em `docs/s1-acesso-ponta-a-ponta.md`.

## Versões (fixadas no scaffolding, 2026-12-09)

| Item | Versão |
|---|---|
| JDK (compilação e testes) | 25.0.4 LTS (`C:\Program Files\Java\jdk-25.0.4`) |
| Spring Boot | 4.2.0 (Spring Framework 7.1, Spring Security 7, Hibernate 7) |
| Maven | 3.9.6 |
| PostgreSQL (testes e Compose) | 17 |
| Flyway | o gerenciado pelo Spring Boot 4.2.0 |
| ArchUnit (só testes) | 1.5.1 |
| Angular / Node | definidos no scaffolding do frontend |

## Backend

Pacote raiz: `br.org.associacaofeirantes`. Módulos: `shared`, `auth`, `associacao`, `feirante` (banca, produtos e categorias) e `vitrine` (leitura pública).

```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-25.0.4"
mvn -f backend/pom.xml verify
```

Os testes de integração usam Testcontainers: o Docker Desktop precisa estar ligado.

Variáveis de ambiente (modelo em `deploy/.env.example`, sem valores reais): `FEIRA_DB_*`, `FEIRA_JWT_SEGREDO` (32 bytes ou mais), `FEIRA_PEPPER_PIN` (32 bytes ou mais, diferente do JWT), `FEIRA_DIRETORIA_EMAIL`, `FEIRA_DIRETORIA_SENHA` (10 caracteres ou mais; a conta inicial troca no primeiro acesso). No perfil de produção (o do Docker Compose), o backend não sobe com os valores do `.env.example` nem do `e2e/.env.e2e`: gere valores novos mesmo para testar no seu computador (SEG-01, `docs/correcoes-revisao-seguranca.md`).

## Testes E2E

Testes de ponta a ponta da S1 à S9 em Playwright (a S9 acrescenta `resiliencia-intermitente`, `pwa-instalavel` e `acessibilidade-axe`, esta com o `axe` no navegador real em todas as rotas), contra a stack do Docker Compose. Como rodar: `e2e/README.md`.

Medição do LCP da vitrine (20 bancas, Slow 4G, CPU 4x): `npm run desempenho` na pasta `e2e/`, com a stack no ar. Na CI é uma etapa informativa, que não bloqueia o merge.

## Implantação, backup e restauração (S9)

`deploy/` tem o compose de produção com proxy TLS (`docker-compose.prod.yml`, Caddy), os scripts `implantar.sh`, `verificar.sh`, `backup.sh`, `restaurar.sh` e `verificar-lgpd.sh`, e os testes de operação (`deploy/testes/smoke.sh` e `backup-restore.sh`, que a CI roda no job `operacao`). Domínio, portas, retenção e destino dos alertas são variáveis do `.env` (modelo em `deploy/.env.example`). Passo a passo para o servidor: `docs/operacao.md`; manual para a Diretoria: `docs/manual-diretoria.md`.

Medições da S9: `frontend/scripts/check-bundle.mjs` falha se o JS inicial passar da linha de base de `bundle-base.json` mais 2,0 KB; `core/offline/fila-resiliencia.spec.ts` mede a fila sob rede intermitente (20 sementes × 500 ações); `e2e/desempenho/capacidade.mjs` mede o p95 com 100 leituras simultâneas.
