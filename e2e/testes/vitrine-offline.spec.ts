import { expect, test } from '@playwright/test';
import { criarFeiranteComBanca } from './ajudas';

// Este arquivo precisa do service worker do PWA, que os outros testes bloqueiam.
test.use({ serviceWorkers: 'allow' });

test.describe('Vitrine sem conexão (critério 3 da S3)', () => {
  test('vitrine e banca já visitadas abrem sem rede com "Atualizado em"; banca nunca visitada pede conexão', async ({
    page,
    context,
    request,
  }) => {
    const visitada = await criarFeiranteComBanca(request);
    const nuncaVisitada = await criarFeiranteComBanca(request);
    const vitrine = `/?q=${encodeURIComponent(visitada.banca)}`;

    await page.goto(vitrine);
    await expect(page.getByRole('link', { name: visitada.banca })).toBeVisible();
    // O service worker se registra quando o app fica estável; a página precisa estar sob controle dele.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(page.getByRole('link', { name: visitada.banca })).toBeVisible();
    await page.getByRole('link', { name: visitada.banca }).click();
    await expect(page.getByRole('heading', { name: visitada.banca, level: 1 })).toBeVisible();

    await context.setOffline(true);

    await page.goto(vitrine);
    await expect(page.getByRole('link', { name: visitada.banca })).toBeVisible();
    await expect(page.getByText(/Atualizado em \d{2}\/\d{2} \d{2}:\d{2}/).first()).toBeVisible();

    await page.goto(`/bancas/${visitada.bancaId}`);
    await expect(page.getByRole('heading', { name: visitada.banca, level: 1 })).toBeVisible();
    await expect(page.getByText(/Atualizado em \d{2}\/\d{2} \d{2}:\d{2}/)).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: visitada.produtos[0].nome })).toBeVisible();

    await page.goto(`/bancas/${nuncaVisitada.bancaId}`);
    await expect(page.getByText('Sem conexão. Tente novamente.')).toBeVisible();

    await context.setOffline(false);
  });
});
