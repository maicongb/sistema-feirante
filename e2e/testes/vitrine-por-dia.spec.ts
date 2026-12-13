import { expect, test } from '@playwright/test';
import { abrirFeiraTodoDia, criarFeiranteComBanca, novoTelefone, semRolagemLateral, tokenDaDiretoria } from './ajudas';

// FI-S4 (feira itinerante): a vitrine filtra por data, a página da banca diz onde encontrar e a reserva vai para a
// próxima data da banca, com o lugar. Os dias de feira são globais e o sábado fica sempre ativo, então este teste
// usa o sábado. As datas canceladas de outros testes ficam a 5 ou 6 semanas; aqui só se usam as 2 próximas.

const SABADO = 6;

/** O sábado de hoje (ou o próximo) mais `semanas`, no fuso da feira, como "2027-01-23". */
function sabado(semanas: number): string {
  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const d = new Date(`${hoje}T12:00:00Z`);
  while (d.getUTCDay() !== 6) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  d.setUTCDate(d.getUTCDate() + 7 * semanas);
  return d.toISOString().slice(0, 10);
}

function brasileira(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

test.describe('Vitrine e reserva por dia com o lugar (FI-S4)', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('banca só de sábado some na data em que não vai; a reserva vai para o sábado seguinte e diz o lugar', async ({
    page,
    request,
  }) => {
    const proximo = sabado(0);
    const seguinte = sabado(1);
    const feirante = await criarFeiranteComBanca(request);
    const semDias = await criarFeiranteComBanca(request);
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const dia = await request.post(`/api/v1/admin/associados/${feirante.id}/participacoes`, {
      headers,
      data: { diaSemana: SABADO },
    });
    expect(dia.status(), 'sábado marcado pela API').toBe(201);
    const ausencia = await request.post(`/api/v1/admin/associados/${feirante.id}/ausencias`, {
      headers,
      data: { data: proximo },
    });
    expect(ausencia.status(), 'não vai no próximo sábado').toBe(201);

    // Na data em que não vai, a banca some; a banca sem dias marcados aparece em toda data.
    await page.goto(`/?q=${encodeURIComponent(feirante.banca)}&data=${proximo}`);
    await expect(page.getByRole('button', { name: 'Todas as bancas' })).toBeVisible();
    await expect(page.getByRole('link', { name: feirante.banca })).toHaveCount(0);
    await page.goto(`/?q=${encodeURIComponent(semDias.banca)}&data=${proximo}`);
    await expect(page.getByRole('region', { name: 'Bancas' }).getByRole('link', { name: semDias.banca })).toBeVisible();
    await page.goto(`/?q=${encodeURIComponent(feirante.banca)}&data=${seguinte}`);
    await expect(page.getByRole('region', { name: 'Bancas' }).getByRole('link', { name: feirante.banca })).toBeVisible();
    await semRolagemLateral(page);

    // A página da banca diz onde encontrar e a próxima data dela.
    await page.goto(`/bancas/${feirante.bancaId}`);
    await expect(page.getByRole('heading', { name: 'Onde encontrar' })).toBeVisible();
    await expect(page.getByText(`Próxima feira da banca: Sábado, ${brasileira(seguinte)}`)).toBeVisible();
    await semRolagemLateral(page);

    // A reserva vai para o sábado seguinte e o resultado e o acompanhamento dizem o lugar.
    await page.getByRole('link', { name: 'Reservar produtos' }).click();
    await expect(page.getByText(`Sábado, ${brasileira(seguinte)}`)).toBeVisible();
    await page.getByLabel(`Quantidade de ${feirante.produtos[0].nome}`).fill('2 kg');
    await page.getByLabel('Seu nome').fill('Joana Cliente');
    await page.getByLabel('Seu WhatsApp').fill(novoTelefone().mascarado);
    await page.getByLabel('Horário de retirada').fill('12:00');
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible();
    await expect(page.getByText(`${brasileira(seguinte)} às 12:00`)).toBeVisible();
    await expect(page.getByText('Onde', { exact: true })).toBeVisible();
    await semRolagemLateral(page);
    const codigo = ((await page.getByLabel('Código da reserva').textContent()) ?? '').trim();

    const acompanhamento = (await (await request.get(`/api/v1/public/reservas/${codigo}`)).json()) as {
      diaFeira: string;
      local?: { nome: string };
    };
    expect(acompanhamento.diaFeira).toBe(seguinte);
    expect(acompanhamento.local?.nome).toBeTruthy();
    await page.getByRole('link', { name: 'Acompanhar a reserva' }).click();
    await expect(page.getByText(acompanhamento.local!.nome, { exact: false }).first()).toBeVisible();
    await expect(page.getByText('A feira deste dia foi cancelada')).toHaveCount(0);
  });
});
