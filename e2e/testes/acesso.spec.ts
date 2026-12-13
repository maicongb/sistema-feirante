import { expect, test } from '@playwright/test';
import {
  PIN_NOVO,
  criarAssociado,
  criarAssociadoComPinTrocado,
  criarBox,
  criarSetor,
  entrarComoFeirante,
  tokenDaDiretoria,
  tokenDoFeirante,
  trocarPin,
} from './ajudas';

test.describe('Acesso por perfil e sessão (US-04, critérios 8 e 9)', () => {
  test('sem sessão, a carteirinha leva à entrada do feirante', async ({ page }) => {
    await page.goto('/carteirinha');
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  });

  test('feirante não abre a tela nem a API da Diretoria', async ({ page, request }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);

    await page.goto('/diretoria/associados');
    await expect(page).toHaveURL(/\/diretoria\/entrar$/);

    const login = await request.post('/api/v1/auth/feirante/login', {
      data: { telefone: associado.telefone.e164, pin: PIN_NOVO },
    });
    const { accessToken } = (await login.json()) as { accessToken: string };
    const lista = await request.get('/api/v1/admin/associados', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(lista.status()).toBe(403);
  });

  test('Diretoria redefine o PIN e a sessão antiga do feirante cai', async ({ page, request }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);

    const token = await tokenDaDiretoria(request);
    const r = await request.put(`/api/v1/admin/associados/${associado.id}/pin`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { pinNovo: '357924' },
    });
    expect(r.status()).toBe(204);

    // O token guardado no aparelho deixou de valer: o app manda entrar de novo.
    await page.reload();
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByText('Sua sessão acabou. Entre de novo.')).toBeVisible();

    // Com o PIN redefinido, a troca volta a ser exigida.
    await entrarComoFeirante(page, associado.telefone.mascarado, '357924');
    await expect(page).toHaveURL(/\/trocar-pin$/);
  });
});

test.describe('Acesso às telas e rotas da S2', () => {
  test('feirante não abre as telas novas da Diretoria', async ({ page, request }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);

    for (const rota of ['/diretoria/setores', '/diretoria/feira', `/diretoria/associados/${associado.id}`]) {
      await page.goto(rota);
      await expect(page, `${rota} leva à entrada da Diretoria`).toHaveURL(/\/diretoria\/entrar$/);
    }
  });

  test('a API da S2 só atende a Diretoria: feirante recebe 403 e quem não entrou recebe 401', async ({ request }) => {
    const associado = await criarAssociadoComPinTrocado(request);
    const setor = await criarSetor(request);
    const box = await criarBox(request, setor);
    const feirante = { Authorization: `Bearer ${await tokenDoFeirante(request, associado.telefone, associado.pin)}` };

    const chamadas = [
      { metodo: 'GET', rota: `/api/v1/admin/associados/${associado.id}` },
      {
        metodo: 'PUT',
        rota: `/api/v1/admin/associados/${associado.id}`,
        corpo: { nome: 'Outro nome', telefone: associado.telefone.e164 },
      },
      { metodo: 'PATCH', rota: `/api/v1/admin/associados/${associado.id}/status`, corpo: { status: 'suspenso' } },
      { metodo: 'GET', rota: `/api/v1/admin/associados/${associado.id}/historico-status` },
      { metodo: 'GET', rota: '/api/v1/admin/setores' },
      { metodo: 'POST', rota: '/api/v1/admin/setores', corpo: { nome: 'Setor do feirante' } },
      { metodo: 'DELETE', rota: `/api/v1/admin/setores/${setor.id}` },
      { metodo: 'GET', rota: '/api/v1/admin/boxes' },
      { metodo: 'POST', rota: `/api/v1/admin/boxes/${box.id}/vinculo`, corpo: { associadoId: associado.id } },
      { metodo: 'GET', rota: '/api/v1/admin/feira/dias' },
      { metodo: 'PUT', rota: '/api/v1/admin/feira/dias', corpo: [] },
      // FI-S1: lugares e mudanças por data.
      { metodo: 'GET', rota: '/api/v1/admin/lugares' },
      { metodo: 'POST', rota: '/api/v1/admin/lugares', corpo: { nome: 'Lugar do feirante' } },
      { metodo: 'POST', rota: '/api/v1/admin/feira/excecoes', corpo: { data: '2099-01-03', tipo: 'CANCELADA' } },
    ];
    for (const { metodo, rota, corpo } of chamadas) {
      const comoFeirante = await request.fetch(rota, { method: metodo, headers: feirante, data: corpo });
      expect(comoFeirante.status(), `${metodo} ${rota} como feirante`).toBe(403);
      const semLogin = await request.fetch(rota, { method: metodo, data: corpo });
      expect(semLogin.status(), `${metodo} ${rota} sem login`).toBe(401);
    }

    // Nada mudou: o box segue livre, o setor existe e o associado segue ativo.
    const diretoria = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const ficha = await (await request.get(`/api/v1/admin/associados/${associado.id}`, { headers: diretoria })).json();
    expect(ficha).toMatchObject({ nome: associado.nome, status: 'ativo', boxes: [] });
    const setores = (await (await request.get('/api/v1/admin/setores', { headers: diretoria })).json()) as {
      id: number;
    }[];
    expect(setores.map((s) => s.id)).toContain(setor.id);
  });

  test('a leitura pública da feira abre sem login', async ({ request }) => {
    const r = await request.get('/api/v1/public/feira');
    expect(r.status()).toBe(200);
    expect(Array.isArray(((await r.json()) as { dias: unknown }).dias)).toBe(true);
  });
});
