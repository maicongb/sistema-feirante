import { defineConfig, devices } from '@playwright/test';

/**
 * Medição do LCP da vitrine (seção 10 do plano da S3). Roda à parte dos testes E2E, um teste só e sem
 * paralelismo, porque a CPU da máquina pesa no número. Na CI é etapa informativa (não bloqueia o merge).
 */
export default defineConfig({
  testDir: './desempenho',
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 180_000,
  use: {
    baseURL: process.env['E2E_URL'] ?? 'http://localhost:8090',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
  },
  projects: [{ name: 'celular', use: { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } } }],
});
