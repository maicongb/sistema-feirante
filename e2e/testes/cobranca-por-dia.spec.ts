import { APIRequestContext, expect, test } from '@playwright/test';
import {
  DIRETORIA,
  abrirFeiraTodoDia,
  criarAssociadoComPinTrocado,
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  semRolagemLateral,
  tokenDaDiretoria,
  vincularBox,
} from './ajudas';

/**
 * FI-S5 (feira itinerante): cobrança por dia de feira. A regra de cobrança é única da feira e mudaria o valor das
 * mensalidades geradas pelos outros testes, então este arquivo roda no projeto "cobranca-por-dia", depois dos
 * outros, e devolve a regra mensal por box no fim. O associado vai só aos sábados, desde o dia 1 de um mês de
 * onze meses atrás (longe dos meses que os outros testes geram); a conta é sábados do mês × R$ 32,50, no valor
 * exato (sem arredondar desde 13/12/2026: R$ 162,50 em mês de 5 sábados).
 */

const SABADO = 6;
const VALOR_POR_FEIRA = 32.5;

interface Configuracao {
  valorPadraoBox?: number | null;
  diaVencimento?: number | null;
  toleranciaDias: number;
  chavePix?: string | null;
  whatsappAssociacao?: string | null;
  limiteReservasPendentes: number;
  pixNomeRecebedor?: string | null;
  pixCidade?: string | null;
  regraCobranca?: string;
  valorPorFeira?: number | null;
}

function mesDistante(): { iso: string; rotulo: string; ano: number; mes: number } {
  const hoje = new Date();
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1);
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  return { iso: `${d.getFullYear()}-${mes}`, rotulo: `${mes}/${d.getFullYear()}`, ano: d.getFullYear(), mes: d.getMonth() + 1 };
}

function sabadosDoMes(ano: number, mes: number): number {
  let total = 0;
  const d = new Date(Date.UTC(ano, mes - 1, 1));
  while (d.getUTCMonth() === mes - 1) {
    if (d.getUTCDay() === 6) {
      total++;
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return total;
}

function reais(valor: number): string {
  return `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function cabecalho(api: APIRequestContext): Promise<{ Authorization: string }> {
  return { Authorization: `Bearer ${await tokenDaDiretoria(api)}` };
}

async function lerConfiguracao(api: APIRequestContext): Promise<Configuracao> {
  const r = await api.get('/api/v1/admin/configuracao', { headers: await cabecalho(api) });
  expect(r.status(), 'configuração pela API').toBe(200);
  return (await r.json()) as Configuracao;
}

async function gravarConfiguracao(api: APIRequestContext, c: Configuracao): Promise<void> {
  const corpo = {
    valorPadraoBox: c.valorPadraoBox ?? null,
    diaVencimento: c.diaVencimento ?? null,
    toleranciaDias: c.toleranciaDias,
    chavePix: c.chavePix ?? null,
    whatsappAssociacao: c.whatsappAssociacao ?? null,
    limiteReservasPendentes: c.limiteReservasPendentes,
    pixNomeRecebedor: c.pixNomeRecebedor ?? null,
    pixCidade: c.pixCidade ?? null,
    regraCobranca: c.regraCobranca ?? 'MENSAL_POR_BOX',
    valorPorFeira: c.valorPorFeira ?? null,
    // SEG-02: só é exigida se a chave Pix, o recebedor, a cidade ou o WhatsApp mudarem.
    senhaAtual: DIRETORIA.senha,
  };
  const r = await api.put('/api/v1/admin/configuracao', { headers: await cabecalho(api), data: corpo });
  expect(r.status(), 'configuração gravada pela API').toBe(200);
}

test.describe('Cobrança por dia de feira (FI-S5)', () => {
  test('a Diretoria cobra por dia; a mensalidade conta os sábados do mês e o feirante vê como a conta foi feita', async ({
    page,
    request,
  }) => {
    const original = await lerConfiguracao(request);
    try {
      // A geração precisa do dia do vencimento; o valor por box fica como estava.
      await gravarConfiguracao(request, {
        ...original,
        diaVencimento: original.diaVencimento ?? 10,
        regraCobranca: 'MENSAL_POR_BOX',
      });
      const dias = (await (await request.get('/api/v1/admin/feira/dias', { headers: await cabecalho(request) })).json()) as {
        diaSemana: number;
        ativo: boolean;
      }[];
      if (!dias.some((d) => d.diaSemana === SABADO && d.ativo)) {
        await abrirFeiraTodoDia(request);
      }

      const mes = mesDistante();
      const sabados = sabadosDoMes(mes.ano, mes.mes);
      const esperado = sabados * VALOR_POR_FEIRA;

      const associado = await criarAssociadoComPinTrocado(request);
      const setor = await criarSetor(request);
      const box = await criarBox(request, setor);
      await vincularBox(request, box, associado.id);
      const marcar = await request.post(`/api/v1/admin/associados/${associado.id}/participacoes`, {
        headers: await cabecalho(request),
        data: { diaSemana: SABADO, inicio: `${mes.iso}-01` },
      });
      expect(marcar.status(), 'sábado marcado desde o dia 1 do mês').toBe(201);

      // Configuração: a Diretoria escolhe "Por dia de feira" e o valor por feira.
      await entrarComoDiretoria(page);
      await page.goto('/diretoria/cobranca/configuracao');
      await page.getByRole('radio', { name: /^Por dia de feira/ }).check();
      await expect(page.getByLabel('Valor padrão por box (R$)')).toHaveCount(0);
      await page.getByLabel('Valor por feira (R$)').fill('32,50');
      await expect(page.getByText('Arredondar')).toHaveCount(0);
      await page.getByRole('button', { name: 'Salvar configuração' }).click();
      await expect(page.getByText('Configuração salva.')).toBeVisible();
      await page.reload();
      await expect(page.getByRole('radio', { name: /^Por dia de feira/ })).toBeChecked();
      await expect(page.getByLabel('Valor por feira (R$)')).toHaveValue('32,50');
      await semRolagemLateral(page);

      // Geração: a prévia diz a regra; a mensalidade do associado é a conta dos sábados.
      await page.goto(`/diretoria/cobranca?associadoId=${associado.id}`);
      await expect(page.getByRole('heading', { name: 'Cobranças', level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Gerar mensalidades' }).click();
      const dialogo = page.getByRole('dialog', { name: 'Gerar mensalidades' });
      await dialogo.getByLabel('Mês das mensalidades').selectOption({ label: mes.rotulo });
      await expect(dialogo.getByRole('status').first()).toContainText(/ receber, num total/);
      await expect(dialogo).toContainText('Regra: por dia de feira.');
      await dialogo.getByRole('button', { name: 'Gerar mensalidades' }).click();
      await expect(dialogo).toBeHidden();

      const mensalidade = page.getByRole('listitem').filter({ hasText: `Mensalidade ${mes.rotulo}` });
      await expect(mensalidade).toHaveCount(1);
      await expect(mensalidade).toContainText(reais(esperado));
      await mensalidade.getByText('Como a conta foi feita').click();
      await expect(mensalidade).toContainText(`${sabados} × R$ 32,50 = ${reais(sabados * VALOR_POR_FEIRA)}`);
      await expect(mensalidade).not.toContainText('Arredondamento');
      await page.getByRole('button', { name: 'Sair' }).click();

      // O feirante vê o mesmo detalhe na tela de mensalidades.
      await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
      // Espera o login terminar antes de trocar de tela.
      await expect(page).toHaveURL(/\/carteirinha$/);
      await page.goto('/mensalidades');
      await expect(page.getByRole('heading', { name: 'Mensalidades', level: 1 })).toBeVisible();
      const minha = page.getByRole('listitem').filter({ hasText: `Mensalidade ${mes.rotulo}` });
      await expect(minha).toContainText(reais(esperado));
      await minha.getByText('Como a conta foi feita').click();
      await expect(minha).toContainText(`${sabados} × R$ 32,50`);
      await semRolagemLateral(page);
    } finally {
      await gravarConfiguracao(request, { ...original, regraCobranca: 'MENSAL_POR_BOX' });
    }
  });
});
