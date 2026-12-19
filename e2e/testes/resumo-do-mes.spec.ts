import { Download, Page, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { criarAssociado, entrarComoDiretoria, semRolagemLateral, tokenDaDiretoria } from './ajudas';

/**
 * F2-S7: resumo do mês e planilha (US-50, US-51). O teste que grava usa um mês só dele (onze meses atrás: a cobrança
 * da S6 usa dez) e compara a tela com a planilha baixada no mesmo instante, nunca com totais fixos da feira. O pago
 * conta no mês da data do pagamento; o em aberto, no mês do vencimento (plano da cobrança pós-paga, seção 11).
 */

/** Mês de onze meses atrás no fuso da feira: "AAAA-MM" e "MM/AAAA". */
function mesDoTeste(): { iso: string; rotulo: string } {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' })
    .format(new Date())
    .slice(0, 7);
  const [ano, mes] = hoje.split('-').map(Number);
  const indice = ano * 12 + (mes - 1) - 11;
  const m = String((indice % 12) + 1).padStart(2, '0');
  const a = Math.floor(indice / 12);
  return { iso: `${a}-${m}`, rotulo: `${m}/${a}` };
}

/** "R$ 1.234,50 (3 lançamentos)" → 1234.5. */
function reais(texto: string): number {
  const m = /R\$\s*([\d.]+,\d{2})/.exec(texto);
  expect(m, `valor em reais em "${texto}"`).not.toBeNull();
  return Number(m![1].replace(/\./g, '').replace(',', '.'));
}

async function total(page: Page, rotulo: string): Promise<number> {
  const linha = page.locator('dl > div').filter({ has: page.getByText(rotulo, { exact: true }) }).first();
  return reais((await linha.locator('dd').textContent()) ?? '');
}

async function bytesDe(download: Download): Promise<Buffer> {
  return readFile((await download.path())!);
}

/** Lê o CSV da planilha: campos entre aspas, separados por ";", linhas com CRLF. */
function linhasDoCsv(texto: string): string[][] {
  return texto
    .split('\r\n')
    .filter((l) => l.length > 0)
    .map((l) => l.slice(1, -1).split('";"').map((c) => c.replace(/""/g, '"')));
}

const centavos = (v: number) => Math.round(v * 100);

test.describe('Resumo do mês e planilha (US-50, US-51)', () => {
  test('a tela do resumo entra por Cobranças e cabe na tela', async ({ page }) => {
    await entrarComoDiretoria(page);
    await page.goto('/diretoria/cobranca');
    await page.getByRole('link', { name: 'Resumo do mês' }).click();
    await expect(page).toHaveURL(/\/diretoria\/cobranca\/resumo$/);
    await expect(page.getByRole('heading', { name: 'Resumo do mês', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Inadimplentes e suspensos (hoje)' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Baixar planilha/ })).toBeVisible();
    await semRolagemLateral(page);
  });

  test('os totais da tela batem com a planilha, que abre no Excel e não leva telefone', async ({
    page,
    request,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'computador', 'grava lançamentos num mês da feira inteira: só no computador');

    const mes = mesDoTeste();
    const associado = await criarAssociado(request);
    const token = await tokenDaDiretoria(request);
    const comoDiretoria = { Authorization: `Bearer ${token}` };
    const taxa = async (valor: number, dia: number): Promise<number> => {
      const r = await request.post('/api/v1/admin/lancamentos', {
        headers: comoDiretoria,
        data: { associadoId: associado.id, descricao: 'Taxa de limpeza', valor, vencimento: `${mes.iso}-${dia}` },
      });
      expect(r.status(), 'taxa avulsa pela API').toBe(201);
      return ((await r.json()) as { id: number }).id;
    };
    await taxa(37.1, 15);
    const paga = await taxa(12.4, 20);
    const baixa = await request.post(`/api/v1/admin/lancamentos/${paga}/baixa`, {
      headers: comoDiretoria,
      data: { dataPagamento: `${mes.iso}-21`, forma: 'PIX' },
    });
    expect(baixa.status(), 'baixa pela API').toBe(200);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/cobranca/resumo');
    await page.getByLabel('Mês', { exact: true }).selectOption({ label: mes.rotulo });
    await expect(page.getByText(`o dinheiro que entrou em ${mes.rotulo}, pela data do pagamento`)).toBeVisible();
    await expect(page.getByRole('heading', { name: `Totais de ${mes.rotulo}` })).toBeVisible();

    const previsto = await total(page, 'Previsto');
    const recebido = await total(page, 'Recebido');
    const emAberto = await total(page, 'Em aberto');
    const pix = await total(page, 'Pix');
    expect(centavos(previsto)).toBe(centavos(recebido) + centavos(emAberto));
    expect(recebido).toBeGreaterThanOrEqual(12.4);
    expect(emAberto).toBeGreaterThanOrEqual(37.1);
    const referencia = page.getByRole('region', { name: 'Recebido por mês de referência' });
    const taxas = referencia.locator('dl > div').filter({ has: page.getByText('Taxas', { exact: true }) });
    expect(reais((await taxas.locator('dd').textContent()) ?? '')).toBeGreaterThanOrEqual(12.4);

    // O associado com taxa vencida aparece em atenção, com link para a ficha.
    const atencao = page.getByRole('region', { name: 'Inadimplentes e suspensos (hoje)' });
    await expect(atencao.getByRole('link', { name: associado.nome })).toHaveAttribute(
      'href',
      `/diretoria/associados/${associado.id}`,
    );

    const esperado = page.waitForEvent('download');
    await page.getByRole('button', { name: `Baixar planilha de ${mes.rotulo}` }).click();
    const download = await esperado;
    expect(download.suggestedFilename()).toBe(`cobranca-${mes.iso}.csv`);
    const bytes = await bytesDe(download);
    expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const texto = bytes.subarray(3).toString('utf8');
    const [cabecalho, ...linhas] = linhasDoCsv(texto);
    expect(cabecalho).toEqual([
      'Nome',
      'Box',
      'Tipo',
      'Descrição',
      'Referente a',
      'Vencimento',
      'Valor',
      'Situação',
      'Data da baixa',
      'Forma da baixa',
    ]);

    // As linhas do associado do teste, na ordem do vencimento.
    const doAssociado = linhas.filter((l) => l[0] === associado.nome);
    expect(doAssociado).toHaveLength(2);
    const [dia15, dia20] = doAssociado;
    expect(dia15.slice(2)).toEqual(['Taxa', 'Taxa de limpeza', '', `15/${mes.rotulo}`, '37,10', 'Vencido', '', '']);
    expect(dia20.slice(2)).toEqual([
      'Taxa',
      'Taxa de limpeza',
      '',
      `20/${mes.rotulo}`,
      '12,40',
      'Pago',
      `21/${mes.rotulo}`,
      'Pix',
    ]);

    // A soma das linhas bate com a tela.
    const soma = (situacoes: string[], forma?: string) =>
      linhas
        .filter((l) => situacoes.includes(l[7]) && (forma === undefined || l[9] === forma))
        .reduce((acc, l) => acc + centavos(Number(l[6].replace(',', '.'))), 0);
    expect(soma(['Pago'])).toBe(centavos(recebido));
    expect(soma(['Pago'], 'Pix')).toBe(centavos(pix));
    expect(soma(['Em aberto', 'Vencido'])).toBe(centavos(emAberto));

    // Privacidade: nenhum telefone na planilha.
    expect(texto).not.toContain(associado.telefone.digitos);
    expect(texto).not.toContain(associado.telefone.e164);
  });
});
