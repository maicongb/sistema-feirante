import { Page, expect, test } from '@playwright/test';
import {
  AssociadoDeTeste,
  DIRETORIA,
  PIX_CIDADE,
  PIX_NOME_RECEBEDOR,
  criarAssociado,
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  semRolagemLateral,
  tokenDaDiretoria,
  vincularBox,
} from './ajudas';

/**
 * S6: cobrança da Diretoria. A configuração de cobrança é única da feira e a geração atinge todos os associados
 * ativos, então a jornada que grava roda só no projeto "computador", em série, e confere o que é do próprio
 * associado do teste (a mensalidade dele, o valor dele), nunca totais da feira.
 */

/**
 * Mês de dez meses atrás, "AAAA-MM": dentro da faixa permitida e longe do mês corrente (já nasce vencido).
 * `mesDoVencimento` é o mês seguinte ("MM/AAAA"): a mensalidade vence no mês seguinte ao do uso.
 */
function competenciaDistante(): { iso: string; rotulo: string; mesDoVencimento: string } {
  const hoje = new Date();
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 10, 1);
  const seguinte = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const mesSeguinte = String(seguinte.getMonth() + 1).padStart(2, '0');
  return {
    iso: `${d.getFullYear()}-${mes}`,
    rotulo: `${mes}/${d.getFullYear()}`,
    mesDoVencimento: `${mesSeguinte}/${seguinte.getFullYear()}`,
  };
}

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

async function abrirCobrancasDe(page: Page, associado: AssociadoDeTeste): Promise<void> {
  await page.goto(`/diretoria/cobranca?associadoId=${associado.id}`);
  await expect(page.getByRole('heading', { name: 'Cobranças', level: 1 })).toBeVisible();
}

async function gerarMes(page: Page, rotulo: string): Promise<string> {
  await page.getByRole('button', { name: 'Gerar mensalidades' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Gerar mensalidades' });
  await dialogo.getByLabel('Mês das mensalidades').selectOption({ label: rotulo });
  await expect(dialogo.getByRole('status').first()).toContainText(/ receber, num total/);
  const previa = (await dialogo.getByRole('status').first().textContent()) ?? '';
  await dialogo.getByRole('button', { name: 'Gerar mensalidades' }).click();
  await expect(dialogo).toBeHidden();
  return previa;
}

test.describe('Cobrança da Diretoria (US-11, US-13, US-14, US-15)', () => {
  test.describe.configure({ mode: 'serial' });

  test('telas de cobrança cabem na tela e entram pelo menu', async ({ page }) => {
    await entrarComoDiretoria(page);
    await page.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Cobrança' }).click();
    await expect(page).toHaveURL(/\/diretoria\/cobranca$/);
    await expect(page.getByRole('heading', { name: 'Cobranças', level: 1 })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Configuração de cobrança' }).click();
    await expect(page.getByRole('heading', { name: 'Configuração de cobrança', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Valor padrão por box (R$)')).toBeVisible();
    await semRolagemLateral(page);
  });

  test('configura, gera sem duplicar, dá baixa, estorna, cancela e lança taxa; o status acompanha o vencido (S7)', async ({
    page,
    request,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'computador', 'grava configuração e gera mensalidades da feira: só no computador');

    const associado = await criarAssociado(request);
    const setor = await criarSetor(request);
    const box = await criarBox(request, setor);
    await vincularBox(request, box, associado.id);
    const mes = competenciaDistante();

    await entrarComoDiretoria(page);

    // Configuração (T-A8): valor, dia e Pix; sem valor e dia a geração é bloqueada.
    await page.goto('/diretoria/cobranca/configuracao');
    await page.getByLabel('Valor padrão por box (R$)').fill('100,00');
    await page.getByLabel('Dia do vencimento, no mês seguinte (1 a 28)').fill('10');
    await page.getByLabel('Chave Pix da associação').fill('pix-e2e@associacao.test');
    // F2-S8: nome e cidade ligam o Pix com valor (os mesmos valores dos outros testes, que rodam em paralelo).
    await page.getByLabel('Nome do recebedor (como no banco)').fill(PIX_NOME_RECEBEDOR);
    await page.getByLabel('Cidade do recebedor').fill(PIX_CIDADE);
    // SEG-02: a senha só é pedida se o pagamento mudou (outro teste em paralelo pode já ter gravado estes valores).
    const senha = page.getByLabel('Sua senha, para confirmar');
    if ((await senha.count()) > 0) {
      await senha.fill(DIRETORIA.senha);
    }
    await page.getByRole('button', { name: 'Salvar configuração' }).click();
    await expect(page.getByText('Configuração salva.')).toBeVisible();
    await expect(page.getByText('Pix com valor: Ligado. A chave vai no código como e-mail: pix-e2e@associacao.test.')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Valor padrão por box (R$)')).toHaveValue('100,00');
    await expect(page.getByLabel('Dia do vencimento, no mês seguinte (1 a 28)')).toHaveValue('10');
    await expect(page.getByLabel('Chave Pix da associação')).toHaveValue('pix-e2e@associacao.test');
    await expect(page.getByLabel('Nome do recebedor (como no banco)')).toHaveValue(PIX_NOME_RECEBEDOR);
    await expect(page.getByLabel('Cidade do recebedor')).toHaveValue(PIX_CIDADE);

    // Valor individual do box (T-A5): este box paga R$ 150,00 em vez do padrão.
    await page.goto('/diretoria/setores');
    const itemDoBox = page.getByRole('listitem').filter({ hasText: `Box ${box.numero}` });
    await itemDoBox.getByRole('button', { name: 'Valor' }).click();
    await page.getByLabel('Valor deste box (R$)').fill('150,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar valor' }).click();
    await expect(page.getByText(`Valor do box ${box.numero} salvo.`)).toBeVisible();
    await expect(itemDoBox).toContainText('R$ 150,00');

    // Gera as mensalidades do mês distante (T-A9): a prévia vem antes e a do associado nasce vencida.
    await abrirCobrancasDe(page, associado);
    await expect(page.getByText('Nenhum lançamento neste filtro')).toBeVisible();
    const previa = await gerarMes(page, mes.rotulo);
    expect(previa).toMatch(/associados? v(ão|ai) receber/);
    // Usa primeiro, paga depois: a prévia diz o mês e o vencimento, que cai no mês seguinte.
    expect(previa).toContain(`Mensalidade ${mes.rotulo}, vence em `);
    expect(previa).toMatch(new RegExp(`vence em \\d{2}/${mes.mesDoVencimento.replace('/', '\\/')}\\.`));
    const mensalidade = page.getByRole('listitem').filter({ hasText: `Mensalidade ${mes.rotulo}` });
    await expect(mensalidade).toHaveCount(1);
    await expect(mensalidade).toContainText('R$ 150,00');
    await expect(mensalidade).toContainText('Vencido');

    // Repetir a geração não duplica a mensalidade deste associado.
    await gerarMes(page, mes.rotulo);
    await expect(page.getByRole('status').filter({ hasText: /mensalidade/ }).first()).toBeVisible();
    await abrirCobrancasDe(page, associado);
    await expect(page.getByRole('listitem').filter({ hasText: `Mensalidade ${mes.rotulo}` })).toHaveCount(1);

    // Ficha: valor em aberto e em atraso. Desde a S7 o vencido em aberto torna o associado INADIMPLENTE na hora.
    await page.goto(`/diretoria/associados/${associado.id}`);
    const cobranca = page.getByRole('region', { name: 'Cobrança', exact: true });
    await expect(cobranca).toContainText('Em aberto: R$ 150,00');
    await expect(cobranca).toContainText('Vencido: R$ 150,00');
    await expect(cobranca).toContainText('em atraso');
    await expect(cobranca).toContainText('Inadimplente desde');
    await expect(page.getByRole('region', { name: 'Status', exact: true })).toContainText('Suspender associado');

    // Baixa (US-14): data e forma de pagamento.
    await abrirCobrancasDe(page, associado);
    await mensalidade.getByRole('button', { name: /^Dar baixa/ }).click();
    let dialogo = page.getByRole('dialog', { name: 'Dar baixa' });
    await expect(dialogo).toContainText(associado.nome);
    await expect(dialogo).toContainText('R$ 150,00');
    await dialogo.getByLabel('Forma de pagamento').selectOption('DINHEIRO');
    await dialogo.getByRole('button', { name: 'Confirmar baixa' }).click();
    await expect(page.getByText('Baixa registrada.')).toBeVisible();
    await expect(mensalidade).toContainText('Pago');
    await expect(mensalidade).not.toContainText('Vencido');

    await page.goto(`/diretoria/associados/${associado.id}`);
    await expect(page.getByRole('region', { name: 'Cobrança', exact: true })).toContainText('Em aberto: R$ 0,00');

    // Estorno: confirmação que repete associado e valor; o lançamento volta a vencido.
    await abrirCobrancasDe(page, associado);
    await mensalidade.getByRole('button', { name: /^Estornar/ }).click();
    dialogo = page.getByRole('dialog', { name: 'Estornar a baixa?' });
    await expect(dialogo).toContainText(associado.nome);
    await expect(dialogo).toContainText('R$ 150,00');
    await dialogo.getByRole('button', { name: 'Estornar baixa' }).click();
    await expect(page.getByText('Baixa estornada.')).toBeVisible();
    await expect(mensalidade).toContainText('Vencido');

    // Cancelamento: sai da soma e não pode ser reaberto (sem botões).
    await mensalidade.getByRole('button', { name: /^Cancelar/ }).click();
    dialogo = page.getByRole('dialog', { name: 'Cancelar o lançamento?' });
    await expect(dialogo).toContainText('não pode ser reaberto');
    await dialogo.getByRole('button', { name: 'Cancelar lançamento' }).click();
    await expect(page.getByText('Lançamento cancelado.')).toBeVisible();
    await expect(mensalidade).toContainText('Cancelado');
    await expect(mensalidade.getByRole('button')).toHaveCount(0);

    // Taxa avulsa (US-13): vencimento no futuro fica em aberto e não vencida.
    await page.getByRole('button', { name: 'Nova taxa' }).click();
    dialogo = page.getByRole('dialog', { name: 'Nova taxa' });
    await dialogo.getByLabel('Associado').selectOption({ label: associado.nome });
    await dialogo.getByLabel('Descrição').fill('Taxa de limpeza');
    await dialogo.getByLabel('Valor (R$)').fill('35,50');
    await dialogo.getByLabel('Vencimento').fill(dataIso(10));
    await dialogo.getByRole('button', { name: 'Lançar taxa' }).click();
    await expect(page.getByText('Taxa lançada.')).toBeVisible();
    const taxa = page.getByRole('listitem').filter({ hasText: 'Taxa de limpeza' });
    await expect(taxa).toContainText('R$ 35,50');
    await expect(taxa).toContainText('Em aberto');

    await page.goto(`/diretoria/associados/${associado.id}`);
    const resumo = page.getByRole('region', { name: 'Cobrança', exact: true });
    await expect(resumo).toContainText('Em aberto: R$ 35,50');
    await expect(resumo).toContainText('Vencido: R$ 0,00');
    await expect(resumo).not.toContainText('em atraso');
    await expect(page.getByRole('region', { name: 'Status', exact: true })).toContainText('Suspender associado');
  });

  test('o feirante não alcança as rotas de cobrança da Diretoria', async ({ request }) => {
    const associado = await criarAssociado(request);
    const login = await request.post('/api/v1/auth/feirante/login', {
      data: { telefone: associado.telefone.e164, pin: associado.pin },
    });
    const { accessToken } = (await login.json()) as { accessToken: string };
    const comoFeirante = { Authorization: `Bearer ${accessToken}` };
    expect((await request.get('/api/v1/admin/lancamentos', { headers: comoFeirante })).status()).toBe(403);
    expect((await request.get('/api/v1/admin/configuracao', { headers: comoFeirante })).status()).toBe(403);
    expect((await request.post('/api/v1/admin/mensalidades/geracao', { headers: comoFeirante, data: { competencia: '2026-01' } })).status()).toBe(403);
    expect((await request.get('/api/v1/admin/lancamentos')).status()).toBe(401);
    // A Diretoria alcança.
    const token = await tokenDaDiretoria(request);
    expect((await request.get('/api/v1/admin/lancamentos', { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(200);
  });
});
