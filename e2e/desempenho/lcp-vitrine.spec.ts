import { appendFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { criarFeiranteComBanca } from '../testes/ajudas';

/** Perfil Slow 4G do Lighthouse: 150 ms de latência, 1,6 Mbps de download, 750 Kbps de upload. */
const SLOW_4G = {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
};
const LIMITE_MS = 3_000;

test('LCP da vitrine com 20 bancas em Slow 4G e CPU 4x', async ({ page, request }) => {
  const r = await request.get('/api/v1/public/bancas?page=0&size=20');
  const existentes = ((await r.json()) as { totalElements: number }).totalElements;
  for (let i = existentes; i < 20; i++) {
    await criarFeiranteComBanca(request);
  }

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', SLOW_4G);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

  await page.goto('/', { waitUntil: 'load' });
  await expect(page.getByRole('region', { name: 'Bancas' }).getByRole('listitem')).toHaveCount(20, { timeout: 60_000 });
  // O LCP só fecha com uma interação ou quando a página some; aqui basta o último candidato registrado.
  const lcp = await page.evaluate(
    () =>
      new Promise<number>((ok) => {
        let ultimo = 0;
        new PerformanceObserver((lista) => {
          for (const e of lista.getEntries()) {
            ultimo = e.startTime;
          }
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        setTimeout(() => ok(ultimo), 1_000);
      }),
  );

  const linha = `LCP da vitrine (20 bancas, Slow 4G, CPU 4x): ${Math.round(lcp)} ms (meta: até ${LIMITE_MS} ms)`;
  console.log(linha);
  if (process.env['GITHUB_STEP_SUMMARY']) {
    appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `- ${linha}\n`);
  }
  expect(lcp, 'o navegador registrou um LCP').toBeGreaterThan(0);
  expect(lcp, linha).toBeLessThanOrEqual(LIMITE_MS);
});
