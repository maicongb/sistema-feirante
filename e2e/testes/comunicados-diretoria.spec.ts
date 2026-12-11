import { expect, test } from '@playwright/test';
import { entrarComoDiretoria, idDoComunicado, novoTitulo, retirarComunicado, semRolagemLateral } from './ajudas';

/**
 * S8, US-20: a Diretoria publica, edita e retira comunicados. Os comunicados são globais, então o teste usa
 * títulos únicos, confere por presença e retira o que criou. Roda em série.
 */
test.describe('Comunicados da Diretoria (US-20)', () => {
  test.describe.configure({ mode: 'serial' });

  test('publica um interno e um público, vê os dois na lista, edita um e retira os dois', async ({ page, request }) => {
    const interno = novoTitulo('Interno');
    const publico = novoTitulo('Publico');
    const criados: string[] = [interno, publico];
    try {
      await entrarComoDiretoria(page);
      await page.getByRole('link', { name: 'Comunicados', exact: true }).click();
      await expect(page).toHaveURL(/\/diretoria\/comunicados$/);
      await expect(page.getByRole('heading', { name: 'Comunicados', level: 1 })).toBeVisible();
      await semRolagemLateral(page);

      // Público: o aviso de dado pessoal aparece ao marcar "Todo mundo".
      await page.getByRole('button', { name: 'Novo comunicado' }).click();
      await page.getByLabel('Título').fill(publico);
      await page.getByLabel('Texto').fill('Atenção: feira fechada no feriado.');
      await page.getByLabel('Todo mundo, inclusive sem login').check();
      await expect(page.getByText('Qualquer pessoa vai poder ler. Não escreva telefone, endereço ou outro dado pessoal.')).toBeVisible();
      await page.getByRole('button', { name: 'Publicar' }).click();
      await expect(page.getByText('Comunicado publicado.')).toBeVisible();

      // Interno.
      await page.getByRole('button', { name: 'Novo comunicado' }).click();
      await page.getByLabel('Título').fill(interno);
      await page.getByLabel('Texto').fill('Reunião de associados na sexta.');
      await page.getByLabel('Só associados').check();
      await page.getByRole('button', { name: 'Publicar' }).click();

      const itemInterno = page.getByRole('listitem').filter({ hasText: interno });
      const itemPublico = page.getByRole('listitem').filter({ hasText: publico });
      await expect(itemInterno).toContainText('SÓ ASSOCIADOS');
      await expect(itemInterno).toContainText('VIGENTE');
      await expect(itemInterno).toContainText('Lido por 0 de');
      await expect(itemPublico).toContainText('PÚBLICO');

      // Editar o interno: o título muda e o público continua "Só associados" (sem diálogo).
      const novoNome = `${interno} editado`;
      criados.push(novoNome);
      await itemInterno.getByRole('button', { name: 'Editar' }).click();
      await page.getByLabel('Título').fill(novoNome);
      await page.getByRole('button', { name: 'Salvar' }).click();
      await expect(page.getByText('Comunicado salvo.')).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: novoNome })).toBeVisible();

      // Passar para "Todo mundo" pede confirmação; cancelar não muda nada.
      await page.getByRole('listitem').filter({ hasText: novoNome }).getByRole('button', { name: 'Editar' }).click();
      await page.getByLabel('Todo mundo, inclusive sem login').check();
      await page.getByRole('button', { name: 'Salvar' }).click();
      const dialogo = page.getByRole('dialog');
      await expect(dialogo).toContainText('Este comunicado vai passar a aparecer na vitrine, para qualquer pessoa. Continuar?');
      await dialogo.getByRole('button', { name: 'Cancelar' }).click();
      await page.locator('form').getByRole('button', { name: 'Cancelar' }).click();
      await expect(page.getByRole('listitem').filter({ hasText: novoNome })).toContainText('SÓ ASSOCIADOS');

      // Retirar o público: o diálogo mostra o título e o comunicado some da lista pública na hora.
      await itemPublico.getByRole('button', { name: 'Retirar' }).click();
      await expect(page.getByRole('dialog')).toContainText(`Retirar o comunicado “${publico}”? Ele some agora para todos.`);
      await page.getByRole('dialog').getByRole('button', { name: 'Retirar', exact: true }).click();
      await expect(page.getByText('Comunicado retirado.')).toBeVisible();
      await expect(page.getByRole('listitem').filter({ hasText: publico })).toContainText('RETIRADO');
      const publicos = await request.get('/api/v1/public/comunicados');
      expect(JSON.stringify(await publicos.json())).not.toContain(publico);

      // O filtro "Retirados" mostra o que saiu.
      await page.getByRole('button', { name: 'Retirados' }).click();
      await expect(page.getByRole('listitem').filter({ hasText: publico })).toBeVisible();
    } finally {
      for (const titulo of criados) {
        const id = await idDoComunicado(request, titulo);
        if (id !== null) {
          await retirarComunicado(request, id);
        }
      }
    }
  });

  test('a API recusa o que a tela também recusa e barra o feirante', async ({ request }) => {
    const sem = await request.post('/api/v1/admin/comunicados', { data: { titulo: 'x', texto: 'y', visibilidade: 'INTERNO' } });
    expect(sem.status()).toBe(401);
    expect((await request.get('/api/v1/admin/comunicados')).status()).toBe(401);
  });
});
