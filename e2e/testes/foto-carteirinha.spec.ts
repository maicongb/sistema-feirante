import { Page, expect, test } from '@playwright/test';
import {
  criarAssociadoComPinTrocado,
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoNomeDeSetor,
  semRolagemLateral,
  tokenDaDiretoria,
  vincularBox,
} from './ajudas';

/**
 * F2-S5 (US-07, DF-8): a Diretoria põe a foto na ficha do associado; o feirante a vê na carteirinha, também sem rede,
 * e ela sai do celular quando ele sai do app. A foto nunca tem endereço público.
 */

/** Foto em retrato feita no navegador (como a da câmera do celular), em JPEG. */
async function fotoEmRetrato(page: Page, cor: string): Promise<Buffer> {
  const base64 = await page.evaluate(async (fundo) => {
    const tela = document.createElement('canvas');
    tela.width = 900;
    tela.height = 1200;
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, 900, 1200);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(450, 450, 220, 0, Math.PI * 2);
    ctx.fill();
    const blob = await new Promise<Blob>((r) => tela.toBlob((b) => r(b!), 'image/jpeg', 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binario = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binario);
  }, cor);
  return Buffer.from(base64, 'base64');
}

/** Quantos registros do app ficaram no IndexedDB do aparelho (dados e fila). */
async function restosNoAparelho(page: Page): Promise<number> {
  return page.evaluate(async () => {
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
}

test.describe('Foto na carteirinha (F2-S5)', () => {
  test('Diretoria põe a foto; o feirante a vê na carteirinha, sem rede também, e ela sai do aparelho ao sair', async ({
    page,
    context,
    request,
  }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    // Dois boxes com setor de nome comprido: a carteirinha com foto ainda cabe em 360 × 640 sem rolar.
    const hortifruti = await criarSetor(request, novoNomeDeSetor('Hortifrúti e verduras orgânicas'));
    const alimentos = await criarSetor(request, novoNomeDeSetor('Alimentos'));
    await vincularBox(request, await criarBox(request, hortifruti), associado.id);
    await vincularBox(request, await criarBox(request, alimentos), associado.id);

    // 1. Diretoria, na ficha do associado.
    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${associado.id}`);
    const secao = page.getByRole('region', { name: 'Foto do associado' });
    await expect(secao.getByText('Sem foto.')).toBeVisible();
    await expect(page.getByText('A foto serve só para identificar o associado na feira.')).toBeVisible();
    await secao
      .locator('input[type="file"]')
      .setInputFiles({ name: 'IMG_1001.jpg', mimeType: 'image/jpeg', buffer: await fotoEmRetrato(page, '#2e7d32') });
    await expect(secao.getByRole('img', { name: 'Prévia da foto do associado' })).toBeVisible();
    await secao.getByRole('button', { name: 'Salvar foto' }).click();
    await expect(secao.getByText('Foto salva.')).toBeVisible();
    await semRolagemLateral(page);

    // 2. Nunca pública: o endereço da vitrine não serve a foto do associado.
    const diretoria = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const ficha = await request.get(`/api/v1/admin/associados/${associado.id}`, { headers: diretoria });
    const { fotoId } = (await ficha.json()) as { fotoId?: string };
    expect(fotoId, 'a ficha tem a foto').toBeTruthy();
    expect((await request.get(`/api/v1/public/imagens/${fotoId}`)).status()).toBe(404);
    expect((await request.get(`/api/v1/public/imagens/${fotoId}/miniatura`)).status()).toBe(404);
    await page.getByRole('button', { name: 'Sair' }).click();

    // 3. Feirante: a foto ao lado do nome, sem rolagem.
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    const foto = page.getByRole('img', { name: `Foto de ${associado.nome}` });
    await expect(foto).toBeVisible();
    await expect.poll(() => foto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByRole('list', { name: 'Boxes' }).getByRole('listitem')).toHaveCount(2);
    const rolagem = await page.evaluate(() => ({
      conteudo: document.documentElement.scrollHeight,
      janela: window.innerHeight,
    }));
    expect(rolagem.conteudo, 'a carteirinha com foto e dois boxes cabe na tela sem rolar').toBeLessThanOrEqual(
      rolagem.janela,
    );
    await semRolagemLateral(page);
    const primeira = await foto.getAttribute('src');

    // 4. Sem rede: a carteirinha guardada abre com a foto e "Atualizado em".
    await page.getByRole('main').getByRole('link', { name: 'Mensalidades' }).click();
    await expect(page).toHaveURL(/\/mensalidades$/);
    await context.setOffline(true);
    await page.getByRole('navigation', { name: 'Feirante' }).getByRole('link', { name: 'Carteirinha' }).click();
    await expect(page.getByRole('main').getByText(/Atualizado em/).first()).toBeVisible();
    await expect(foto).toBeVisible();
    await expect.poll(() => foto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await context.setOffline(false);

    // 5. A Diretoria troca a foto: na próxima abertura com rede, a carteirinha mostra a nova.
    const troca = await request.put(`/api/v1/admin/associados/${associado.id}/foto`, {
      headers: { ...diretoria, 'Content-Type': 'image/jpeg' },
      data: await fotoEmRetrato(page, '#f9a825'),
    });
    expect(troca.status()).toBe(200);
    await page.reload();
    await expect(foto).toBeVisible();
    await expect.poll(() => foto.getAttribute('src')).not.toBe(primeira);

    // 6. Sair: nada do feirante, nem a foto, fica no aparelho.
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/entrar$/);
    expect(await restosNoAparelho(page), 'nada do feirante fica guardado no aparelho').toBe(0);
  });

  test('o feirante não põe nem tira a foto, e não vê a de outro', async ({ page, request }) => {
    const maria = await criarAssociadoComPinTrocado(request);
    const jose = await criarAssociadoComPinTrocado(request);
    const login = async (a: typeof maria) => {
      const r = await request.post('/api/v1/auth/feirante/login', { data: { telefone: a.telefone.e164, pin: a.pin } });
      return { Authorization: `Bearer ${((await r.json()) as { accessToken: string }).accessToken}` };
    };
    const diretoria = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const jpeg = await fotoEmRetrato(page, '#1565c0');
    const posta = await request.put(`/api/v1/admin/associados/${maria.id}/foto`, {
      headers: { ...diretoria, 'Content-Type': 'image/jpeg' },
      data: jpeg,
    });
    expect(posta.status()).toBe(200);

    const tokenMaria = await login(maria);
    const tokenJose = await login(jose);
    expect((await request.get('/api/v1/feirante/carteirinha/foto', { headers: tokenMaria })).status()).toBe(200);
    expect((await request.get('/api/v1/feirante/carteirinha/foto', { headers: tokenJose })).status()).toBe(404);
    const tentativa = await request.put(`/api/v1/admin/associados/${maria.id}/foto`, {
      headers: { ...tokenMaria, 'Content-Type': 'image/jpeg' },
      data: jpeg,
    });
    expect(tentativa.status()).toBe(403);
    expect((await request.delete(`/api/v1/admin/associados/${maria.id}/foto`, { headers: tokenMaria })).status()).toBe(
      403,
    );
    const grande = await request.put(`/api/v1/admin/associados/${maria.id}/foto`, {
      headers: { ...diretoria, 'Content-Type': 'image/jpeg' },
      data: Buffer.alloc(1_500_000, 0xff),
    });
    expect(grande.status()).toBe(413);
  });
});
