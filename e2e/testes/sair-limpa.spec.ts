import { expect, test } from '@playwright/test';
import { comProduto, criarFeiranteComBanca, entrarComoFeirante, novoNome } from './ajudas';

test.describe('Sair limpa o aparelho (critério 5 da S3)', () => {
  test('sair com ação pendente avisa e, confirmando, limpa os dados do aparelho', async ({ page, context, request }) => {
    const nome = novoNome('Cenoura');
    const feirante = await criarFeiranteComBanca(request, [nome]);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/produtos');
    const item = page.getByRole('listitem').filter({ hasText: nome });
    await expect(item).toBeVisible();

    await context.setOffline(true);
    await item.getByRole('button', { name: comProduto('Disponível', nome) }).click();
    await expect(item.getByText('Pendente de envio')).toBeVisible();

    await page.getByRole('navigation', { name: 'Feirante' }).getByRole('link', { name: 'Carteirinha' }).click();
    await page.getByRole('button', { name: 'Sair' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Sair do app?' });
    await expect(dialogo).toContainText('Você tem 1 alteração pendente de envio.');
    await dialogo.getByRole('button', { name: 'Sair mesmo assim' }).click();
    await expect(page).toHaveURL(/\/entrar$/);

    const restos = await page.evaluate(async () => {
      const banco = await new Promise<IDBDatabase>((ok, falha) => {
        const pedido = indexedDB.open('feira');
        pedido.onsuccess = () => ok(pedido.result);
        pedido.onerror = () => falha(pedido.error);
      });
      const contar = (loja: string) =>
        new Promise<number>((ok) => {
          if (!banco.objectStoreNames.contains(loja)) {
            ok(0);
            return;
          }
          const r = banco.transaction(loja).objectStore(loja).count();
          r.onsuccess = () => ok(r.result);
        });
      const total = (await contar('dados')) + (await contar('fila'));
      banco.close();
      return total;
    });
    expect(restos, 'nada do feirante fica guardado no aparelho').toBe(0);

    await context.setOffline(false);
    const r = await request.get('/api/v1/feirante/produtos', { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(((await r.json()) as { nome: string; disponivel: boolean }[]).find((p) => p.nome === nome)?.disponivel).toBe(true);
  });
});
