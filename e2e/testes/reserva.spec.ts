import { expect, test } from '@playwright/test';
import {
  abrirFeiraTodoDia,
  criarFeiranteComBanca,
  entrarComoFeirante,
  mudarStatus,
  novoNome,
  novoTelefone,
  reservarPelaApi,
  semRolagemLateral,
} from './ajudas';

async function preencherReserva(page: import('@playwright/test').Page, produto: string, telefone = novoTelefone().mascarado) {
  await page.getByLabel(`Quantidade de ${produto}`).fill('2 kg');
  await page.getByLabel('Seu nome').fill('Joana Cliente');
  await page.getByLabel('Seu WhatsApp').fill(telefone);
  await page.getByLabel('Horário de retirada').fill('12:00');
}

test.describe('Reserva do cliente (US-30, US-31, critérios 1, 2, 3, 6 e 7 da S4)', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('cliente reserva sem cadastro, vê o código e o aviso de privacidade; sem rolagem em 360 px', async ({ page, request }) => {
    const produto = novoNome('Tomate');
    const feirante = await criarFeiranteComBanca(request, [produto]);
    await page.goto(`/bancas/${feirante.bancaId}`);
    await page.getByRole('link', { name: 'Reservar produtos' }).click();
    await expect(page.getByRole('heading', { name: `Reservar em ${feirante.banca}` })).toBeVisible();
    await expect(page.getByText('Eles são apagados em 30 dias.')).toBeVisible();
    await semRolagemLateral(page);

    await preencherReserva(page, produto);
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible();
    await expect(page.getByLabel('Código da reserva')).toHaveText(/^[A-Z0-9]{8}$/);
    await semRolagemLateral(page);
    await expect(page.getByRole('link', { name: 'Falar no WhatsApp' })).toHaveCount(0); // banca sem WhatsApp comercial (Q-2)
  });

  test('a rede cai na primeira tentativa: reenvia sozinho e cria UMA reserva (critério 2)', async ({ page, request }) => {
    const produto = novoNome('Alface');
    const feirante = await criarFeiranteComBanca(request, [produto]);
    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await preencherReserva(page, produto);

    let tentativas = 0;
    await page.route('**/api/v1/public/bancas/*/reservas', async (rota) => {
      tentativas++;
      if (tentativas === 1) {
        // A resposta se perde, mas o servidor recebe e grava.
        await rota.fetch();
        await rota.abort('connectionreset');
      } else {
        await rota.continue();
      }
    });
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible({ timeout: 15_000 });
    expect(tentativas).toBeGreaterThanOrEqual(2);

    const lista = await request.get('/api/v1/feirante/reservas', { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(((await lista.json()) as unknown[]).length).toBe(1);
  });

  test('sem rede nenhuma: mantém o formulário e "Tentar de novo" envia quando a rede volta', async ({ page, context, request }) => {
    const produto = novoNome('Couve');
    const feirante = await criarFeiranteComBanca(request, [produto]);
    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await preencherReserva(page, produto);
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByText('Sem conexão. Toque para tentar de novo.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel('Seu nome')).toHaveValue('Joana Cliente');

    await context.setOffline(false);
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible({ timeout: 15_000 });
  });

  test('quarta reserva pendente do mesmo telefone na mesma banca é recusada (critério 6)', async ({ page, request }) => {
    const produto = novoNome('Beterraba');
    const feirante = await criarFeiranteComBanca(request, [produto]);
    const telefone = novoTelefone();
    for (let i = 0; i < 3; i++) {
      await reservarPelaApi(request, feirante, telefone);
    }
    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await preencherReserva(page, produto, telefone.mascarado);
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByText('Você já tem 3 reservas aguardando resposta desta banca.')).toBeVisible();
  });

  test('banca sem produto disponível não aceita reserva; suspensa some (critério 7)', async ({ page, request, browser }) => {
    const feirante = await criarFeiranteComBanca(request, [novoNome('Inhame')]);
    await request.put(`/api/v1/feirante/produtos/${feirante.produtos[0].id}/disponibilidade`, {
      headers: { Authorization: `Bearer ${feirante.token}` },
      data: { disponivel: false },
    });
    await page.goto(`/bancas/${feirante.bancaId}`);
    await expect(page.getByText('Esta banca não está aceitando reservas agora.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reservar produtos' })).toHaveCount(0);

    await mudarStatus(request, feirante.id, 'suspenso', 'Teste E2E');
    expect((await request.get(`/api/v1/public/bancas/${feirante.bancaId}`)).status()).toBe(404);
    // Página nova: a anterior ainda guarda a resposta pública da visita de antes.
    const visitante = await browser.newPage();
    await visitante.goto(`/bancas/${feirante.bancaId}/reservar`);
    await expect(visitante.getByText('Banca não encontrada')).toBeVisible();
    await visitante.close();
  });

  test('campo isca preenchido: parece sucesso, mas nada é gravado', async ({ request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const r = await request.post(`/api/v1/public/bancas/${feirante.bancaId}/reservas`, {
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      data: {
        clienteNome: 'Robô',
        clienteTelefone: novoTelefone().e164,
        retiradaHorario: '12:00',
        contato: 'spam@exemplo.com',
        itens: [{ produtoId: feirante.produtos[0].id, quantidade: '1' }],
      },
    });
    expect(r.status()).toBe(201);
    const lista = await request.get('/api/v1/feirante/reservas', { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(await lista.json()).toEqual([]);
  });
});

test.describe('Reserva do feirante (US-32, US-33, US-34, US-35, critérios 4, 5 e 8 da S4)', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('confirma, avisa o cliente pelo WhatsApp e marca como retirada', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.getByRole('navigation').getByRole('link', { name: 'Reservas' }).click();
    await page.getByRole('link').filter({ hasText: reserva.codigo }).click();
    await expect(page.getByRole('heading', { name: `Reserva ${reserva.codigo}` })).toBeVisible();

    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByText('Enviado')).toBeVisible();
    const link = page.getByRole('link', { name: /WhatsApp/ });
    await expect(link).toHaveAttribute('href', new RegExp(`^https://wa.me/${reserva.telefone.e164.slice(1)}\\?text=`));
    expect(decodeURIComponent((await link.getAttribute('href'))!)).toContain('Joana');

    await page.getByRole('button', { name: 'Marcar como retirada' }).click();
    await expect(page.getByText('Retirada', { exact: true }).first()).toBeVisible();
    await semRolagemLateral(page);
  });

  test('recusa só depois de confirmar o diálogo; repetir a ação pela API não muda nada', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto(`/reservas/${reserva.id}`);
    await page.getByRole('button', { name: 'Recusar', exact: true }).click();
    await expect(page.getByText('Recusar esta reserva?')).toBeVisible();
    await page.getByRole('button', { name: 'Recusar reserva' }).click();
    await expect(page.getByText('Recusada').first()).toBeVisible();

    const headers = { Authorization: `Bearer ${feirante.token}` };
    expect((await request.post(`/api/v1/feirante/reservas/${reserva.id}/recusa`, { headers })).status()).toBe(200);
    const conflito = await request.post(`/api/v1/feirante/reservas/${reserva.id}/confirmacao`, { headers });
    expect(conflito.status()).toBe(409);
    expect(((await conflito.json()) as { codigo: string }).codigo).toBe('RESERVA_ESTADO_INCOMPATIVEL');
  });

  test('sem conexão a confirmação fica "Pendente de envio" e é enviada quando a rede volta (critério 5)', async ({ page, context, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto(`/reservas/${reserva.id}`);
    await expect(page.getByRole('heading', { name: `Reserva ${reserva.codigo}` })).toBeVisible();

    await context.setOffline(true);
    await expect(page.getByText('Sem conexão. Você vê dados salvos.')).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByText('Pendente de envio')).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText('Enviado')).toBeVisible({ timeout: 20_000 });
    const r = await request.get(`/api/v1/feirante/reservas/${reserva.id}`, { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(((await r.json()) as { estado: string }).estado).toBe('CONFIRMADA');
  });

  test('cada feirante vê só as reservas da própria banca', async ({ request }) => {
    const a = await criarFeiranteComBanca(request);
    const b = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, a);
    const r = await request.get(`/api/v1/feirante/reservas/${reserva.id}`, { headers: { Authorization: `Bearer ${b.token}` } });
    expect(r.status()).toBe(404);
  });
});
