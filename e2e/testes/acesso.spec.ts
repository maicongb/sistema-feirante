import { expect, test } from '@playwright/test';
import { PIN_NOVO, criarAssociado, entrarComoFeirante, tokenDaDiretoria, trocarPin } from './ajudas';

test.describe('Acesso por perfil e sessão (US-04, critérios 8 e 9)', () => {
  test('sem sessão, a carteirinha leva à entrada do feirante', async ({ page }) => {
    await page.goto('/carteirinha');
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  });

  test('feirante não abre a tela nem a API da Diretoria', async ({ page, request }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);

    await page.goto('/diretoria/associados');
    await expect(page).toHaveURL(/\/diretoria\/entrar$/);

    const login = await request.post('/api/v1/auth/feirante/login', {
      data: { telefone: associado.telefone.e164, pin: PIN_NOVO },
    });
    const { accessToken } = (await login.json()) as { accessToken: string };
    const lista = await request.get('/api/v1/admin/associados', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(lista.status()).toBe(403);
  });

  test('Diretoria redefine o PIN e a sessão antiga do feirante cai', async ({ page, request }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);

    const token = await tokenDaDiretoria(request);
    const r = await request.put(`/api/v1/admin/associados/${associado.id}/pin`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { pinNovo: '357924' },
    });
    expect(r.status()).toBe(204);

    // O token guardado no aparelho deixou de valer: o app manda entrar de novo.
    await page.reload();
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByText('Sua sessão acabou. Entre de novo.')).toBeVisible();

    // Com o PIN redefinido, a troca volta a ser exigida.
    await entrarComoFeirante(page, associado.telefone.mascarado, '357924');
    await expect(page).toHaveURL(/\/trocar-pin$/);
  });
});
