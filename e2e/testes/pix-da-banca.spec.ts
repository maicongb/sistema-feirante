import { expect, test } from '@playwright/test';
import {
  PIN_ERRADO,
  abrirFeiraTodoDia,
  criarFeiranteComBanca,
  entrarComoFeirante,
  reservarPelaApi,
  semRolagemLateral,
} from './ajudas';

/**
 * Pix da banca (docs/pix-da-banca.md, etapa 1): o feirante cadastra a chave Pix com o PIN, confirma a reserva e põe o
 * valor; o cliente copia o Pix com valor na página da reserva e paga no app do banco; o feirante confere o extrato e
 * marca como paga. Nenhum intermediário de pagamento.
 */
test.describe('Pix da banca', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('do cadastro da chave ao "A banca recebeu o seu pagamento"', async ({ page, context, request, browser }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    const chave = crypto.randomUUID();

    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/minha-banca');
    await page.getByRole('link', { name: 'Cadastrar chave Pix' }).click();
    await expect(page.getByRole('heading', { name: 'Pix da banca' })).toBeVisible();
    await page.getByLabel('Chave Pix').fill(chave);
    await page.getByLabel('Nome do titular').fill('Maria da Silva');
    await page.getByLabel('Cidade da conta').fill('Brasilia');
    await page.getByLabel('Seu PIN').fill(PIN_ERRADO);
    await page.getByRole('button', { name: 'Salvar chave Pix' }).click();
    await expect(page.getByText('PIN incorreto.')).toBeVisible();
    await page.getByLabel('Seu PIN').fill(feirante.pin);
    await page.getByRole('button', { name: 'Salvar chave Pix' }).click();
    await expect(page.getByText('Chave Pix salva.')).toBeVisible();
    await semRolagemLateral(page);

    // Antes de confirmar, a página da reserva não mostra a chave.
    const cliente = await browser.newPage();
    await cliente.goto(`/reserva/${reserva.codigo}`);
    await expect(cliente.getByText('Aguardando resposta')).toBeVisible();
    await expect(cliente.getByText(chave)).toHaveCount(0);

    await page.goto(`/reservas/${reserva.id}`);
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(page.getByText('Enviado')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pagamento por Pix' })).toBeVisible();
    await page.getByLabel('Valor para o Pix (opcional)').fill('45,50');
    await page.getByRole('button', { name: 'Salvar valor' }).click();
    await expect(page.getByLabel('Valor para o Pix (opcional)')).toHaveValue('45,50');
    const link = page.getByRole('link', { name: /WhatsApp/ });
    const mensagem = async () => decodeURIComponent((await link.getAttribute('href')) ?? '');
    await expect.poll(mensagem).toContain('Total: R$');
    expect(await mensagem()).toContain(`/reserva/${reserva.codigo}`);
    await semRolagemLateral(page);

    // O cliente vê o Pix com valor e copia.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await cliente.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await cliente.getByRole('button', { name: 'Atualizar' }).click();
    await expect(cliente.getByRole('heading', { name: 'Pagar por Pix (opcional)' })).toBeVisible();
    await expect(cliente.getByText('R$ 45,50')).toBeVisible();
    await expect(cliente.getByText('Maria da Silva')).toBeVisible();
    await expect(cliente.getByLabel('Chave Pix')).toHaveText(chave);
    await cliente.getByRole('button', { name: 'Copiar Pix com valor' }).click();
    await expect(cliente.getByText(/Pix com valor copiado|Não foi possível copiar/)).toBeVisible();
    const copiado = await cliente.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    if (copiado) {
      expect(copiado).toContain(chave);
      expect(copiado).toContain('540545.50');
      expect(copiado).toContain(`RES${reserva.codigo}`);
    }
    await semRolagemLateral(cliente);

    // O feirante confere o extrato e marca como paga.
    await page.getByRole('button', { name: 'Marcar como paga' }).click();
    await expect(page.getByText('Marcar como paga?')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Marcar como paga' }).click();
    await expect(page.getByText(/Paga \(R\$\s?45,50\)\. Marcada em/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desfazer: não recebi' })).toBeVisible();

    await cliente.getByRole('button', { name: 'Atualizar' }).click();
    await expect(cliente.getByText('A banca recebeu o seu pagamento.')).toBeVisible();
    await expect(cliente.getByText(chave)).toHaveCount(0);
    await cliente.close();
  });

  test('sem chave cadastrada, a reserva confirmada avisa o feirante e o cliente não vê Pix', async ({ page, request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    const headers = { Authorization: `Bearer ${feirante.token}` };
    expect((await request.post(`/api/v1/feirante/reservas/${reserva.id}/confirmacao`, { headers })).status()).toBe(200);

    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto(`/reservas/${reserva.id}`);
    await expect(page.getByText('Cadastre a chave Pix da banca para o cliente pagar pelo app do banco.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Cadastrar chave Pix' })).toHaveAttribute('href', '/minha-banca/pix');

    const r = await request.get(`/api/v1/public/reservas/${reserva.codigo}`);
    const corpo = (await r.json()) as Record<string, unknown>;
    expect(corpo['pix']).toBeUndefined();
    expect(corpo['pagamentoRecebido']).toBe(false);
  });

  test('a API recusa chave Pix sem PIN certo e valor numa reserva pendente', async ({ request }) => {
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    const headers = { Authorization: `Bearer ${feirante.token}` };
    const semPin = await request.put('/api/v1/feirante/banca/pix', {
      headers,
      data: { chave: crypto.randomUUID(), titular: 'Maria', cidade: 'Brasilia', pin: PIN_ERRADO },
    });
    expect(semPin.status()).toBe(401);
    const valor = await request.put(`/api/v1/feirante/reservas/${reserva.id}/valor`, { headers, data: { valor: 10 } });
    expect(valor.status()).toBe(409);
    const paga = await request.post(`/api/v1/feirante/reservas/${reserva.id}/pagamento`, { headers });
    expect(paga.status()).toBe(409);
  });
});
