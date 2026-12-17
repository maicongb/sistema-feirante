import { expect, test } from '@playwright/test';
import {
  criarAssociadoComPinTrocado,
  criarBox,
  criarFeiranteComBanca,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoNome,
  semRolagemLateral,
  tokenDaDiretoria,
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

  test('banca com box em dois lugares: uma folha por lugar, cada uma com o box de lá, e a escolha de lugar', async ({
    page,
    request,
  }) => {
    // Os dias de feira são globais e outros testes rodam junto, então este usa só boxes: sem dia marcado, a folha
    // mostra o lugar e o box (a regra dos dias por lugar fica no CartazIT).
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const lugar = novoNome('Samambaia');
    const r = await request.post('/api/v1/admin/lugares', { headers, data: { nome: lugar } });
    expect(r.status(), 'cadastro do lugar pela API').toBe(201);
    const { id: lugarId } = (await r.json()) as { id: number };
    const feirante = await criarFeiranteComBanca(request);
    const noPadrao = await criarBox(request, await criarSetor(request));
    const noLugar = await criarBox(request, await criarSetor(request, undefined, lugarId));
    await vincularBox(request, noPadrao, feirante.id);
    await vincularBox(request, noLugar, feirante.id);

    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/minha-banca/cartaz');
    const folhas = page.getByRole('article', { name: `Cartaz da banca ${feirante.banca}` });
    await expect(folhas).toHaveCount(2);
    const doPadrao = page.getByRole('article', { name: `Cartaz da banca ${feirante.banca}, ${noPadrao.setor.local}` });
    const doLugar = page.getByRole('article', { name: `Cartaz da banca ${feirante.banca}, ${lugar}` });
    await expect(doPadrao).toContainText(`Box ${noPadrao.numero} · ${noPadrao.setor.nome}`);
    await expect(doPadrao).not.toContainText(`Box ${noLugar.numero}`);
    await expect(doPadrao).toContainText(`Também: ${lugar}`);
    await expect(doLugar).toContainText(`Box ${noLugar.numero} · ${noLugar.setor.nome}`);
    await expect(doLugar).not.toContainText(`Box ${noPadrao.numero}`);
    await expect(doLugar.getByRole('img', { name: 'QR Code da página da banca' })).toBeVisible();
    await semRolagemLateral(page);

    // Na impressão, cada folha numa página, sem a escolha de lugar.
    await page.emulateMedia({ media: 'print' });
    await expect(page.getByLabel('Lugar', { exact: true })).toBeHidden();
    for (const folha of [doPadrao, doLugar]) {
      await expect(folha.getByRole('img', { name: 'QR Code da página da banca' })).toBeVisible();
      expect(await folha.evaluate((el) => getComputedStyle(el).breakAfter)).toBe('page');
    }
    await page.emulateMedia({ media: 'screen' });

    // Escolhendo o lugar, fica só a folha de lá.
    await page.getByLabel('Lugar', { exact: true }).selectOption({ label: lugar });
    await expect(folhas).toHaveCount(1);
    await expect(doLugar).toBeVisible();

    // A Diretoria, escolhendo o mesmo lugar, imprime a folha de lá dessa banca.
    await page.evaluate(() => localStorage.clear());
    await page.context().clearCookies();
    await entrarComoDiretoria(page);
    await page.goto('/diretoria/cartazes');
    await page.getByLabel('Lugar', { exact: true }).selectOption({ label: lugar });
    await expect(page.getByRole('region', { name: `Cartaz de ${feirante.banca}, ${lugar}` })).toContainText(
      `Box ${noLugar.numero}`,
    );
    await expect(page.getByRole('region', { name: `Cartaz de ${feirante.banca}, ${noPadrao.setor.local}` })).toHaveCount(
      0,
    );
  });
});
