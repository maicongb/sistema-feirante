import { Download, expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import {
  anexarDocumento,
  criarAssociadoComPinTrocado,
  entrarComoDiretoria,
  entrarComoFeirante,
  idDoComunicado,
  novoTitulo,
  pdfDeTeste,
  publicarComunicado,
  retirarComunicado,
  semRolagemLateral,
  tokenDoFeirante,
} from './ajudas';

/**
 * F2-S6, US-47 (DF-10): a Diretoria anexa um PDF ao comunicado; quem pode ler o comunicado baixa. Interno não vai para
 * o visitante; retirado não vai para ninguém. Sempre como download, com o nome comunicado-{id}.pdf. Os comunicados
 * são globais: títulos únicos e retirada no fim. Roda em série.
 */
async function conteudo(download: Download): Promise<Buffer> {
  return readFile((await download.path())!);
}

test.describe('Documentos no mural (US-47)', () => {
  test.describe.configure({ mode: 'serial' });

  test('a Diretoria anexa ao interno; o feirante baixa; o visitante não; depois de retirar ninguém baixa', async ({
    page,
    request,
    browser,
  }) => {
    // Jornada longa: Diretoria, feirante novo e dois downloads.
    test.setTimeout(60_000);
    const titulo = novoTitulo('Ata');
    const pdf = pdfDeTeste(titulo);
    try {
      await entrarComoDiretoria(page);
      await page.getByRole('link', { name: 'Comunicados', exact: true }).click();
      await expect(page).toHaveURL(/\/diretoria\/comunicados$/);
      await page.getByRole('button', { name: 'Novo comunicado' }).click();
      await page.getByLabel('Título').fill(titulo);
      await page.getByLabel('Texto').fill('Segue a ata da assembleia.');
      await page.getByLabel('Só associados').check();
      await expect(page.getByText('Só PDF, até 5 MB. Quem pode ler o comunicado baixa o arquivo.')).toBeVisible();

      // O que não é PDF é recusado na tela, antes de subir.
      const seletor = page.getByLabel('Escolher arquivo PDF');
      await seletor.setInputFiles({ name: 'foto.pdf', mimeType: 'application/pdf', buffer: Buffer.from('não sou PDF') });
      await expect(page.getByText('Esse arquivo não é um PDF. Escolha um arquivo PDF.')).toBeVisible();

      await seletor.setInputFiles({ name: 'ata.pdf', mimeType: 'application/pdf', buffer: pdf });
      await expect(page.getByText('PDF escolhido: ata.pdf (1 KB)')).toBeVisible();
      await page.getByRole('button', { name: 'Publicar' }).click();
      await expect(page.getByText('Comunicado publicado.')).toBeVisible();
      const item = page.getByRole('listitem').filter({ hasText: titulo });
      await expect(item.getByRole('button', { name: 'Baixar documento (PDF, 1 KB)' })).toBeVisible();
      await semRolagemLateral(page);
      const id = (await idDoComunicado(request, titulo))!;

      // A Diretoria baixa o mesmo arquivo.
      const daDiretoria = page.waitForEvent('download');
      await item.getByRole('button', { name: /Baixar documento/ }).click();
      const baixadoPelaDiretoria = await daDiretoria;
      expect(baixadoPelaDiretoria.suggestedFilename()).toBe(`comunicado-${id}.pdf`);
      expect(await conteudo(baixadoPelaDiretoria)).toEqual(pdf);

      // O feirante baixa sem abrir o texto.
      const feirante = await criarAssociadoComPinTrocado(request);
      const contexto = await browser.newContext({ baseURL: new URL(page.url()).origin });
      const aba = await contexto.newPage();
      await entrarComoFeirante(aba, feirante.telefone.e164, feirante.pin);
      await expect(aba).toHaveURL(/\/carteirinha$/);
      await aba.goto('/comunicados');
      await expect(aba.getByRole('heading', { name: 'Comunicados', level: 1 })).toBeVisible();
      const cartao = aba.getByRole('listitem').filter({ hasText: titulo });
      const doFeirante = aba.waitForEvent('download');
      await cartao.getByRole('button', { name: 'Baixar documento (PDF, 1 KB)' }).click();
      const baixadoPeloFeirante = await doFeirante;
      expect(baixadoPeloFeirante.suggestedFilename()).toBe(`comunicado-${id}.pdf`);
      expect(await conteudo(baixadoPeloFeirante)).toEqual(pdf);
      await contexto.close();

      // Interno: o visitante não baixa.
      expect((await request.get(`/api/v1/public/comunicados/${id}/documento`)).status()).toBe(404);

      // Retirado: o documento sai na hora, também para o feirante.
      await retirarComunicado(request, id);
      const token = await tokenDoFeirante(request, feirante.telefone, feirante.pin);
      const depois = await request.get(`/api/v1/feirante/comunicados/${id}/documento`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(depois.status()).toBe(404);
    } finally {
      const id = await idDoComunicado(request, titulo);
      if (id !== null) {
        await retirarComunicado(request, id);
      }
    }
  });

  test('o visitante baixa o PDF do aviso público na vitrine, como download e sem cache', async ({ page, request }) => {
    const titulo = novoTitulo('Regulamento');
    const pdf = pdfDeTeste(titulo);
    const id = await publicarComunicado(request, titulo, 'PUBLICO');
    try {
      await anexarDocumento(request, id, pdf);
      const resposta = await request.get(`/api/v1/public/comunicados/${id}/documento`);
      expect(resposta.status()).toBe(200);
      expect(resposta.headers()['content-disposition']).toBe(`attachment; filename="comunicado-${id}.pdf"`);
      expect(resposta.headers()['cache-control']).toContain('no-store');

      await page.goto('/');
      const aviso = page.getByRole('region', { name: 'Avisos da feira' }).getByRole('listitem').filter({ hasText: titulo });
      const download = page.waitForEvent('download');
      await aviso.getByRole('button', { name: 'Baixar documento (PDF, 1 KB)' }).click();
      const baixado = await download;
      expect(baixado.suggestedFilename()).toBe(`comunicado-${id}.pdf`);
      expect(await conteudo(baixado)).toEqual(pdf);
    } finally {
      await retirarComunicado(request, id);
    }
  });
});
