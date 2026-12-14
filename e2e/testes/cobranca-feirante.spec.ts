import { APIRequestContext, Page, expect, test } from '@playwright/test';
import {
  DIRETORIA,
  FeiranteComBanca,
  PIX_CIDADE,
  PIX_NOME_RECEBEDOR,
  criarFeiranteComBanca,
  entrarComoDiretoria,
  entrarComoFeirante,
  semRolagemLateral,
  tokenDaDiretoria,
} from './ajudas';

/**
 * S7: o feirante vê e informa o pagamento (US-12) e a inadimplência muda a vitrine (US-26). Não dá para avançar o
 * relógio no E2E; a rotina das 00:10 é coberta nos testes de integração. Aqui a inadimplência nasce de uma taxa
 * avulsa já vencida, que a Diretoria lança e que reavalia o associado na hora.
 *
 * A configuração de cobrança é única da feira; o teste só completa a chave Pix e o WhatsApp e confere o que é do
 * próprio associado do teste.
 */

const PIX = 'pix-e2e-s7@associacao.test';
const WHATSAPP = '+5511911112222';

/**
 * Data de negócio no fuso da feira (America/Sao_Paulo), como o backend calcula "hoje". Usar o fuso da máquina
 * (UTC na CI) fazia a baixa com data "de hoje" ser recusada como futura entre 21h e 0h de São Paulo.
 */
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

const comoDiretoria = async (api: APIRequestContext) => ({ Authorization: `Bearer ${await tokenDaDiretoria(api)}` });

async function configurarPagamento(api: APIRequestContext): Promise<void> {
  const headers = await comoDiretoria(api);
  const atual = (await (await api.get('/api/v1/admin/configuracao', { headers })).json()) as Record<string, unknown>;
  delete atual['pixComValor'];
  const r = await api.put('/api/v1/admin/configuracao', {
    headers,
    data: {
      ...atual,
      chavePix: PIX,
      whatsappAssociacao: WHATSAPP,
      pixNomeRecebedor: PIX_NOME_RECEBEDOR,
      pixCidade: PIX_CIDADE,
      // SEG-02: mudar o destino do Pix ou o WhatsApp pede a senha.
      senhaAtual: DIRETORIA.senha,
    },
  });
  expect(r.status(), 'configuração de pagamento pela API').toBe(200);
}

/** Campos do BR Code (id de 2 dígitos, tamanho de 2 dígitos, valor), sem descer nos campos internos. */
function camposDoPix(codigo: string): Map<string, string> {
  const campos = new Map<string, string>();
  for (let i = 0; i < codigo.length; ) {
    const id = codigo.slice(i, i + 2);
    const tamanho = Number(codigo.slice(i + 2, i + 4));
    campos.set(id, codigo.slice(i + 4, i + 4 + tamanho));
    i += 4 + tamanho;
  }
  return campos;
}

/** CRC16-CCITT-FALSE, conferido aqui sem usar o código do sistema. */
function crc16(texto: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(texto)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

async function lancarTaxaVencida(api: APIRequestContext, associadoId: number, dias = 60): Promise<number> {
  const r = await api.post('/api/v1/admin/lancamentos', {
    headers: await comoDiretoria(api),
    data: { associadoId, descricao: 'Taxa E2E vencida', valor: 40, vencimento: dataIso(-dias) },
  });
  expect(r.status(), 'taxa avulsa pela API').toBe(201);
  return ((await r.json()) as { id: number }).id;
}

async function naVitrine(api: APIRequestContext, banca: string): Promise<boolean> {
  const r = await api.get(`/api/v1/public/bancas?page=0&size=20&q=${encodeURIComponent(banca)}`);
  expect(r.status()).toBe(200);
  return ((await r.json()) as { totalElements: number }).totalElements > 0;
}

async function entrar(page: Page, f: FeiranteComBanca): Promise<void> {
  await entrarComoFeirante(page, f.telefone.e164, f.pin);
  await expect(page).toHaveURL(/\/carteirinha$/);
}

test.describe('Cobrança do feirante e inadimplência (US-12, US-26)', () => {
  test.describe.configure({ mode: 'serial' });

  test('dentro da tolerância avisa e a banca segue na vitrine; informar pagamento não muda a situação', async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'jornada do feirante: celular');
    await configurarPagamento(request);
    const feirante = await criarFeiranteComBanca(request);
    // 5 dias de atraso: dentro da tolerância padrão (15 dias).
    const lancamentoId = await lancarTaxaVencida(request, feirante.id, 5);
    expect(await naVitrine(request, feirante.banca)).toBe(true);

    await entrar(page, feirante);
    await expect(page.getByText(/Você tem mensalidade vencida\. Sua banca continua na vitrine por mais \d+ dias?\./)).toBeVisible();
    await page.getByRole('link', { name: 'Ver mensalidades' }).click();
    await expect(page).toHaveURL(/\/mensalidades$/);
    await expect(page.getByRole('heading', { name: 'Mensalidades', level: 1 })).toBeVisible();
    await semRolagemLateral(page);

    const item = page.getByRole('listitem').filter({ hasText: 'Taxa E2E vencida' });
    await expect(item).toContainText('R$ 40,00');
    await expect(item).toContainText('Vencido');
    await expect(page.getByText(PIX)).toBeVisible();

    // Informar: abre o WhatsApp numa aba nova e registra o aviso. O lançamento segue em aberto.
    const [aba] = await Promise.all([page.context().waitForEvent('page'), item.getByRole('link', { name: /Informar pagamento/ }).click()]);
    await aba.close();
    await expect(item).toContainText('Pagamento informado');
    await expect(item).toContainText('Vencido');
    await expect(page.getByText('Seu prazo continua contando até ela dar a baixa.')).toBeVisible();

    // A Diretoria vê o aviso e dá a baixa; o feirante volta a ficar em dia e o aviso some.
    const diretoria = await comoDiretoria(request);
    const lista = await request.get('/api/v1/admin/lancamentos?pagamentoInformado=true&page=0&size=50', { headers: diretoria });
    const ids = ((await lista.json()) as { content: { id: number }[] }).content.map((l) => l.id);
    expect(ids).toContain(lancamentoId);
    const baixa = await request.post(`/api/v1/admin/lancamentos/${lancamentoId}/baixa`, {
      headers: diretoria,
      data: { dataPagamento: dataIso(0), forma: 'PIX' },
    });
    expect(baixa.status()).toBe(200);
    await page.reload();
    await expect(item).toContainText('Pago');
    await expect(page.getByText(/Você tem mensalidade vencida/)).toHaveCount(0);
  });

  test('tolerância esgotada oculta a banca, a Diretoria vê, e a baixa devolve a banca à vitrine', async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'computador', 'mexe na ficha da Diretoria: computador');
    await configurarPagamento(request);
    const feirante = await criarFeiranteComBanca(request);
    // 60 dias de atraso: além da tolerância padrão.
    const lancamentoId = await lancarTaxaVencida(request, feirante.id, 60);
    expect(await naVitrine(request, feirante.banca)).toBe(false);

    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${feirante.id}`);
    await expect(page.getByText(/Inadimplente desde \d{2}\/\d{2}/)).toBeVisible();
    await expect(page.getByText('Banca na vitrine:')).toContainText('não');

    // O feirante vê que a banca está oculta.
    const outra = await page.context().newPage();
    await entrar(outra, feirante);
    await expect(outra.getByText('Sua banca está oculta e não recebe reservas até você regularizar.')).toBeVisible();
    await outra.close();

    const baixa = await request.post(`/api/v1/admin/lancamentos/${lancamentoId}/baixa`, {
      headers: await comoDiretoria(request),
      data: { dataPagamento: dataIso(0), forma: 'DINHEIRO' },
    });
    expect(baixa.status()).toBe(200);
    expect(await naVitrine(request, feirante.banca)).toBe(true);
    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${feirante.id}`);
    await expect(page.getByText('Banca na vitrine:')).toContainText('sim');
  });

  test('F2-S8: o feirante copia o Pix com o valor da taxa, e a cobrança continua em aberto', async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'jornada do feirante: celular');
    const feirante = await criarFeiranteComBanca(request);
    const lancamentoId = await lancarTaxaVencida(request, feirante.id, 5);
    await configurarPagamento(request);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await entrar(page, feirante);
    await page.goto('/mensalidades');
    const item = page.getByRole('listitem').filter({ hasText: 'Taxa E2E vencida' });
    await expect(item).toContainText('R$ 40,00');
    await item.getByRole('button', { name: 'Copiar Pix com valor' }).click();
    await expect(item.getByText('Pix com valor copiado. No app do banco, escolha Pix Copia e Cola e cole.')).toBeVisible();

    const codigo = await page.evaluate(() => navigator.clipboard.readText());
    const campos = camposDoPix(codigo);
    expect(campos.get('00')).toBe('01');
    expect(campos.get('26')).toContain('0014br.gov.bcb.pix');
    // A chave é a do teste, ou a do teste da Diretoria se ele gravou a configuração logo antes.
    expect(['pix-e2e-s7@associacao.test', 'pix-e2e@associacao.test'].some((c) => campos.get('26')!.includes(c))).toBe(true);
    expect(campos.get('53')).toBe('986');
    expect(campos.get('54')).toBe('40.00');
    expect(codigo).toContain('540540.00');
    expect(campos.get('58')).toBe('BR');
    expect(campos.get('59')).toBe('Associacao dos Feirantes');
    expect(campos.get('60')).toBe('Brasilia');
    expect(campos.get('62')).toBe(`05${String(`LANC${lancamentoId}`.length).padStart(2, '0')}LANC${lancamentoId}`);
    expect(codigo.slice(-8, -4)).toBe('6304');
    expect(codigo.slice(-4)).toBe(crc16(codigo.slice(0, -4)));

    // Copiar não informa pagamento nem dá baixa (pronto 3).
    await expect(item).not.toContainText('Pagamento informado');
    const minhas = await request.get('/api/v1/feirante/lancamentos', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const lancamento = ((await minhas.json()) as { id: number; estado: string; pagamentoInformadoEm?: string }[]).find(
      (l) => l.id === lancamentoId,
    );
    expect(lancamento?.estado).toBe('EM_ABERTO');
    expect(lancamento?.pagamentoInformadoEm).toBeUndefined();
  });

  test('o feirante só vê e informa as próprias cobranças', async ({ request }) => {
    await configurarPagamento(request);
    const dono = await criarFeiranteComBanca(request);
    const outro = await criarFeiranteComBanca(request);
    const lancamentoId = await lancarTaxaVencida(request, dono.id, 5);
    const comOutro = { Authorization: `Bearer ${outro.token}` };
    const r = await request.post(`/api/v1/feirante/lancamentos/${lancamentoId}/pagamento-informado`, { headers: comOutro });
    expect(r.status()).toBe(404);
    const proprio = await request.get('/api/v1/feirante/lancamentos', { headers: comOutro });
    expect(((await proprio.json()) as unknown[]).length).toBe(0);
    expect((await request.get('/api/v1/feirante/situacao')).status()).toBe(401);
    const r2 = await request.get('/api/v1/feirante/pagamento', { headers: comOutro });
    expect(r2.headers()['cache-control']).toContain('no-store');
  });
});
