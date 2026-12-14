import { expect, test } from '@playwright/test';
import { comProduto, criarAssociadoComPinTrocado, entrarComoFeirante, novoNome, semRolagemLateral } from './ajudas';

test.describe('Banca e produtos do feirante (US-26, US-27, critério 1 da S3)', () => {
  test('feirante nomeia a banca, cadastra um produto e a banca aparece na vitrine', async ({ page, browser }) => {
    const associado = await criarAssociadoComPinTrocado(page.request);
    const banca = novoNome('Banca');
    const produto = novoNome('Tomate');

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);

    const navegacao = page.getByRole('navigation', { name: 'Feirante' });
    await navegacao.getByRole('link', { name: 'Banca', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Minha banca' })).toBeVisible();
    await expect(page.getByText('Este nome aparece na vitrine. Troque se quiser.')).toBeVisible();
    await expect(page.getByText('Cadastre um produto para sua banca aparecer na vitrine.')).toBeVisible();
    await expect(page.getByLabel('Nome da banca')).toHaveValue(associado.nome);
    await semRolagemLateral(page);

    await page.getByLabel('Nome da banca').fill(banca);
    await page.getByLabel('Descrição (opcional)').fill('Verduras colhidas no dia.');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByText('Banca salva.')).toBeVisible();
    await expect(page.getByText('Este nome aparece na vitrine. Troque se quiser.')).toHaveCount(0);

    await navegacao.getByRole('link', { name: 'Produtos' }).click();
    await expect(page.getByText('Nenhum produto cadastrado')).toBeVisible();
    await page.getByRole('link', { name: 'Novo produto' }).click();
    await expect(page).toHaveURL(/\/produtos\/novo$/);
    await page.getByLabel('Nome do produto').fill(produto);
    await page.getByLabel('Categoria').selectOption({ label: 'Hortifrúti' });
    // Etapa 2 do Pix da banca: preço em número com a unidade, para a reserva ser somada.
    await page.getByLabel('Preço em número (opcional)').fill('8');
    await page.getByLabel('Unidade do preço').selectOption({ label: 'Quilo (kg)' });
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar' }).click();

    await expect(page).toHaveURL(/\/produtos$/);
    const item = page.getByRole('listitem').filter({ hasText: produto });
    await expect(item).toContainText('Hortifrúti · R$ 8,00 o kg');
    await expect(item.getByRole('button', { name: comProduto('Disponível', produto) })).toHaveAttribute('aria-pressed', 'true');

    await navegacao.getByRole('link', { name: 'Banca', exact: true }).click();
    await expect(page.getByText('Sua banca aparece na vitrine.')).toBeVisible();

    // Visitante (sem login, sem cache do feirante) acha a banca pela busca.
    const visitante = await browser.newPage();
    await visitante.goto('/');
    await expect(visitante.getByRole('heading', { name: 'Feira', level: 1 })).toBeVisible();
    await visitante.getByLabel('Buscar produto ou banca').fill(banca);
    await visitante.getByRole('button', { name: 'Buscar' }).click();
    await visitante.getByRole('link', { name: banca }).first().click();
    await expect(visitante).toHaveURL(/\/bancas\/\d+$/);
    await expect(visitante.getByRole('heading', { name: banca, level: 1 })).toBeVisible();
    await expect(visitante.getByText('Verduras colhidas no dia.')).toBeVisible();
    await expect(visitante.getByRole('listitem').filter({ hasText: produto })).toContainText('Disponível');
    await visitante.close();
  });

  test('editar e remover produto', async ({ page }) => {
    const associado = await criarAssociadoComPinTrocado(page.request);
    const produto = novoNome('Alface');
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);

    await page.goto('/produtos/novo');
    await page.getByLabel('Nome do produto').fill(produto);
    await page.getByLabel('Categoria').selectOption({ label: 'Hortifrúti' });
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page).toHaveURL(/\/produtos$/);

    await page.getByRole('link', { name: produto }).click();
    await expect(page.getByRole('heading', { name: 'Editar produto' })).toBeVisible();
    await expect(page.getByLabel('Nome do produto')).toHaveValue(produto);
    await expect(page.getByLabel('Preço em número (opcional)')).toHaveValue('');
    await page.getByLabel('Texto do preço (opcional)').fill('R$ 4,00 o pé');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page).toHaveURL(/\/produtos$/);
    await expect(page.getByRole('listitem').filter({ hasText: produto })).toContainText('R$ 4,00 o pé');

    await page.getByRole('link', { name: produto }).click();
    await page.getByRole('button', { name: 'Remover produto' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Remover produto?' });
    await dialogo.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(page).toHaveURL(/\/produtos$/);
    await expect(page.getByText('Nenhum produto cadastrado')).toBeVisible();
  });
});
