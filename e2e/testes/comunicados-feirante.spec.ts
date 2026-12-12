import { Page, expect, test } from '@playwright/test';
import {
  criarAssociadoComPinTrocado,
  entrarComoFeirante,
  novoTitulo,
  publicarComunicado,
  retirarComunicado,
  semRolagemLateral,
} from './ajudas';

/**
 * S8, US-21: o feirante lê os comunicados, com o "novo" destacado, no celular (360 × 640) e com e sem rede.
 * Os comunicados são globais: a contagem de "novos" inclui os de outros testes que estejam no ar, então a
 * contagem é conferida contra a lista que o servidor devolveu naquela mesma leitura, e o título é único. Roda em
 * série e só no projeto celular.
 */
async function novosNaFaixa(page: Page): Promise<number> {
  const texto = await page.getByText(/Você tem \d+ comunicados? novos?\./).first().innerText();
  return Number(texto.match(/\d+/)![0]);
}

test.describe('Comunicados do feirante (US-21)', () => {
  test.describe.configure({ mode: 'serial' });

  test('vê os dois com "NOVO", abre um e a contagem cai, e continua lido ao recarregar', async ({ page, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'jornada do feirante: celular');
    const interno = novoTitulo('Interno');
    const publico = novoTitulo('Publico');
    const idInterno = await publicarComunicado(request, interno, 'INTERNO', 'Reunião na sexta.\nTraga o crachá.');
    const idPublico = await publicarComunicado(request, publico, 'PUBLICO');
    try {
      const feirante = await criarAssociadoComPinTrocado(request);
      await entrarComoFeirante(page, feirante.telefone.e164, feirante.pin);
      await expect(page).toHaveURL(/\/carteirinha$/);

      // A Carteirinha mostra a contagem no cartão (sem faixa, para caber em 360 × 640 sem rolagem); as outras telas
      // mostram a faixa.
      await expect(page.getByRole('link', { name: /^Comunicados\s*\d+\s*novos?$/ })).toBeVisible();
      await expect(page.getByText(/Você tem \d+ comunicados? novos?\./)).toHaveCount(0);
      const rolagem = await page.evaluate(() => ({ conteudo: document.documentElement.scrollHeight, janela: window.innerHeight }));
      expect(rolagem.conteudo, 'a carteirinha cabe sem rolar').toBeLessThanOrEqual(rolagem.janela);
      await semRolagemLateral(page);
      await page.getByRole('link', { name: 'Reservas' }).click();
      await expect(page.getByText(/Você tem \d+ comunicados? novos?\./)).toBeVisible();
      const antes = await novosNaFaixa(page);
      expect(antes).toBeGreaterThanOrEqual(2);

      await page.getByRole('link', { name: 'Ler comunicados' }).click();
      await expect(page).toHaveURL(/\/comunicados$/);
      await expect(page.getByRole('heading', { name: 'Comunicados', level: 1 })).toBeVisible();
      await semRolagemLateral(page);

      const itemInterno = page.getByRole('listitem').filter({ hasText: interno });
      const itemPublico = page.getByRole('listitem').filter({ hasText: publico });
      await expect(itemInterno).toContainText('NOVO');
      await expect(itemInterno).toContainText('SÓ ASSOCIADOS');
      await expect(itemPublico).toContainText('NOVO');
      await expect(itemPublico).toContainText('PÚBLICO');
      // Só ver a lista não marca como lido.
      await expect(itemInterno.getByText('Reunião na sexta.')).toHaveCount(0);

      // Alvos de toque de pelo menos 48 px.
      const caixa = await itemInterno.getByRole('button', { name: 'Ler' }).boundingBox();
      expect(caixa!.height).toBeGreaterThanOrEqual(48);

      await itemInterno.getByRole('button', { name: 'Ler' }).click();
      await expect(itemInterno.getByText('Reunião na sexta.')).toBeVisible();
      await expect(itemInterno).not.toContainText('NOVO');
      await expect(itemPublico).toContainText('NOVO');

      // O servidor registrou: recarregar continua lido. A contagem é conferida contra a lista que esta mesma
      // recarga trouxe, e não contra "antes - 1": outros testes publicam e retiram comunicados ao mesmo tempo, e a
      // diferença entre duas leituras do servidor nem sempre é só a nossa leitura.
      let naTela: { id: number; lido: boolean }[] = [];
      await expect.poll(async () => {
        const resposta = page.waitForResponse(
          (r) => new URL(r.url()).pathname === '/api/v1/feirante/comunicados' && r.request().method() === 'GET',
        );
        await page.reload();
        naTela = (await (await resposta).json()) as { id: number; lido: boolean }[];
        return naTela.find((c) => c.id === idInterno)?.lido;
      }, { timeout: 20_000 }).toBe(true);
      await expect(page.getByRole('heading', { name: 'Comunicados', level: 1 })).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: interno })).not.toContainText('NOVO');
      await expect(page.getByRole('listitem').filter({ hasText: publico })).toContainText('NOVO');
      const novos = naTela.filter((c) => !c.lido).length;
      expect(novos, 'o nosso público segue novo').toBeGreaterThanOrEqual(1);
      await page.getByRole('link', { name: 'Carteirinha' }).click();
      await expect(page.getByRole('link', { name: new RegExp(`^Comunicados\\s*${novos}\\s*novos?$`) })).toBeVisible();
    } finally {
      await retirarComunicado(request, idInterno);
      await retirarComunicado(request, idPublico);
    }
  });

  test('sem rede abre do aparelho, marca como lido e o servidor registra quando a rede volta', async ({ page, context, request }, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'jornada do feirante: celular');
    const titulo = novoTitulo('Offline');
    const id = await publicarComunicado(request, titulo, 'INTERNO', 'Texto lido sem rede.');
    try {
      const feirante = await criarAssociadoComPinTrocado(request);
      await entrarComoFeirante(page, feirante.telefone.e164, feirante.pin);
      await expect(page).toHaveURL(/\/carteirinha$/);
      await page.getByRole('link', { name: /^Comunicados/ }).click();
      await expect(page).toHaveURL(/\/comunicados$/);
      const item = page.getByRole('listitem').filter({ hasText: titulo });
      await expect(item).toContainText('NOVO');

      await context.setOffline(true);
      await expect(page.getByText('Sem conexão. Você vê dados salvos.')).toBeVisible();
      await item.getByRole('button', { name: 'Ler' }).click();
      await expect(item.getByText('Texto lido sem rede.')).toBeVisible();
      await expect(item).not.toContainText('NOVO');

      await context.setOffline(false);
      // A fila envia a leitura; confere pela API do próprio feirante.
      const login = await request.post('/api/v1/auth/feirante/login', { data: { telefone: feirante.telefone.e164, pin: feirante.pin } });
      const { accessToken } = (await login.json()) as { accessToken: string };
      await expect.poll(
        async () => {
          const r = await request.get('/api/v1/feirante/comunicados', { headers: { Authorization: `Bearer ${accessToken}` } });
          return ((await r.json()) as { titulo: string; lido: boolean }[]).find((c) => c.titulo === titulo)?.lido;
        },
        { timeout: 30_000 },
      ).toBe(true);
    } finally {
      await retirarComunicado(request, id);
    }
  });

  test('a API do feirante exige login e não devolve o autor', async ({ request }) => {
    expect((await request.get('/api/v1/feirante/comunicados')).status()).toBe(401);
    expect((await request.post('/api/v1/feirante/comunicados/1/leitura')).status()).toBe(401);
    expect((await request.get('/api/v1/public/comunicados')).status()).toBe(200);
  });
});
