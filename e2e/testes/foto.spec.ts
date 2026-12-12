import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { criarFeiranteComBanca, entrarComoFeirante, semRolagemLateral } from './ajudas';

/**
 * F2-S3 (US-43, US-44), critério 14: foto da banca e do produto. A foto de celular (grande, com EXIF de localização)
 * é reduzida no aparelho, regravada no servidor sem EXIF e aparece na vitrine e na página da banca.
 */

const SEGREDO_NO_EXIF = 'GPS-LOCAL-SECRETO';

/**
 * Faz no navegador uma foto "de celular": 4000 × 3000, JPEG de alta qualidade (alguns MB), com um bloco EXIF (APP1)
 * logo depois do início do arquivo, que leva um texto marcado para provar que não chega à foto servida.
 */
async function fotoDeCelular(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async (segredo) => {
    const tela = document.createElement('canvas');
    tela.width = 4000;
    tela.height = 3000;
    const ctx = tela.getContext('2d')!;
    const gradiente = ctx.createLinearGradient(0, 0, 4000, 3000);
    gradiente.addColorStop(0, '#2e7d32');
    gradiente.addColorStop(1, '#f9a825');
    ctx.fillStyle = gradiente;
    ctx.fillRect(0, 0, 4000, 3000);
    // Ruído leve: deixa o arquivo pesado como uma foto de verdade.
    const faixa = ctx.getImageData(0, 0, 4000, 500);
    for (let i = 0; i < faixa.data.length; i += 4) {
      const ruido = (Math.random() - 0.5) * 60;
      faixa.data[i] += ruido;
      faixa.data[i + 1] += ruido;
      faixa.data[i + 2] += ruido;
    }
    for (let y = 0; y < 3000; y += 500) {
      ctx.putImageData(faixa, 0, y);
    }
    const jpeg = new Uint8Array(
      await (await new Promise<Blob>((r) => tela.toBlob((b) => r(b!), 'image/jpeg', 0.95))).arrayBuffer(),
    );
    // APP1 "Exif\0\0" + TIFF big-endian com um IFD vazio + o texto marcado.
    const texto = new TextEncoder().encode(segredo);
    const tiff = [0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00];
    const corpo = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff, ...texto];
    const tamanho = corpo.length + 2;
    const app1 = [0xff, 0xe1, tamanho >> 8, tamanho & 0xff, ...corpo];
    const saida = new Uint8Array(jpeg.length + app1.length);
    saida.set(jpeg.subarray(0, 2), 0);
    saida.set(app1, 2);
    saida.set(jpeg.subarray(2), 2 + app1.length);
    let binario = '';
    for (let i = 0; i < saida.length; i += 0x8000) {
      binario += String.fromCharCode(...saida.subarray(i, i + 0x8000));
    }
    return btoa(binario);
  }, SEGREDO_NO_EXIF);
  return Buffer.from(base64, 'base64');
}

/** Largura e altura lidas do cabeçalho do JPEG (marcador SOF). */
function medidasDoJpeg(jpeg: Buffer): { largura: number; altura: number } {
  let i = 2;
  while (i < jpeg.length) {
    if (jpeg[i] !== 0xff) {
      i++;
      continue;
    }
    const marcador = jpeg[i + 1];
    const tamanho = jpeg.readUInt16BE(i + 2);
    if (marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador)) {
      return { altura: jpeg.readUInt16BE(i + 5), largura: jpeg.readUInt16BE(i + 7) };
    }
    i += 2 + tamanho;
  }
  throw new Error('JPEG sem SOF');
}

async function fotoIdDaBanca(api: APIRequestContext, token: string): Promise<string> {
  const r = await api.get('/api/v1/feirante/banca', { headers: { Authorization: `Bearer ${token}` } });
  expect(r.status()).toBe(200);
  const { fotoId } = (await r.json()) as { fotoId?: string };
  expect(fotoId, 'a banca tem foto').toBeTruthy();
  return fotoId!;
}

test.describe('Fotos de produto e banca (F2-S3)', () => {
  test('foto grande com EXIF vira foto leve sem EXIF e aparece na vitrine e na página da banca', async ({
    page,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);

    const original = await fotoDeCelular(page);
    expect(original.length, 'a foto de teste é maior que o limite do servidor').toBeGreaterThan(1_048_576);
    expect(original.includes(SEGREDO_NO_EXIF)).toBe(true);

    await page.goto('/minha-banca');
    const secao = page.getByRole('region', { name: 'Foto da banca' });
    await expect(secao.getByText('Sem foto.')).toBeVisible();
    await secao.locator('input[type="file"]').setInputFiles({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: original });
    await expect(secao.getByRole('img', { name: 'Prévia da foto' })).toBeVisible();
    await secao.getByRole('button', { name: 'Salvar foto' }).click();
    await expect(secao.getByText('Foto salva.')).toBeVisible();
    await semRolagemLateral(page);

    // A foto servida: menor que 300 KB, lado maior até 1280 px, sem EXIF e sem o texto marcado.
    const fotoId = await fotoIdDaBanca(request, feirante.token);
    const grande = await request.get(`/api/v1/public/imagens/${fotoId}`);
    expect(grande.status()).toBe(200);
    expect(grande.headers()['content-type']).toBe('image/jpeg');
    expect(grande.headers()['cache-control']).toContain('max-age=86400');
    const corpo = await grande.body();
    expect(corpo.length).toBeLessThan(300 * 1024);
    expect(corpo.includes('Exif')).toBe(false);
    expect(corpo.includes(SEGREDO_NO_EXIF)).toBe(false);
    const medidas = medidasDoJpeg(corpo);
    expect(Math.max(medidas.largura, medidas.altura)).toBeLessThanOrEqual(1280);
    expect(medidas.largura).toBeGreaterThan(medidas.altura);
    const miniatura = await request.get(`/api/v1/public/imagens/${fotoId}/miniatura`);
    expect(miniatura.status()).toBe(200);
    expect(Math.max(...Object.values(medidasDoJpeg(await miniatura.body())))).toBeLessThanOrEqual(320);

    // Foto do produto, na tela do produto.
    const produto = feirante.produtos[0];
    await page.goto(`/produtos/${produto.id}`);
    const secaoProduto = page.getByRole('region', { name: 'Foto do produto' });
    await secaoProduto.locator('input[type="file"]').setInputFiles({ name: 'IMG_0002.jpg', mimeType: 'image/jpeg', buffer: original });
    await secaoProduto.getByRole('button', { name: 'Salvar foto' }).click();
    await expect(secaoProduto.getByText('Foto salva.')).toBeVisible();
    await semRolagemLateral(page);

    // Vitrine: busca pelo nome único da banca mostra a miniatura da banca e a do produto.
    await page.goto(`/?q=${encodeURIComponent(feirante.banca)}`);
    const banca = page
      .getByRole('region', { name: 'Bancas' })
      .getByRole('listitem')
      .filter({ has: page.getByRole('link', { name: feirante.banca, exact: true }) });
    const miniaturaDaBanca = banca.locator('img.miniatura');
    await expect(miniaturaDaBanca).toHaveAttribute('src', `/api/v1/public/imagens/${fotoId}/miniatura`);
    await expect.poll(() => miniaturaDaBanca.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await semRolagemLateral(page);

    // Página da banca: a foto grande no topo, com o nome, e a miniatura do produto.
    await page.goto(`/bancas/${feirante.bancaId}`);
    const topo = page.getByRole('img', { name: `Foto da banca ${feirante.banca}` });
    await expect(topo).toBeVisible();
    await expect.poll(() => topo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    const itemDoProduto = page.getByRole('listitem').filter({ hasText: produto.nome });
    await expect(itemDoProduto.locator('img.miniatura')).toHaveCount(1);
    await semRolagemLateral(page);
  });

  test('arquivo que não é foto é recusado no aparelho e no servidor; corpo acima de 1 MB recebe 413', async ({
    page,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/minha-banca');
    const secao = page.getByRole('region', { name: 'Foto da banca' });
    await secao
      .locator('input[type="file"]')
      .setInputFiles({ name: 'foto.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('isto é um texto, não uma foto') });
    await expect(secao.getByText('Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG.')).toBeVisible();
    await expect(secao.getByRole('button', { name: 'Salvar foto' })).toHaveCount(0);

    const cabecalhos = { Authorization: `Bearer ${feirante.token}`, 'Content-Type': 'image/jpeg' };
    const texto = await request.put('/api/v1/feirante/banca/foto', { headers: cabecalhos, data: Buffer.from('texto') });
    expect(texto.status()).toBe(400);
    expect(((await texto.json()) as { codigo: string }).codigo).toBe('FOTO_INVALIDA');
    const grande = await request.put('/api/v1/feirante/banca/foto', {
      headers: cabecalhos,
      data: Buffer.alloc(1_500_000, 0xff),
    });
    expect(grande.status()).toBe(413);
  });

  test('sem rede, a foto não sobe: "Foto não enviada." e "Tentar de novo" envia depois', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    const original = await fotoDeCelular(page);
    await page.goto('/minha-banca');
    const secao = page.getByRole('region', { name: 'Foto da banca' });
    await secao.locator('input[type="file"]').setInputFiles({ name: 'IMG_0003.jpg', mimeType: 'image/jpeg', buffer: original });
    await expect(secao.getByRole('img', { name: 'Prévia da foto' })).toBeVisible();

    const cortarEnvio = (rota: import('@playwright/test').Route) =>
      rota.request().method() === 'PUT' ? rota.abort('internetdisconnected') : rota.continue();
    await page.route('**/api/v1/feirante/banca/foto', cortarEnvio);
    await secao.getByRole('button', { name: 'Salvar foto' }).click();
    await expect(secao.getByText('Foto não enviada.')).toBeVisible();
    await expect(secao.getByRole('img', { name: 'Prévia da foto' })).toBeVisible();
    const banca = await request.get('/api/v1/feirante/banca', { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(((await banca.json()) as { fotoId?: string }).fotoId ?? null).toBeNull();

    await page.unroute('**/api/v1/feirante/banca/foto', cortarEnvio);
    const tentar = secao.getByRole('button', { name: 'Tentar de novo' });
    // A falha marcou o aparelho como sem rede; o app confere a saúde da API sozinho e libera o botão.
    await expect(tentar).not.toHaveAttribute('aria-disabled', 'true', { timeout: 20_000 });
    await tentar.click();
    await expect(secao.getByText('Foto salva.')).toBeVisible();
    await fotoIdDaBanca(request, feirante.token);
  });
});
