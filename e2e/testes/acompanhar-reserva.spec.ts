import { expect, test } from '@playwright/test';
import { abrirFeiraTodoDia, criarFeiranteComBanca, novoTelefone, reservarPelaApi, semRolagemLateral } from './ajudas';

/** F2-S9 (US-49): o cliente acompanha a reserva pelo link com o código, sem login e sem dados pessoais na tela. */
test.describe('Acompanhamento da reserva pelo cliente (F2-S9)', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('da confirmação ao link: vê "Aguardando resposta", o feirante confirma, Atualizar mostra "Confirmada"; sem rede, mostra a última leitura', async ({
    page,
    context,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    const produto = feirante.produtos[0].nome;
    const telefone = novoTelefone();
    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await page.getByLabel(`Quantidade de ${produto}`).fill('2 kg');
    await page.getByLabel('Seu nome').fill('Joana Cliente');
    await page.getByLabel('Seu WhatsApp').fill(telefone.mascarado);
    await page.getByLabel('Horário de retirada').fill('12:00');
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible();
    const codigo = ((await page.getByLabel('Código da reserva').textContent()) ?? '').trim();
    expect(codigo).toMatch(/^[A-Z0-9]{8}$/);
    await expect(page.getByText('Guarde este link para ver se o feirante confirmou:')).toBeVisible();
    await expect(page.getByLabel('Link da reserva')).toHaveText(new RegExp(`/reserva/${codigo}$`));
    await semRolagemLateral(page);

    await page.getByRole('link', { name: 'Acompanhar a reserva' }).click();
    await expect(page).toHaveURL(new RegExp(`/reserva/${codigo}$`));
    await expect(page.getByRole('heading', { name: 'Sua reserva' })).toBeVisible();
    await expect(page.getByText('Aguardando resposta')).toBeVisible();
    await expect(page.getByText(feirante.banca)).toBeVisible();
    await expect(page.getByText(`2 kg de ${produto}`)).toBeVisible();
    await expect(page.getByText(/Este link funciona até \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\./)).toBeVisible();
    const pagina = (await page.locator('main').textContent()) ?? '';
    expect(pagina).not.toContain('Joana Cliente');
    expect(pagina).not.toContain(telefone.digitos.slice(-8));
    expect(pagina).not.toContain(telefone.mascarado);
    await semRolagemLateral(page);

    // O feirante confirma pela API; a página só muda quando o cliente pede (C-12).
    const lista = await request.get('/api/v1/feirante/reservas', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const reserva = ((await lista.json()) as { id: number; codigo: string }[]).find((r) => r.codigo === codigo)!;
    const confirmacao = await request.post(`/api/v1/feirante/reservas/${reserva.id}/confirmacao`, {
      headers: { Authorization: `Bearer ${feirante.token}` },
    });
    expect(confirmacao.status()).toBe(200);
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
    await expect(page.getByText('O feirante confirmou. Mostre o código na banca na hora de retirar.')).toBeVisible();

    // Sem rede: a tela continua com a última leitura, diz de quando é e deixa tentar de novo.
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(page.getByText('Sem conexão. Tente novamente.')).toBeVisible();
    await expect(page.getByText('Confirmada', { exact: true })).toBeVisible();
    await expect(page.getByText(/Atualizado em \d{2}\/\d{2} \d{2}:\d{2}/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText(/Atualizado em/)).toHaveCount(0);
  });

  test('código errado ou inexistente: "Reserva não encontrada", sem erro técnico', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    await reservarPelaApi(request, feirante);
    for (const codigo of ['ZZZZZZZZ', 'abc']) {
      await page.goto(`/reserva/${codigo}`);
      await expect(page.getByText('Reserva não encontrada')).toBeVisible();
      await expect(page.getByText('O link pode estar errado, ou a reserva tem mais de 30 dias.')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver a vitrine' })).toBeVisible();
      await semRolagemLateral(page);
    }
  });

  test('a API do acompanhamento não traz dados pessoais e não fica em cache', async ({ request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    const r = await request.get(`/api/v1/public/reservas/${reserva.codigo.toLowerCase()}`);
    expect(r.status()).toBe(200);
    expect(r.headers()['cache-control']).toContain('no-store');
    const corpo = (await r.json()) as Record<string, unknown>;
    expect(Object.keys(corpo).sort()).toEqual(
      [
        'banca',
        'boxes',
        'codigo',
        'diaFeira',
        'disponivelAte',
        'estado',
        'feiraCancelada',
        'itens',
        'local',
        'itensSemPreco',
        'pagamentoRecebido',
        'retiradaHorario',
      ].sort(),
    );
    expect(JSON.stringify(corpo)).not.toContain('Joana');
    expect(JSON.stringify(corpo)).not.toContain(reserva.telefone.digitos.slice(-8));
  });
});
