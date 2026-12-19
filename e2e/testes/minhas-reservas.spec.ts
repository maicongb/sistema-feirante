import { expect, test } from '@playwright/test';
import {
  abrirFeiraTodoDia,
  criarBox,
  criarFeiranteComBanca,
  criarSetor,
  novoTelefone,
  semRolagemLateral,
  vincularBox,
} from './ajudas';

/**
 * Histórico do cliente (docs/plano-historico-do-cliente.md): a reserva fica guardada no celular na hora do envio,
 * aparece em "Minhas reservas" sem login, e o cliente pode tirá-la da lista sem cancelar nada na banca.
 */
test.describe('Minhas reservas (histórico do cliente)', () => {
  test.beforeEach(async ({ request }) => abrirFeiraTodoDia(request));

  test('reservar, fechar sem tocar em nada, achar em Minhas reservas com banca, lugar e box; o feirante confirma e a lista mostra', async ({
    page,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    const box = await criarBox(request, await criarSetor(request));
    await vincularBox(request, box, feirante.id);
    const produto = feirante.produtos[0].nome;
    const telefone = novoTelefone();

    // Antes de reservar, o aparelho não tem histórico: o link não aparece.
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Minhas reservas' })).toHaveCount(0);

    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await page.getByLabel(`Quantidade de ${produto}`).fill('2 kg');
    await page.getByLabel('Seu nome').fill('Joana Cliente');
    await page.getByLabel('Seu WhatsApp').fill(telefone.mascarado);
    await page.getByLabel('Horário de retirada').fill('12:00');
    await page.getByLabel('Observação (opcional)').fill('sem sacola');
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible();
    const codigo = ((await page.getByLabel('Código da reserva').textContent()) ?? '').trim();
    await expect(page.getByText('Esta reserva fica em Minhas reservas neste celular.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copiar link' })).toBeVisible();
    const paraMim = page.getByRole('link', { name: 'Enviar pelo WhatsApp' });
    expect(decodeURIComponent((await paraMim.getAttribute('href')) ?? '')).toContain(`/reserva/${codigo}`);
    await semRolagemLateral(page);

    // O cliente fecha a tela sem tocar em nada e volta depois pela vitrine.
    await page.goto('/');
    await page.getByRole('link', { name: 'Minhas reservas' }).click();
    await expect(page).toHaveURL(/\/minhas-reservas$/);
    await expect(page.getByRole('heading', { name: 'Minhas reservas' })).toBeVisible();
    const linha = page.getByRole('listitem').filter({ hasText: codigo });
    await expect(linha).toContainText(feirante.banca);
    await expect(linha).toContainText(`Box no dia da reserva: ${box.numero} · ${box.setor.nome}`);
    await expect(linha).toContainText(`2 kg de ${produto}`);
    await expect(linha).toContainText('Aguardando resposta');
    const pagina = (await page.locator('main').textContent()) ?? '';
    expect(pagina).not.toContain('Joana Cliente');
    expect(pagina).not.toContain('sem sacola');
    expect(pagina).not.toContain(telefone.digitos.slice(-8));
    await semRolagemLateral(page);

    // O feirante confirma; ao tocar em Atualizar, a lista mostra "Confirmada".
    const lista = await request.get('/api/v1/feirante/reservas', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const reserva = ((await lista.json()) as { id: number; codigo: string }[]).find((r) => r.codigo === codigo)!;
    const confirmacao = await request.post(`/api/v1/feirante/reservas/${reserva.id}/confirmacao`, {
      headers: { Authorization: `Bearer ${feirante.token}` },
    });
    expect(confirmacao.status()).toBe(200);
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(linha).toContainText('Confirmada');
    await linha.getByRole('link', { name: /Ver a reserva/ }).click();
    await expect(page).toHaveURL(new RegExp(`/reserva/${codigo}$`));
  });

  test('tirar uma reserva aberta pede confirmação, não cancela na banca, e abrir o link de novo a devolve; limpar tudo some com o link', async ({
    page,
    request,
  }) => {
    const feirante = await criarFeiranteComBanca(request);
    const produto = feirante.produtos[0].nome;
    await page.goto(`/bancas/${feirante.bancaId}/reservar`);
    await page.getByLabel(`Quantidade de ${produto}`).fill('1 kg');
    await page.getByLabel('Seu nome').fill('Joana Cliente');
    await page.getByLabel('Seu WhatsApp').fill(novoTelefone().mascarado);
    await page.getByLabel('Horário de retirada').fill('12:00');
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reserva enviada' })).toBeVisible();
    const codigo = ((await page.getByLabel('Código da reserva').textContent()) ?? '').trim();

    await page.goto('/minhas-reservas');
    await page.getByRole('button', { name: `Tirar da lista a reserva ${codigo}` }).click();
    const dialogo = page.getByRole('dialog');
    await expect(dialogo).toContainText(`Tirar a reserva ${codigo} da lista? Ela continua valendo na banca.`);
    await expect(dialogo.getByRole('button', { name: 'Copiar link' })).toBeVisible();
    await dialogo.getByRole('button', { name: 'Voltar' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: codigo })).toBeVisible();

    await page.getByRole('button', { name: `Tirar da lista a reserva ${codigo}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tirar da lista' }).click();
    await expect(page.getByText('Nenhuma reserva neste celular')).toBeVisible();
    // "Desfazer" devolve; tirar de novo.
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: codigo })).toBeVisible();
    await page.getByRole('button', { name: `Tirar da lista a reserva ${codigo}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Tirar da lista' }).click();
    await expect(page.getByText('Nenhuma reserva neste celular')).toBeVisible();

    // A reserva continua com o feirante (HC-13).
    const lista = await request.get('/api/v1/feirante/reservas', { headers: { Authorization: `Bearer ${feirante.token}` } });
    expect(((await lista.json()) as { codigo: string }[]).some((r) => r.codigo === codigo)).toBe(true);

    // A vitrine não mostra mais o link; abrir o link da reserva a devolve à lista (HC-16).
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Minhas reservas' })).toHaveCount(0);
    await page.goto(`/reserva/${codigo}`);
    await expect(page.getByText('Aguardando resposta')).toBeVisible();
    await page.getByRole('link', { name: 'Minhas reservas' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: codigo })).toBeVisible();

    // Limpar o histórico: com reserva aberta e nenhuma terminada, só "Apagar tudo".
    await page.getByRole('button', { name: 'Limpar o histórico' }).click();
    const limpar = page.getByRole('dialog');
    await expect(limpar).toContainText('Isso não cancela nenhuma reserva');
    await expect(limpar.getByRole('button', { name: 'Só as terminadas' })).toHaveCount(0);
    await limpar.getByRole('button', { name: 'Apagar tudo' }).click();
    await expect(page.getByText('Histórico apagado.')).toBeVisible();
    await semRolagemLateral(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Minhas reservas' })).toHaveCount(0);
  });
});
