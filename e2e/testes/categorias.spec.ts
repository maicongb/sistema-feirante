import { expect, test } from '@playwright/test';
import { criarFeiranteComBanca, entrarComoDiretoria, novoNome, semRolagemLateral, tokenDaDiretoria } from './ajudas';

test.describe('Categorias da Diretoria (US-37, US-38, critério 7 da S3)', () => {
  test('cria, renomeia e remove; a categoria removida some do cadastro de produto e da vitrine', async ({ page, request }) => {
    const nome = novoNome('Categoria').slice(0, 40);
    const novoNomeDaCategoria = novoNome('Renomeada').slice(0, 40);

    await entrarComoDiretoria(page);
    await page.getByRole('link', { name: 'Categorias' }).click();
    await expect(page).toHaveURL(/\/diretoria\/categorias$/);
    await semRolagemLateral(page);

    await page.getByLabel('Nome da nova categoria').fill(nome);
    await page.getByRole('button', { name: 'Adicionar categoria' }).click();
    await expect(page.getByText(`Categoria ${nome} adicionada.`)).toBeVisible();

    await page.getByRole('button', { name: `Renomear categoria ${nome}` }).click();
    await page.getByLabel('Novo nome da categoria').fill(novoNomeDaCategoria);
    await page.getByRole('button', { name: 'Salvar nome' }).click();
    await expect(page.getByText('Categoria renomeada.')).toBeVisible();

    const publicas = async () =>
      ((await (await request.get('/api/v1/public/categorias')).json()) as { nome: string }[]).map((c) => c.nome);
    expect(await publicas()).toContain(novoNomeDaCategoria);

    await page.getByRole('button', { name: `Remover categoria ${novoNomeDaCategoria}` }).click();
    const dialogo = page.getByRole('dialog', { name: `Remover a categoria ${novoNomeDaCategoria}?` });
    await dialogo.getByRole('button', { name: 'Remover categoria' }).click();
    await expect(page.getByText(`Categoria ${novoNomeDaCategoria} removida.`)).toBeVisible();
    expect(await publicas()).not.toContain(novoNomeDaCategoria);
  });

  test('remover categoria em uso explica que é preciso mover os produtos', async ({ page, request }) => {
    const nome = novoNome('Em uso').slice(0, 40);
    const token = await tokenDaDiretoria(request);
    const r = await request.post('/api/v1/admin/categorias', {
      headers: { Authorization: `Bearer ${token}` },
      data: { nome },
    });
    expect(r.status()).toBe(201);
    const { id: categoriaId } = (await r.json()) as { id: number };
    const feirante = await criarFeiranteComBanca(request, []);
    const rp = await request.post('/api/v1/feirante/produtos', {
      headers: { Authorization: `Bearer ${feirante.token}` },
      data: { nome: novoNome('Sabonete'), categoriaId },
    });
    expect(rp.status()).toBe(201);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/categorias');
    await expect(page.getByRole('listitem').filter({ hasText: nome })).toContainText('1 produto');
    await page.getByRole('button', { name: `Remover categoria ${nome}` }).click();
    const dialogo = page.getByRole('dialog', { name: `Remover a categoria ${nome}?` });
    await dialogo.getByRole('button', { name: 'Remover categoria' }).click();
    await expect(dialogo).toContainText(/produto/);
    await expect(dialogo).toBeVisible();
  });
});
