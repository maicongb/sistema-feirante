import { defineConfig, devices } from '@playwright/test';

/**
 * Testes E2E (S1 e S2) contra a stack completa (nginx + backend + PostgreSQL) do Docker Compose.
 * Suba a stack antes (`npm run stack:subir`). O endereço vem de E2E_URL (padrão: porta do .env.e2e).
 */
const URL_BASE = process.env['E2E_URL'] ?? 'http://localhost:8090';

export default defineConfig({
  testDir: './testes',
  globalSetup: './global-setup.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Teste que só passa na repetição é oscilação: reprova a execução (a repetição serve só para gerar o traço).
  failOnFlakyTests: true,
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 2 : undefined,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: URL_BASE,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // O service worker do PWA guardaria arquivos entre testes; aqui cada teste vê o app como recém-aberto.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      // Critério 10 da S1: carteirinha sem rolagem em 360 × 640 px, com toque.
      name: 'celular',
      testIgnore: /cobranca-por-dia\.spec\.ts/,
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 360, height: 640 },
      },
    },
    {
      // A partir de 1024 px a lista de associados vira tabela (T-A2).
      name: 'computador',
      testIgnore: /cobranca-por-dia\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      // FI-S5: a regra de cobrança é única da feira; este teste a muda, então roda depois dos outros, sozinho.
      name: 'cobranca-por-dia',
      testMatch: /cobranca-por-dia\.spec\.ts/,
      dependencies: ['celular', 'computador'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
