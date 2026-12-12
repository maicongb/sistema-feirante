import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { criarFeiranteComBanca, entrarComoDiretoria, entrarComoFeirante, semRolagemLateral, tokenDaDiretoria } from './ajudas';

/**
 * F2-S4 (US-45, US-46), critério 14: o feirante anexa o print do pagamento a uma cobrança em aberto, o print nunca
 * sai pelo endereço público e a Diretoria vê o print no diálogo de baixa. O apagar depois de 90 dias é provado nos
 * testes de integração (não dá para avançar o relógio no E2E).
 */

const AVISO =
  'O comprovante ajuda a Diretoria a conferir seu pagamento. Só você e a Diretoria veem. Ele é apagado 90 dias depois da baixa ou do cancelamento.';

/** Data de negócio no fuso da feira, como o backend calcula "hoje". */
function dataIso(dias: number): string {
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function lancarTaxa(api: APIRequestContext, associadoId: number, descricao: string): Promise<number> {
  const r = await api.post('/api/v1/admin/lancamentos', {
    headers: { Authorization: `Bearer ${await tokenDaDiretoria(api)}` },
    data: { associadoId, descricao, valor: 45, vencimento: dataIso(5) },
  });
  expect(r.status(), 'taxa avulsa pela API').toBe(201);
  return ((await r.json()) as { id: number }).id;
}

/** Um print de tela em PNG, em pé, como o do aplicativo do banco. */
async function printDeTela(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const tela = document.createElement('canvas');
    tela.width = 1080;
    tela.height = 2340;
    const ctx = tela.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1080, 2340);
    ctx.fillStyle = '#1b5e20';
    ctx.font = 'bold 96px sans-serif';
    ctx.fillText('Pix enviado', 120, 400);
    ctx.font = '72px sans-serif';
    ctx.fillText('R$ 45,00', 120, 560);
    const png = new Uint8Array(await (await new Promise<Blob>((r) => tela.toBlob((b) => r(b!), 'image/png'))).arrayBuffer());
    let binario = '';
    for (let i = 0; i < png.length; i += 0x8000) {
      binario += String.fromCharCode(...png.subarray(i, i + 0x8000));
    }
    return btoa(binario);
  });
  return Buffer.from(base64, 'base64');
}

test.describe('Comprovante do pagamento (F2-S4)', () => {
  test('o feirante anexa o print, ninguém de fora vê, e a Diretoria confere antes da baixa', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const descricao = `Taxa E2E comprovante ${feirante.id}`;
    const lancamentoId = await lancarTaxa(request, feirante.id, descricao);

    // Feirante: anexa o print na tela de mensalidades.
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/mensalidades');
    await expect(page.getByRole('heading', { name: 'Mensalidades', level: 1 })).toBeVisible();
    const item = page.getByRole('listitem').filter({ hasText: descricao });
    await expect(item).toContainText('R$ 45,00');
    await expect(item.getByText(AVISO)).toHaveCount(0);
    await item.getByRole('button', { name: /Anexar comprovante \(opcional\)/ }).click();
    await expect(item.getByText(AVISO)).toBeVisible();
    const secao = item.getByRole('region', { name: 'Comprovante do pagamento' });
    await expect(secao.getByText('Sem comprovante.')).toBeVisible();
    await secao.locator('input[type="file"]').setInputFiles({
      name: 'Screenshot_pix.png',
      mimeType: 'image/png',
      buffer: await printDeTela(page),
    });
    await expect(secao.getByRole('img', { name: 'Prévia do comprovante' })).toBeVisible();
    await secao.getByRole('button', { name: 'Enviar comprovante' }).click();
    await expect(secao.getByText('Comprovante enviado.')).toBeVisible();
    await expect(item).toContainText('Pagamento informado');
    await expect(item.getByRole('button', { name: /Ver ou trocar comprovante/ })).toBeVisible();
    await semRolagemLateral(page);

    // O print é do feirante e da Diretoria: o endereço público não entrega.
    const minhas = await request.get('/api/v1/feirante/lancamentos', {
      headers: { Authorization: `Bearer ${feirante.token}` },
    });
    expect(minhas.status()).toBe(200);
    const lancamento = ((await minhas.json()) as { id: number; comprovanteId?: string }[]).find(
      (l) => l.id === lancamentoId,
    );
    expect(lancamento?.comprovanteId, 'o lançamento tem comprovante').toBeTruthy();
    expect((await request.get(`/api/v1/public/imagens/${lancamento!.comprovanteId}`)).status()).toBe(404);
    expect((await request.get(`/api/v1/public/imagens/${lancamento!.comprovanteId}/miniatura`)).status()).toBe(404);
    const doFeirante = await request.get(`/api/v1/feirante/lancamentos/${lancamentoId}/comprovante`, {
      headers: { Authorization: `Bearer ${feirante.token}` },
    });
    expect(doFeirante.status()).toBe(200);
    expect(doFeirante.headers()['cache-control']).toContain('no-store');
    expect((await request.get(`/api/v1/admin/lancamentos/${lancamentoId}/comprovante`)).status()).toBe(401);

    // Diretoria: vê o selo, o print ampliado no diálogo de baixa e dá a baixa.
    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/cobranca?associadoId=${feirante.id}`);
    await expect(page.getByRole('heading', { name: 'Cobranças', level: 1 })).toBeVisible();
    const naLista = page.getByRole('listitem').filter({ hasText: descricao });
    await expect(naLista).toContainText('Com comprovante');
    await expect(naLista).toContainText('Pagamento informado');
    await semRolagemLateral(page);
    await naLista.getByRole('button', { name: /^Dar baixa/ }).click();
    const dialogo = page.getByRole('dialog', { name: 'Dar baixa' });
    const print = dialogo.getByRole('img', { name: 'Comprovante do pagamento' });
    await expect(print).toBeVisible();
    await expect.poll(() => print.evaluate((img: HTMLImageElement) => img.naturalHeight)).toBeGreaterThan(0);
    await semRolagemLateral(page);
    await dialogo.getByRole('button', { name: 'Confirmar baixa' }).click();
    await expect(page.getByText('Baixa registrada.')).toBeVisible();
    await expect(naLista).toContainText('Pago');

    // Depois da baixa o print continua ali para consulta até ser apagado.
    await naLista.getByRole('button', { name: /^Ver comprovante/ }).click();
    await expect(naLista.getByRole('img', { name: 'Comprovante do pagamento' })).toBeVisible();
    await semRolagemLateral(page);
  });
});
