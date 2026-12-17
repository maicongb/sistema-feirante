import { expect, test } from '@playwright/test';
import { criarFeiranteComBanca, entrarComoFeirante } from './ajudas';

// Precisa do service worker do PWA, que os outros testes bloqueiam.
test.use({ serviceWorkers: 'allow' });

/**
 * S9 (RNF-PWA-01 e 02, E01-REQ-21): o app é instalável e o service worker não guarda dado pessoal.
 * A instalabilidade vem do próprio Chrome (protocolo de depuração), sem Lighthouse.
 */
test.describe('PWA instalável e sem dado pessoal no cache', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'o aparelho do feirante basta para o PWA');
  });

  test('o Chrome não aponta nenhum impedimento de instalação e o manifesto está completo', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = (await cdp.send('Page.getInstallabilityErrors')) as {
      installabilityErrors: { errorId: string }[];
    };
    expect(installabilityErrors.map((e) => e.errorId)).toEqual([]);

    const { data } = (await cdp.send('Page.getAppManifest')) as { data?: string };
    const manifesto = JSON.parse(data ?? '{}') as {
      name?: string;
      start_url?: string;
      display?: string;
      icons?: { sizes?: string }[];
    };
    expect(manifesto.name).toBeTruthy();
    expect(manifesto.display).toMatch(/standalone|fullscreen|minimal-ui/);
    expect(manifesto.icons?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  test('depois de usar o app logado, o cache do service worker não tem nenhuma rota autenticada', async ({
    page,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await expect(page.getByText(feirante.telefone.mascarado)).toBeVisible();
    for (const rota of ['/produtos', '/minha-banca', '/reservas', '/mensalidades', '/comunicados', '/pendencias']) {
      await page.goto(rota);
      // Não dá para esperar a rede ficar parada (networkidle): as telas mantêm um canal ao vivo (SSE) aberto.
      await page.waitForLoadState('load');
      await expect(page.locator('h1').first()).toBeVisible();
      await page.waitForTimeout(1_500); // dá tempo de a tela fazer as próprias buscas antes de olhar o cache
    }

    const urls = await page.evaluate(async () => {
      const chaves = await caches.keys();
      const todas: string[] = [];
      for (const chave of chaves) {
        const cache = await caches.open(chave);
        for (const req of await cache.keys()) {
          todas.push(new URL(req.url).pathname);
        }
      }
      return todas;
    });
    expect(urls.length).toBeGreaterThan(0);
    const proibidas = urls.filter((u) => /^\/api\/v1\/(auth|admin|feirante)\b/.test(u));
    expect(proibidas).toEqual([]);
    // Só as leituras públicas da vitrine podem estar em cache de API.
    expect(urls.filter((u) => u.startsWith('/api/')).every((u) => u.startsWith('/api/v1/public/'))).toBe(true);
  });
});
