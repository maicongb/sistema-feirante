import { Page, expect, test } from '@playwright/test';
import {
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  novoNomeDeSetor,
  novoNumeroDeBox,
  semRolagemLateral,
} from './ajudas';

/** Item da lista de boxes. Os números têm 6 dígitos, então "Box N" acha só o box do teste. */
function itemDoBox(page: Page, numero: string) {
  return page.getByRole('listitem').filter({ hasText: `Box ${numero}` });
}

/** Item da lista de setores (nome e contagem de boxes). */
function itemDoSetor(page: Page, nome: string) {
  return page
    .getByRole('region', { name: 'Setores' })
    .getByRole('listitem')
    .filter({ has: page.getByText(nome, { exact: true }) });
}

async function adicionarBox(page: Page, numero: string, setor: string): Promise<void> {
  await page.getByLabel('Número do novo box').fill(numero);
  await page.getByLabel('Setor do box').selectOption({ label: setor });
  await page.getByRole('button', { name: 'Adicionar box' }).click();
  await expect(page.getByText(`Box ${numero} adicionado.`)).toBeVisible();
}

test.describe('Setores e boxes (US-08)', () => {
  test('pelo menu, cadastra setor e boxes, lista os boxes do setor como livres e renomeia o setor', async ({
    page,
  }) => {
    const setor = novoNomeDeSetor('Hortifrúti');
    const renomeado = novoNomeDeSetor('Frutas');
    const [box1, box2] = [novoNumeroDeBox(), novoNumeroDeBox()];

    await entrarComoDiretoria(page);
    await page.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Setores e boxes' }).click();
    await expect(page).toHaveURL(/\/diretoria\/setores$/);
    await expect(page.getByRole('heading', { name: 'Setores e boxes', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Setores e boxes' })).toHaveAttribute('aria-current', 'page');

    await page.getByLabel('Nome do novo setor').fill(setor);
    await page.getByRole('button', { name: 'Adicionar setor' }).click();
    await expect(page.getByText(`Setor ${setor} adicionado.`)).toBeVisible();
    await expect(itemDoSetor(page, setor)).toContainText('0 boxes');

    await adicionarBox(page, box1, setor);
    await adicionarBox(page, box2, setor);
    await expect(itemDoSetor(page, setor)).toContainText('2 boxes');

    // Os boxes aparecem sob o nome do setor, sem titular.
    await expect(page.getByRole('heading', { name: setor, level: 3 })).toBeVisible();
    await expect(itemDoBox(page, box1)).toContainText('Livre');
    await expect(itemDoBox(page, box2)).toContainText('Livre');
    await semRolagemLateral(page);

    await itemDoSetor(page, setor)
      .getByRole('button', { name: `Renomear setor ${setor}` })
      .click();
    await page.getByLabel('Novo nome do setor').fill(renomeado);
    await page.getByRole('button', { name: 'Salvar nome' }).click();
    await expect(page.getByText('Setor renomeado.')).toBeVisible();
    await expect(itemDoSetor(page, renomeado)).toContainText('2 boxes');
    await expect(page.getByRole('heading', { name: renomeado, level: 3 })).toBeVisible();
    await expect(page.getByText(setor, { exact: true })).toHaveCount(0);

    // Recarregar mostra o que ficou gravado.
    await page.reload();
    await expect(itemDoBox(page, box1)).toBeVisible();
    await expect(page.getByRole('heading', { name: renomeado, level: 3 })).toBeVisible();
  });

  test('recusa número de box repetido e nome de setor repetido, sem diferença de maiúsculas (critério 2)', async ({
    page,
    request,
  }) => {
    const setor = await criarSetor(request);
    const box = await criarBox(request, setor);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/setores');

    await page.getByLabel('Nome do novo setor').fill(setor.nome.toUpperCase());
    await page.getByRole('button', { name: 'Adicionar setor' }).click();
    await expect(page.getByText('Já existe um setor com esse nome neste lugar.')).toBeVisible();
    await expect(page.getByLabel('Nome do novo setor')).toHaveAttribute('aria-invalid', 'true');

    await page.getByLabel('Número do novo box').fill(box.numero);
    await page.getByLabel('Setor do box').selectOption({ label: setor.nome });
    await page.getByRole('button', { name: 'Adicionar box' }).click();
    await expect(page.getByText('Já existe um box com esse número neste lugar.')).toBeVisible();
    await expect(itemDoBox(page, box.numero)).toHaveCount(1);
    await semRolagemLateral(page);

    // Campos vazios param na tela, sem ir ao servidor.
    await page.getByLabel('Número do novo box').fill('');
    await page.getByLabel('Setor do box').selectOption({ label: 'Escolha o setor' });
    await page.getByRole('button', { name: 'Adicionar box' }).click();
    await expect(page.getByText('Informe o número do box.')).toBeVisible();
    await expect(page.getByText('Escolha o setor.')).toBeVisible();
  });

  test('não remove setor com boxes; depois de mudar o box de setor, remove o setor vazio', async ({
    page,
    request,
  }) => {
    const origem = await criarSetor(request, novoNomeDeSetor('Roupas'));
    const destino = await criarSetor(request, novoNomeDeSetor('Utilidades'));
    const box = await criarBox(request, origem);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/setores');

    await itemDoSetor(page, origem.nome)
      .getByRole('button', { name: `Remover setor ${origem.nome}` })
      .click();
    const dialogo = page.getByRole('dialog', { name: `Remover o setor ${origem.nome}?` });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Remover setor' }).click();
    await expect(
      dialogo.getByText('Este setor ainda tem boxes. Mude os boxes de setor antes de remover.'),
    ).toBeVisible();
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toBeHidden();

    // Alterar o box: o formulário passa a editar esse box.
    await itemDoBox(page, box.numero)
      .getByRole('button', { name: `Alterar box ${box.numero}` })
      .click();
    await expect(page.getByLabel(`Número do box ${box.numero}`)).toHaveValue(box.numero);
    await page.getByLabel('Setor do box').selectOption({ label: destino.nome });
    await page.getByRole('button', { name: 'Salvar box' }).click();
    await expect(page.getByText(`Box ${box.numero} salvo.`)).toBeVisible();
    await expect(itemDoSetor(page, origem.nome)).toContainText('0 boxes');
    await expect(itemDoSetor(page, destino.nome)).toContainText('1 box');

    await itemDoSetor(page, origem.nome)
      .getByRole('button', { name: `Remover setor ${origem.nome}` })
      .click();
    await dialogo.getByRole('button', { name: 'Remover setor' }).click();
    await expect(page.getByText(`Setor ${origem.nome} removido.`)).toBeVisible();
    await expect(itemDoSetor(page, origem.nome)).toHaveCount(0);
    await expect(itemDoBox(page, box.numero)).toBeVisible();
  });
});
