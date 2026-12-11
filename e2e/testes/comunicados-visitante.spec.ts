import { expect, test } from '@playwright/test';
import { novoTitulo, publicarComunicado, retirarComunicado, semRolagemLateral } from './ajudas';

/**
 * S8, US-22: o visitante vê só os avisos públicos na vitrine. O E2E não avança o relógio, então a expiração por tempo
 * fica nos testes de integração; aqui se prova a retirada, que é imediata. Roda em série.
 */
test.describe('Avisos da feira na vitrine (US-22)', () => {
  test.describe.configure({ mode: 'serial' });

  test('só o público aparece; o interno nunca sai pela API; retirado some para quem abre a vitrine', async ({ page, request, browser }) => {
    const publico = novoTitulo('Publico');
    const interno = novoTitulo('Interno');
    const idPublico = await publicarComunicado(request, publico, 'PUBLICO', 'Feira com horário especial.\nTraga sacola.');
    const idInterno = await publicarComunicado(request, interno, 'INTERNO');
    try {
      await page.goto('/');
      const secao = page.getByRole('region', { name: 'Avisos da feira' });
      await expect(secao).toBeVisible();
      await expect(secao.getByRole('listitem').filter({ hasText: publico })).toBeVisible();
      await expect(page.getByText(interno)).toHaveCount(0);
      await semRolagemLateral(page);

      // Recolhido por padrão: "Ler" abre o texto no lugar.
      const aviso = secao.getByRole('listitem').filter({ hasText: publico });
      await expect(aviso.getByText('Feira com horário especial.')).toHaveCount(0);
      await aviso.getByRole('button', { name: 'Ler' }).click();
      await expect(aviso.getByText('Feira com horário especial.')).toBeVisible();
      await expect(aviso.getByRole('button', { name: 'Fechar' })).toHaveAttribute('aria-expanded', 'true');

      // A API pública não contém o título do interno.
      const resposta = await request.get('/api/v1/public/comunicados');
      expect(resposta.status()).toBe(200);
      const corpo = JSON.stringify(await resposta.json());
      expect(corpo).toContain(publico);
      expect(corpo).not.toContain(interno);
      expect(corpo).not.toContain('"visibilidade"');

      // Retirado, o aviso some na hora no servidor. Quem já tinha a resposta guardada pelo navegador pode vê-la por
      // até 60 s (Cache-Control, plano S8 R-1); um visitante novo (sem cópia guardada) já não o vê.
      await retirarComunicado(request, idPublico);
      const novoVisitante = await browser.newContext({ baseURL: page.url().replace(/\/$/, '') });
      const aba = await novoVisitante.newPage();
      await aba.goto('/');
      await expect(aba.getByRole('heading', { name: 'Feira', level: 1 })).toBeVisible();
      await expect(aba.getByText(publico)).toHaveCount(0);
      await novoVisitante.close();
    } finally {
      await retirarComunicado(request, idPublico);
      await retirarComunicado(request, idInterno);
    }
  });

  test('texto com HTML aparece como texto na vitrine', async ({ page, request }) => {
    const titulo = novoTitulo('Html');
    const id = await publicarComunicado(request, titulo, 'PUBLICO', '<b>negrito</b><script>window.__xss = 1</script>');
    try {
      await page.goto('/');
      const aviso = page.getByRole('listitem').filter({ hasText: titulo });
      await aviso.getByRole('button', { name: 'Ler' }).click();
      await expect(aviso.getByText('<b>negrito</b><script>window.__xss = 1</script>')).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    } finally {
      await retirarComunicado(request, id);
    }
  });
});
