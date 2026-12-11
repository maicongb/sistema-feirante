import { expect, test } from '@playwright/test';
import { comProduto, criarFeiranteComBanca, entrarComoFeirante, novoNome } from './ajudas';

test.describe('Disponibilidade com e sem conexão (US-28, US-38, critério 2 da S3)', () => {
  test('com conexão a troca vai na hora e mostra "Enviado"', async ({ page, request }) => {
    const nome = novoNome('Couve');
    const feirante = await criarFeiranteComBanca(request, [nome]);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/produtos');

    const item = page.getByRole('listitem').filter({ hasText: nome });
    await item.getByRole('button', { name: comProduto('Disponível', nome) }).click();
    await expect(item.getByRole('button', { name: comProduto('Indisponível', nome) })).toHaveAttribute('aria-pressed', 'false');
    await expect(item.getByText('Enviado')).toBeVisible();

    const r = await request.get('/api/v1/feirante/produtos', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const produtos = (await r.json()) as { nome: string; disponivel: boolean }[];
    expect(produtos.find((p) => p.nome === nome)?.disponivel).toBe(false);
  });

  test('sem conexão a troca fica "Pendente de envio" e é enviada quando a rede volta', async ({ page, context, request, browser }) => {
    const nomes = [novoNome('Abóbora'), novoNome('Batata')];
    const feirante = await criarFeiranteComBanca(request, nomes);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/produtos');
    await expect(page.getByRole('listitem').filter({ hasText: nomes[0] })).toBeVisible();

    await context.setOffline(true);
    await expect(page.getByText('Sem conexão. Você vê dados salvos.')).toBeVisible();
    for (const nome of nomes) {
      const item = page.getByRole('listitem').filter({ hasText: nome });
      await item.getByRole('button', { name: comProduto('Disponível', nome) }).click();
      await expect(item.getByText('Pendente de envio')).toBeVisible();
    }

    await context.setOffline(false);
    for (const nome of nomes) {
      await expect(page.getByRole('listitem').filter({ hasText: nome }).getByText('Enviado')).toBeVisible({ timeout: 20_000 });
    }
    await expect(page.getByText('Pendente de envio')).toHaveCount(0);

    const r = await request.get('/api/v1/feirante/produtos', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const produtos = (await r.json()) as { nome: string; disponivel: boolean }[];
    for (const nome of nomes) {
      expect(produtos.find((p) => p.nome === nome)?.disponivel).toBe(false);
    }

    // A página pública (vista por outra pessoa) mostra "Indisponível".
    const visitante = await browser.newPage();
    await visitante.goto(`/bancas/${feirante.bancaId}`);
    await expect(visitante.getByRole('listitem').filter({ hasText: nomes[0] })).toContainText('Indisponível');
    await visitante.close();
  });
});
