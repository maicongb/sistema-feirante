import { APIRequestContext, Page, expect, test } from '@playwright/test';
import { abrirFeiraTodoDia, entrarComoDiretoria, novoNome, semRolagemLateral, tokenDaDiretoria } from './ajudas';

/** FI-S1 (feira itinerante): lugares da feira e mudanças por data. */

interface Mudanca {
  id: number;
  data: string;
}

interface FeiraPublica {
  mudancas?: { data: string; tipo: string }[];
}

async function abrirLugares(page: Page): Promise<void> {
  await entrarComoDiretoria(page);
  await page.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Lugares', exact: true }).click();
  await expect(page).toHaveURL(/\/diretoria\/lugares$/);
  await expect(page.getByRole('heading', { name: 'Lugares e mudanças', level: 1 })).toBeVisible();
}

/** "AAAA-MM-DD" de um sábado daqui a algumas semanas, no fuso da feira. */
function sabadoDaquiA(semanas: number): string {
  const hoje = new Date(new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) + 'T12:00:00Z');
  const ateSabado = (6 - hoje.getUTCDay() + 7) % 7 || 7;
  hoje.setUTCDate(hoje.getUTCDate() + ateSabado + 7 * semanas);
  return hoje.toISOString().slice(0, 10);
}

function dataCurta(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** Os dias de feira são globais: só abre todos se o sábado não estiver ativo (outros testes mexem neles). */
async function garantirSabadoAtivo(api: APIRequestContext, headers: Record<string, string>): Promise<void> {
  const dias = (await (await api.get('/api/v1/admin/feira/dias', { headers })).json()) as { diaSemana: number; ativo: boolean }[];
  if (!dias.some((d) => d.diaSemana === 6 && d.ativo)) {
    await abrirFeiraTodoDia(api);
  }
}

test.describe('Lugares da feira (FI-S1)', () => {
  test('cadastra um lugar com endereço, edita, abre no mapa e desativa', async ({ page }) => {
    const nome = novoNome('Estacionamento');
    await abrirLugares(page);
    await semRolagemLateral(page);

    await page.getByLabel('Nome do novo lugar', { exact: true }).fill(nome);
    await page.getByLabel('Endereço do novo lugar (opcional)', { exact: true }).fill('Eixo Monumental, Brasília - DF');
    await page.getByRole('button', { name: 'Adicionar lugar' }).click();
    await expect(page.getByText(`Lugar ${nome} adicionado.`)).toBeVisible();

    const item = page.getByRole('listitem').filter({ hasText: nome });
    const mapa = item.getByRole('link', { name: `Ver no mapa ${nome}` });
    await expect(mapa).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=Eixo%20Monumental%2C%20Bras%C3%ADlia%20-%20DF');
    await expect(mapa).toHaveAttribute('target', '_blank');

    await item.getByRole('button', { name: `Editar lugar ${nome}` }).click();
    await page.getByLabel('Endereço (opcional)', { exact: true }).fill('');
    await page.getByRole('button', { name: 'Salvar lugar' }).click();
    await expect(page.getByText('Lugar salvo.')).toBeVisible();
    await expect(item.getByRole('link', { name: /Ver no mapa/ })).toHaveCount(0);

    await item.getByRole('button', { name: `Desativar lugar ${nome}` }).click();
    await expect(page.getByText(`Lugar ${nome} desativado.`)).toBeVisible();
    await expect(item).toContainText('(desativado)');
    await semRolagemLateral(page);
  });

  test('cancela a feira de um sábado, a vitrine avisa, e apagar desfaz', async ({ page, request }, testInfo) => {
    // Cada projeto usa um sábado diferente: a mudança é uma por data e os projetos rodam juntos.
    const data = sabadoDaquiA(testInfo.project.name === 'celular' ? 5 : 6);
    const headers = { Authorization: `Bearer ${await tokenDaDiretoria(request)}` };
    await garantirSabadoAtivo(request, headers);
    const antigas = (await (await request.get('/api/v1/admin/feira/excecoes', { headers })).json()) as Mudanca[];
    for (const m of antigas.filter((x) => x.data === data)) {
      await request.delete(`/api/v1/admin/feira/excecoes/${m.id}`, { headers });
    }

    await abrirLugares(page);
    await page.getByLabel('Data', { exact: true }).fill(data);
    await page.getByRole('radio', { name: 'Feira cancelada' }).check();
    await page.getByLabel('Motivo (opcional, só a Diretoria vê)').fill('Evento no local');
    await page.getByRole('button', { name: 'Marcar mudança' }).click();
    await expect(page.getByText(`Feira de ${dataCurta(data)}/${data.slice(0, 4)} marcada como cancelada.`)).toBeVisible();
    const linha = page.getByRole('listitem').filter({ hasText: `Sábado, ${dataCurta(data)}/${data.slice(0, 4)}` });
    await expect(linha).toContainText('Feira cancelada');
    await expect(linha).toContainText('Evento no local');

    // A vitrine mostra a data sem o motivo.
    const publica = (await (await request.get('/api/v1/public/feira')).json()) as FeiraPublica;
    expect(publica.mudancas).toContainEqual(expect.objectContaining({ data, tipo: 'CANCELADA' }));
    await page.goto('/');
    await expect(page.getByText(`Sábado, ${dataCurta(data)}: não tem feira`)).toBeVisible();
    await expect(page.getByText('Evento no local')).toHaveCount(0);
    await semRolagemLateral(page);

    // A mesma data não recebe duas mudanças.
    const repetida = await request.post('/api/v1/admin/feira/excecoes', { headers, data: { data, tipo: 'CANCELADA' } });
    expect(repetida.status()).toBe(409);

    await page.goto('/diretoria/lugares');
    await page.getByRole('button', { name: `Apagar mudança de Sábado, ${dataCurta(data)}/${data.slice(0, 4)}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Apagar mudança' }).click();
    await expect(page.getByText(`Mudança de ${dataCurta(data)}/${data.slice(0, 4)} apagada.`)).toBeVisible();
  });
});
