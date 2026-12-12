import { expect, test } from '@playwright/test';
import {
  criarAssociadoComPinTrocado,
  criarBox,
  criarFeiranteComBanca,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  semRolagemLateral,
  tokenDoFeirante,
  vincularBox,
} from './ajudas';

/** F2-S2 (US-42), critérios 14 e 15: cartaz da banca com QR Code para a página pública, feirante e Diretoria. */
test.describe('Cartaz da banca com QR Code (F2-S2)', () => {
  test('feirante abre o cartaz, imprime só o cartaz e o endereço leva à página da banca', async ({ page, browser, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const box = await criarBox(request, await criarSetor(request));
    await vincularBox(request, box, feirante.id);

    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/minha-banca');
    await page.getByRole('link', { name: 'Cartaz da banca' }).click();
    await expect(page).toHaveURL(/\/minha-banca\/cartaz$/);
    await expect(page.getByRole('heading', { name: 'Cartaz da banca', level: 1 })).toBeVisible();

    const cartaz = page.getByRole('article', { name: `Cartaz da banca ${feirante.banca}` });
    await expect(cartaz).toContainText(feirante.banca);
    await expect(cartaz).toContainText(`Box ${box.numero} · ${box.setor.nome}`);
    await expect(cartaz.getByRole('img', { name: 'QR Code da página da banca' })).toBeVisible();
    const origem = new URL(page.url()).origin;
    const curto = `${origem.replace(/^https?:\/\//, '')}/bancas/${feirante.bancaId}`;
    await expect(cartaz.getByText(curto, { exact: true })).toBeVisible();
    await expect(page.getByText('Sua banca não aparece na vitrine agora.')).toHaveCount(0);
    await semRolagemLateral(page);

    // Na impressão saem só o cartaz: sem botão, sem link de voltar, sem menu.
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('button', { name: 'Imprimir' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Voltar para Minha banca' })).toBeHidden();
    await expect(cartaz.getByRole('img', { name: 'QR Code da página da banca' })).toBeVisible();
    await page.emulateMedia({ media: 'screen' });

    // O endereço do cartaz (o mesmo do QR) abre a página pública da banca para quem não está logado.
    const visitante = await browser.newPage();
    await visitante.goto(`${origem}/bancas/${feirante.bancaId}`);
    await expect(visitante.getByRole('heading', { name: feirante.banca, level: 1 })).toBeVisible();
    await visitante.close();
  });

  test('banca fora da vitrine: o feirante vê o aviso antes de imprimir', async ({ page, request }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    const token = await tokenDoFeirante(request, associado.telefone, associado.pin);
    const r = await request.get('/api/v1/feirante/banca', { headers: { Authorization: `Bearer ${token}` } });
    expect(r.status(), 'banca aberta pela API').toBe(200);

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/minha-banca/cartaz');
    await expect(page.getByText('Sua banca não aparece na vitrine agora.')).toBeVisible();
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByText('Sua banca não aparece na vitrine agora.')).toBeHidden();
  });

  test('Diretoria imprime o cartaz pela ficha do associado e acha a banca na lista de cartazes', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    await entrarComoDiretoria(page);

    await page.goto(`/diretoria/associados/${feirante.id}`);
    await page.getByRole('link', { name: 'Cartaz da banca' }).click();
    await expect(page).toHaveURL(new RegExp(`/diretoria/cartazes\\?associado=${feirante.id}$`));
    await expect(page.getByText('1 cartaz, numa folha.')).toBeVisible();
    await expect(page.getByRole('article', { name: `Cartaz da banca ${feirante.banca}` })).toBeVisible();
    await expect(page.getByText('Fora da vitrine agora')).toHaveCount(0);
    await semRolagemLateral(page);

    await page.getByRole('link', { name: 'Voltar para o associado' }).click();
    await expect(page).toHaveURL(new RegExp(`/diretoria/associados/${feirante.id}$`));

    await page.goto('/diretoria/associados');
    await page.getByRole('link', { name: 'Cartazes das bancas' }).click();
    await expect(page).toHaveURL(/\/diretoria\/cartazes$/);
    await expect(page.getByRole('heading', { name: 'Cartazes das bancas', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: `Cartaz de ${feirante.banca}` })).toBeVisible();
  });
});
