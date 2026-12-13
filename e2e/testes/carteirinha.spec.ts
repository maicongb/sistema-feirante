import { expect, test } from '@playwright/test';
import {
  criarAssociadoComPinTrocado,
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoNome,
  novoNomeDeSetor,
  semRolagemLateral,
  tokenDaDiretoria,
  tokenDoFeirante,
  vincularBox,
} from './ajudas';

test.describe('Carteirinha com box e setor (US-06, critério 3 da S2)', () => {
  test('feirante com dois boxes vê "Box N · Setor" de cada um, sem rolagem no celular', async ({ page, request }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    // Nomes compridos de propósito: a carteirinha precisa caber em 360 px mesmo assim.
    const hortifruti = await criarSetor(request, novoNomeDeSetor('Hortifrúti e verduras orgânicas'));
    const alimentos = await criarSetor(request, novoNomeDeSetor('Alimentos'));
    const box1 = await criarBox(request, hortifruti);
    const box2 = await criarBox(request, alimentos);
    await vincularBox(request, box1, associado.id);
    await vincularBox(request, box2, associado.id);

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await expect(page.getByText(associado.nome, { exact: true })).toBeVisible();

    const lista = page.getByRole('list', { name: 'Boxes' });
    await expect(lista.getByRole('listitem')).toHaveCount(2);
    await expect(lista.getByRole('listitem').filter({ hasText: `Box ${box1.numero}` })).toHaveText(
      `Box ${box1.numero} · ${hortifruti.nome}`,
    );
    await expect(lista.getByRole('listitem').filter({ hasText: `Box ${box2.numero}` })).toHaveText(
      `Box ${box2.numero} · ${alimentos.nome}`,
    );
    await expect(page.getByText('Boxes: nenhum box vinculado')).toHaveCount(0);

    const rolagem = await page.evaluate(() => ({
      conteudo: document.documentElement.scrollHeight,
      janela: window.innerHeight,
    }));
    expect(rolagem.conteudo, 'a carteirinha com dois boxes cabe na tela sem rolar').toBeLessThanOrEqual(rolagem.janela);
    await semRolagemLateral(page);

    // A API devolve o mesmo ao feirante.
    const r = await request.get('/api/v1/feirante/carteirinha', {
      headers: { Authorization: `Bearer ${await tokenDoFeirante(request, associado.telefone, associado.pin)}` },
    });
    expect(r.status()).toBe(200);
    const corpo = (await r.json()) as { boxes: { numero: string; setor: string; local?: string }[] };
    expect(corpo.boxes).toEqual(
      expect.arrayContaining([
        { numero: box1.numero, setor: hortifruti.nome, local: hortifruti.local },
        { numero: box2.numero, setor: alimentos.nome, local: alimentos.local },
      ]),
    );
    expect(corpo.boxes).toHaveLength(2);
  });

  test('um box só aparece no singular, e o box desvinculado some da carteirinha', async ({ page, request }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    const setor = await criarSetor(request);
    const box = await criarBox(request, setor);
    await vincularBox(request, box, associado.id);

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page.getByRole('list', { name: 'Box', exact: true }).getByRole('listitem')).toHaveText(
      `Box ${box.numero} · ${setor.nome}`,
    );

    const token = await tokenDaDiretoria(request);
    const r = await request.delete(`/api/v1/admin/boxes/${box.id}/vinculo`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(r.status()).toBe(204);

    await page.reload();
    await expect(page.getByText('Boxes: nenhum box vinculado')).toBeVisible();
    await expect(page.getByText(`Box ${box.numero}`)).toHaveCount(0);
  });

  test('o feirante suspenso ainda entra e vê SUSPENSO na carteirinha', async ({ page, request }) => {
    const associado = await criarAssociadoComPinTrocado(request);

    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${associado.id}`);
    await page.getByRole('button', { name: 'Suspender associado' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Suspender', exact: true }).click();
    await expect(page.getByText('Associado suspenso.')).toBeVisible();
    await page.getByRole('button', { name: 'Sair' }).click();

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    const badge = page.locator('app-badge-status');
    await expect(badge).toHaveText('SUSPENSO');
    await expect(badge).toHaveAttribute('data-status', 'suspenso');
    await semRolagemLateral(page);
  });
});

test.describe('Setores e boxes por lugar (FI-S2)', () => {
  test('a Diretoria cria o mesmo número de box em outro lugar, e a feirante vê cada box com o lugar', async ({
    page,
    request,
  }) => {
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const lugar = novoNome('Samambaia');
    const r = await request.post('/api/v1/admin/lugares', { headers, data: { nome: lugar } });
    expect(r.status(), 'cadastro do lugar pela API').toBe(201);
    const { id: lugarId } = (await r.json()) as { id: number };

    const noPadrao = await criarSetor(request);
    const box = await criarBox(request, noPadrao);
    const setorNoLugar = novoNomeDeSetor('Setor B');

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/setores');
    await page.getByLabel('Lugar', { exact: true }).selectOption({ label: lugar });
    await expect(page.getByText(noPadrao.nome, { exact: true })).toHaveCount(0);
    await page.getByLabel('Nome do novo setor').fill(setorNoLugar);
    await page.getByRole('button', { name: 'Adicionar setor' }).click();
    await expect(page.getByText(`Setor ${setorNoLugar} adicionado.`)).toBeVisible();
    await page.getByLabel('Número do novo box').fill(box.numero);
    await page.getByLabel('Setor do box').selectOption({ label: setorNoLugar });
    await page.getByRole('button', { name: 'Adicionar box' }).click();
    await expect(page.getByText(`Box ${box.numero} adicionado.`)).toBeVisible();
    await semRolagemLateral(page);

    const doLugar = (await (await request.get(`/api/v1/admin/boxes?localId=${lugarId}`, { headers })).json()) as {
      id: number;
      numero: string;
    }[];
    const outro = doLugar.find((b) => b.numero === box.numero)!;
    const associado = await criarAssociadoComPinTrocado(request);
    await vincularBox(request, box, associado.id);
    await vincularBox(request, { id: outro.id, numero: box.numero, setor: { id: 0, nome: setorNoLugar, local: lugar } }, associado.id);

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    const itens = page.getByRole('list', { name: 'Boxes' }).getByRole('listitem');
    await expect(itens).toHaveCount(2);
    await expect(itens.filter({ hasText: lugar })).toHaveText(`Box ${box.numero} · ${setorNoLugar} · ${lugar}`);
    await expect(itens.filter({ hasText: noPadrao.nome })).toHaveText(`Box ${box.numero} · ${noPadrao.nome} · ${noPadrao.local}`);
  });
});
