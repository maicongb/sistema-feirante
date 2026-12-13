import { Page, expect, test } from '@playwright/test';
import { entrarComoDiretoria, semRolagemLateral, tokenDaDiretoria } from './ajudas';

interface FeiraPublica {
  dias: { diaSemana: number; abertura: string; fechamento: string; local?: { nome: string } }[];
  proximaFeira?: { data: string; diaSemana: number; abertura: string; fechamento: string };
}

async function abrirDiasDeFeira(page: Page): Promise<void> {
  await entrarComoDiretoria(page);
  await page.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Dias de feira' }).click();
  await expect(page).toHaveURL(/\/diretoria\/feira$/);
  await expect(page.getByRole('heading', { name: 'Dias de feira', level: 1 })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Domingo' })).toBeVisible();
}

/** Só dia e horário: o lugar de cada dia (FI-S1) é coberto em lugares.spec.ts. */
function diasEHorarios(publica: FeiraPublica) {
  return publica.dias.map(({ diaSemana, abertura, fechamento }) => ({ diaSemana, abertura, fechamento }));
}

async function configurarDia(page: Page, dia: string, abertura: string, fechamento: string): Promise<void> {
  await page.getByRole('checkbox', { name: dia }).check();
  await page.getByLabel(`Abre (${dia})`).fill(abertura);
  await page.getByLabel(`Fecha (${dia})`).fill(fechamento);
}

test.describe('Dias de feira (US-10, critério 4 da S2)', () => {
  test('recusa fechamento igual ou anterior à abertura na tela, sem enviar nada', async ({ page }) => {
    await abrirDiasDeFeira(page);
    await semRolagemLateral(page);

    const envios: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'PUT' && r.url().includes('/admin/feira/dias')) {
        envios.push(r.url());
      }
    });

    await configurarDia(page, 'Quarta', '10:00', '10:00');
    await configurarDia(page, 'Quinta', '14:00', '08:00');
    // Com os horários abertos, os sete dias ainda cabem na largura do celular.
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Salvar dias de feira' }).click();

    const erros = page.getByText('O fechamento precisa ser depois da abertura.');
    await expect(erros).toHaveCount(2);
    await expect(page.getByLabel('Abre (Quarta)')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Fecha (Quinta)')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Dias de feira salvos.')).toHaveCount(0);
    expect(envios, 'nada vai ao servidor com horário inválido').toHaveLength(0);
  });

  test('a API também recusa fechamento igual à abertura', async ({ request }) => {
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    const r = await request.put('/api/v1/admin/feira/dias', {
      headers,
      data: [{ diaSemana: 3, abertura: '10:00', fechamento: '10:00', ativo: true }],
    });
    expect(r.status()).toBe(400);
    expect(((await r.json()) as { codigo: string }).codigo).toBe('VALIDACAO');
  });

  test('salva dias e horários, e o dia desativado some da leitura pública', async ({ page, request }, testInfo) => {
    // Os dias de feira são uma configuração única da feira: só um projeto grava, para os dois não
    // salvarem ao mesmo tempo e um desfazer o outro. O celular já é coberto pelo teste acima.
    test.skip(testInfo.project.name !== 'computador', 'grava a configuração global da feira; roda só no computador');

    await abrirDiasDeFeira(page);
    for (const dia of ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta']) {
      await page.getByRole('checkbox', { name: dia }).uncheck();
    }
    await configurarDia(page, 'Sábado', '07:00', '13:00');
    await configurarDia(page, 'Domingo', '06:30', '12:00');
    await page.getByRole('button', { name: 'Salvar dias de feira' }).click();
    await expect(page.getByText('Dias de feira salvos.')).toBeVisible();

    let publica = (await (await request.get('/api/v1/public/feira')).json()) as FeiraPublica;
    expect(diasEHorarios(publica)).toEqual([
      { diaSemana: 6, abertura: '07:00', fechamento: '13:00' },
      { diaSemana: 7, abertura: '06:30', fechamento: '12:00' },
    ]);
    // Todo dia tem um lugar (FI-S1).
    expect(publica.dias.every((d) => !!d.local?.nome)).toBe(true);
    expect([6, 7]).toContain(publica.proximaFeira?.diaSemana);

    // Desmarcar o domingo guarda o horário, mas o dia deixa de aparecer.
    await page.getByRole('checkbox', { name: 'Domingo' }).uncheck();
    await expect(page.getByLabel('Abre (Domingo)')).toBeDisabled();
    await page.getByRole('button', { name: 'Salvar dias de feira' }).click();
    await expect(page.getByText('Dias de feira salvos.')).toBeVisible();

    publica = (await (await request.get('/api/v1/public/feira')).json()) as FeiraPublica;
    expect(diasEHorarios(publica)).toEqual([{ diaSemana: 6, abertura: '07:00', fechamento: '13:00' }]);
    expect(publica.proximaFeira?.diaSemana).toBe(6);
    expect(publica.proximaFeira).toMatchObject({ abertura: '07:00', fechamento: '13:00' });

    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Sábado' })).toBeChecked();
    await expect(page.getByLabel('Abre (Sábado)')).toHaveValue('07:00');
    await expect(page.getByLabel('Fecha (Sábado)')).toHaveValue('13:00');
    await expect(page.getByRole('checkbox', { name: 'Domingo' })).not.toBeChecked();
    await expect(page.getByLabel('Abre (Domingo)')).toHaveValue('06:30');
  });
});
