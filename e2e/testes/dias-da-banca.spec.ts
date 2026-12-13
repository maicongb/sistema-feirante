import { APIRequestContext, expect, test } from '@playwright/test';
import {
  abrirFeiraTodoDia,
  criarAssociadoComPinTrocado,
  entrarComoDiretoria,
  entrarComoFeirante,
  semRolagemLateral,
  tokenDaDiretoria,
  tokenDoFeirante,
} from './ajudas';

// FI-S3 (feira itinerante): a Diretoria marca em quais dias a banca vai e as datas em que ela não vai; o feirante
// vê na carteirinha. Os dias de feira são globais e outros testes mexem neles; o sábado fica sempre ativo, então
// este teste usa o sábado.

const SABADO = 6;

async function garantirSabado(api: APIRequestContext): Promise<void> {
  const headers = { Authorization: `Bearer ${await tokenDaDiretoria(api)}` };
  const dias = (await (await api.get('/api/v1/admin/feira/dias', { headers })).json()) as { diaSemana: number; ativo: boolean }[];
  if (!dias.some((d) => d.diaSemana === SABADO && d.ativo)) {
    await abrirFeiraTodoDia(api);
  }
}

/** Um sábado a mais de 30 dias, no fuso da feira, como "2027-01-23". Longe, para não mexer na próxima feira. */
function sabadoDistante(): string {
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 35);
  while (d.getUTCDay() !== 6) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

function brasileira(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

test.describe('Dias da banca e "não vai nesta data" (FI-S3)', () => {
  test('a Diretoria marca o sábado e uma data sem ir; o feirante vê na carteirinha e não marca nada', async ({
    page,
    request,
  }) => {
    await garantirSabado(request);
    const associado = await criarAssociadoComPinTrocado(request);
    const data = sabadoDistante();

    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${associado.id}`);
    const dias = page.getByRole('region', { name: 'Dias na feira' });
    await expect(dias.getByText('Sem dias marcados.')).toBeVisible();
    await dias.getByLabel('Dia da semana').selectOption(String(SABADO));
    await dias.getByRole('button', { name: 'Marcar dia' }).click();
    await expect(dias.getByText('Dia marcado: Sábado')).toBeVisible();
    await expect(dias.getByText('Sem dias marcados.')).toHaveCount(0);

    await dias.getByLabel('Data em que não vai').fill(data);
    await dias.getByRole('button', { name: 'Adicionar data' }).click();
    await expect(dias.getByText(`Marcado: não vai em ${brasileira(data)}.`)).toBeVisible();
    await expect(dias.getByText(`Sábado, ${brasileira(data)}`)).toBeVisible();
    // A mesma data de novo é recusada pelo servidor.
    await dias.getByLabel('Data em que não vai').fill(data);
    await dias.getByRole('button', { name: 'Adicionar data' }).click();
    await expect(dias.getByText('Esta data já está marcada como "não vai".')).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Sair' }).click();

    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    const seusDias = page.getByRole('list', { name: 'Seus dias na feira' }).getByRole('listitem');
    await expect(seusDias).toHaveCount(1);
    await expect(seusDias.first()).toContainText(/^Sábado · /);
    await expect(page.getByText(`Não vai em: ${brasileira(data)}`)).toBeVisible();
    await semRolagemLateral(page);

    // O feirante não marca nem desmarca nada (DD-3, DI-1).
    const token = await tokenDoFeirante(request, associado.telefone, associado.pin);
    const r = await request.post(`/api/v1/admin/associados/${associado.id}/participacoes`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { diaSemana: SABADO },
    });
    expect(r.status()).toBe(403);
  });

  test('encerrar o dia guarda até quando ele foi e deixa o dia livre para marcar de novo', async ({ page, request }) => {
    await garantirSabado(request);
    const associado = await criarAssociadoComPinTrocado(request);
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const marcado = await request.post(`/api/v1/admin/associados/${associado.id}/participacoes`, {
      headers,
      data: { diaSemana: SABADO },
    });
    expect(marcado.status(), 'sábado marcado pela API').toBe(201);

    await entrarComoDiretoria(page);
    await page.goto(`/diretoria/associados/${associado.id}`);
    const dias = page.getByRole('region', { name: 'Dias na feira' });
    await dias.getByRole('button', { name: 'Encerrar Sábado' }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo.getByText('Encerrar Sábado?')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Encerrar', exact: true }).click();
    await expect(dias.getByText(/^Dia encerrado: Sábado\. O último dia é \d{2}\/\d{2}\/\d{4}\.$/)).toBeVisible();
    await expect(dias.getByRole('button', { name: 'Encerrar Sábado' })).toHaveCount(0);
    // Sem dia aberto, o sábado volta a aparecer para marcar de novo.
    await expect(dias.getByLabel('Dia da semana').locator('option', { hasText: 'Sábado' })).toHaveCount(1);

    const lista = await request.get(`/api/v1/admin/associados/${associado.id}/participacoes`, { headers });
    const periodos = (await lista.json()) as { fim?: string }[];
    expect(periodos).toHaveLength(1);
    expect(periodos[0].fim).toBeTruthy();
  });
});
