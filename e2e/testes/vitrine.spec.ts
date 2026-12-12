import { expect, test } from '@playwright/test';
import { criarFeiranteComBanca, mudarStatus, novoNome, semRolagemLateral } from './ajudas';

test.describe('Vitrine pública (US-23 a US-25, critérios 1 e 4 da S3)', () => {
  test('busca acha produto sem diferença de maiúsculas e acentos, e acha a banca pelo nome', async ({ page, request }) => {
    const sufixo = novoNome('').replace(/^ E2E /, '');
    const tomate = `Tomate italiano E2E ${sufixo}`;
    const maca = `Maçã E2E ${sufixo}`;
    const feirante = await criarFeiranteComBanca(request, [tomate, maca]);

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sou feirante' })).toBeVisible();
    await semRolagemLateral(page);
    const busca = page.getByLabel('Buscar produto ou banca');
    // Cada busca espera a resposta do seu próprio termo. Sem isso, "TOMATE" (mesma lista de "tomate") passava
    // na hora com a tela da busca anterior, o teste digitava o termo seguinte antes de a vitrine ler o endereço
    // novo, e a vitrine devolvia "TOMATE" ao campo: a busca por "maca" nunca chegava ao servidor.
    const buscar = async (termo: string) => {
      const resposta = page.waitForResponse(
        (r) => r.url().includes('/api/v1/public/produtos') && new URL(r.url()).searchParams.get('q') === termo,
      );
      await busca.fill(termo);
      await page.getByRole('button', { name: 'Buscar' }).click();
      await resposta;
    };

    for (const termo of [`tomate italiano e2e ${sufixo}`, `TOMATE ITALIANO E2E ${sufixo}`]) {
      await buscar(termo);
      const produtos = page.getByRole('region', { name: 'Produtos' });
      await expect(produtos.getByRole('listitem').filter({ hasText: tomate })).toContainText(feirante.banca);
    }

    await buscar(`maca e2e ${sufixo}`);
    await expect(page.getByRole('region', { name: 'Produtos' }).getByText(maca, { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/q=maca/);

    await buscar(feirante.banca.toUpperCase());
    await expect(page.getByRole('region', { name: 'Bancas' }).getByRole('link', { name: feirante.banca })).toBeVisible();
    await semRolagemLateral(page);

    await buscar(`nada assim ${sufixo}`);
    await expect(page.getByText('Nada encontrado')).toBeVisible();
    await page.getByRole('button', { name: 'Limpar busca' }).click();
    await expect(page).not.toHaveURL(/q=/);
  });

  test('filtro por categoria vai para o endereço e marca o botão', async ({ page }) => {
    await page.goto('/');
    const grupo = page.getByRole('group', { name: 'Categorias' });
    await grupo.getByRole('button', { name: 'Hortifrúti' }).click();
    await expect(page).toHaveURL(/categoria=\d+/);
    await expect(grupo.getByRole('button', { name: 'Hortifrúti' })).toHaveAttribute('aria-pressed', 'true');
    await grupo.getByRole('button', { name: 'Todas' }).click();
    await expect(page).not.toHaveURL(/categoria=/);
  });

  test('associado suspenso some da vitrine e volta ao ser reativado', async ({ browser, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const buscarBanca = async () => {
      // Cada olhada é um visitante novo, sem o cache de 60 s do navegador.
      const pagina = await browser.newPage();
      await pagina.goto(`/?q=${encodeURIComponent(feirante.banca)}`);
      return pagina;
    };

    let pagina = await buscarBanca();
    await expect(pagina.getByRole('link', { name: feirante.banca })).toBeVisible();
    await pagina.close();

    await mudarStatus(request, feirante.id, 'suspenso', 'Teste E2E');
    pagina = await buscarBanca();
    await expect(pagina.getByText('Nada encontrado')).toBeVisible();
    await pagina.goto(`/bancas/${feirante.bancaId}`);
    await expect(pagina.getByText('Banca não encontrada')).toBeVisible();
    await pagina.getByRole('link', { name: 'Ver a vitrine' }).click();
    await expect(pagina).toHaveURL(/\/$/);
    await pagina.close();
    expect((await request.get(`/api/v1/public/bancas/${feirante.bancaId}`)).status()).toBe(404);

    await mudarStatus(request, feirante.id, 'ativo');
    pagina = await buscarBanca();
    await expect(pagina.getByRole('link', { name: feirante.banca })).toBeVisible();
    await pagina.close();
  });
});
