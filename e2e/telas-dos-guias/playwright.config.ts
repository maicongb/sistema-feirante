import { defineConfig, devices } from '@playwright/test';

/**
 * Prints dos guias (docs/guia-do-feirante.md, docs/guia-da-associacao.md e docs/manual-diretoria.md).
 * Não é teste: cria dados de exemplo fictícios numa stack recém-criada e salva as telas em docs/imagens/guias/.
 * Como rodar: e2e/telas-dos-guias/README.md.
 */
export default defineConfig({
  testDir: '.',
  testMatch: /telas\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  reporter: [['list']],
  use: {
    actionTimeout: 15_000,
    // O navegador abre a stack por um endereço fictício (feira.exemplo), para o QR do cartaz e os endereços dos
    // prints não mostrarem "localhost". O Chromium manda esse nome para a stack local.
    baseURL: 'http://feira.exemplo',
    launchOptions: {
      args: [
        `--host-resolver-rules=MAP feira.exemplo ${new URL(process.env['E2E_URL'] ?? 'http://localhost:8090').host}`,
        '--lang=pt-BR',
      ],
    },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
    ...devices['Desktop Chrome'],
  },
});
