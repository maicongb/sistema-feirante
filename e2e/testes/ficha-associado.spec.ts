import { Page, expect, test } from '@playwright/test';
import {
  criarAssociado,
  criarAssociadoComPinTrocado,
  criarBox,
  criarSetor,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoNome,
  novoTelefone,
  semRolagemLateral,
  vincularBox,
} from './ajudas';

async function abrirFicha(page: Page, id: number, nome: string): Promise<void> {
  await page.goto(`/diretoria/associados/${id}`);
  await expect(page.getByRole('heading', { name: nome, level: 1 })).toBeVisible();
}

function historico(page: Page) {
  return page.getByRole('region', { name: 'Histórico de status' }).getByRole('listitem');
}

test.describe('Ficha do associado (US-02, US-09)', () => {
  test('abre a ficha pela lista, edita nome e telefone, e o feirante passa a entrar pelo telefone novo', async ({
    page,
    request,
  }) => {
    // A lista é ordenada por nome: com "Aaa" o associado fica na primeira página.
    const associado = await criarAssociadoComPinTrocado(request);
    const nomeNaLista = `Aaa ${novoNome('Ficha')}`;
    const novoNomeDoAssociado = novoNome('Editado');
    const telefoneNovo = novoTelefone();

    await entrarComoDiretoria(page);
    await abrirFicha(page, associado.id, associado.nome);
    await page.getByLabel('Nome').fill(nomeNaLista);
    await page.getByRole('button', { name: 'Salvar dados' }).click();
    await expect(page.getByText('Dados salvos.')).toBeVisible();

    await page.getByRole('link', { name: 'Voltar para associados' }).click();
    await expect(page).toHaveURL(/\/diretoria\/associados$/);
    await page.getByRole('link', { name: nomeNaLista, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/diretoria/associados/${associado.id}$`));
    await expect(page.getByRole('heading', { name: nomeNaLista, level: 1 })).toBeVisible();
    await expect(page.getByLabel('Telefone')).toHaveValue(associado.telefone.mascarado);
    await semRolagemLateral(page);

    await page.getByLabel('Nome').fill(novoNomeDoAssociado);
    await page.getByLabel('Telefone').fill(telefoneNovo.digitos);
    await expect(page.getByLabel('Telefone')).toHaveValue(telefoneNovo.mascarado);
    await page.getByRole('button', { name: 'Salvar dados' }).click();
    await expect(page.getByText('Dados salvos.')).toBeVisible();
    await expect(page.getByRole('heading', { name: novoNomeDoAssociado, level: 1 })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Nome')).toHaveValue(novoNomeDoAssociado);
    await expect(page.getByLabel('Telefone')).toHaveValue(telefoneNovo.mascarado);

    // O telefone é o login: o antigo não entra mais, o novo entra com o mesmo PIN.
    await page.getByRole('button', { name: 'Sair' }).click();
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page.getByText('Telefone ou PIN inválidos')).toBeVisible();
    await entrarComoFeirante(page, telefoneNovo.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await expect(page.getByText(novoNomeDoAssociado, { exact: true })).toBeVisible();
    await expect(page.getByText(telefoneNovo.mascarado, { exact: true })).toBeVisible();
  });

  test('recusa telefone de outro associado e nome vazio na edição', async ({ page, request }) => {
    const associado = await criarAssociado(request);
    const outro = await criarAssociado(request);

    await entrarComoDiretoria(page);
    await abrirFicha(page, associado.id, associado.nome);

    await page.getByLabel('Telefone').fill(outro.telefone.digitos);
    await page.getByRole('button', { name: 'Salvar dados' }).click();
    await expect(page.getByText('Telefone já cadastrado.')).toBeVisible();

    await page.getByLabel('Nome').fill('');
    await page.getByLabel('Telefone').fill(associado.telefone.digitos);
    await page.getByRole('button', { name: 'Salvar dados' }).click();
    await expect(page.getByText('Informe o nome.')).toBeVisible();
    await expect(page.getByLabel('Nome')).toBeFocused();

    await page.reload();
    await expect(page.getByLabel('Nome')).toHaveValue(associado.nome);
    await expect(page.getByLabel('Telefone')).toHaveValue(associado.telefone.mascarado);
  });

  test('suspende e reativa com motivo, e o histórico grava de qual para qual, do mais novo ao mais antigo (critério 1)', async ({
    page,
    request,
  }) => {
    const associado = await criarAssociado(request);

    await entrarComoDiretoria(page);
    await abrirFicha(page, associado.id, associado.nome);
    const badge = page.locator('app-badge-status');
    await expect(badge).toHaveText('ATIVO');
    await expect(page.getByText('Nenhuma mudança de status registrada.')).toBeVisible();

    await page.getByRole('button', { name: 'Suspender associado' }).click();
    const suspender = page.getByRole('dialog', { name: `Suspender ${associado.nome}?` });
    await expect(suspender).toBeVisible();
    await suspender.getByLabel('Motivo (opcional)').fill('Mensalidade de novembro em aberto');
    await semRolagemLateral(page);
    await suspender.getByRole('button', { name: 'Suspender', exact: true }).click();
    await expect(suspender).toBeHidden();
    await expect(page.getByText('Associado suspenso.')).toBeVisible();
    await expect(badge).toHaveText('SUSPENSO');
    await expect(badge).toHaveAttribute('data-status', 'suspenso');
    await expect(historico(page)).toHaveCount(1);
    await expect(historico(page).first()).toContainText('De ATIVO para SUSPENSO, por Diretoria');
    await expect(historico(page).first()).toContainText('Motivo: Mensalidade de novembro em aberto');

    // Cancelar não muda nada.
    await page.getByRole('button', { name: 'Reativar associado' }).click();
    const reativar = page.getByRole('dialog', { name: `Reativar ${associado.nome}?` });
    await reativar.getByRole('button', { name: 'Cancelar' }).click();
    await expect(reativar).toBeHidden();
    await expect(badge).toHaveText('SUSPENSO');

    // Reativar sem motivo devolve a ativo.
    await page.getByRole('button', { name: 'Reativar associado' }).click();
    await reativar.getByRole('button', { name: 'Reativar', exact: true }).click();
    await expect(page.getByText('Associado reativado.')).toBeVisible();
    await expect(badge).toHaveText('ATIVO');
    await expect(historico(page)).toHaveCount(2);
    await expect(historico(page).nth(0)).toContainText('De SUSPENSO para ATIVO, por Diretoria');
    await expect(historico(page).nth(0)).not.toContainText('Motivo:');
    await expect(historico(page).nth(1)).toContainText('De ATIVO para SUSPENSO, por Diretoria');

    // O histórico é do servidor: recarregar mostra o mesmo.
    await page.reload();
    await expect(historico(page)).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Suspender associado' })).toBeVisible();
  });

  test('vincula dois boxes, avisa quando o box já foi vinculado a outro e desvincula (critérios 2 e 3)', async ({
    page,
    request,
  }) => {
    const associado = await criarAssociado(request);
    const outro = await criarAssociado(request);
    const setor = await criarSetor(request);
    const [box1, box2, box3] = [
      await criarBox(request, setor),
      await criarBox(request, setor),
      await criarBox(request, setor),
    ];
    const rotulo = (n: string) => `Box ${n} · ${setor.nome} · ${setor.local}`;

    await entrarComoDiretoria(page);
    await abrirFicha(page, associado.id, associado.nome);
    const boxes = page.getByRole('region', { name: 'Boxes' });
    await expect(boxes.getByText('Nenhum box vinculado.')).toBeVisible();

    // Sem escolher, a tela pede o box.
    await boxes.getByRole('button', { name: 'Vincular box', exact: true }).click();
    await expect(boxes.getByText('Escolha o box.')).toBeVisible();

    for (const box of [box1, box2]) {
      await boxes.getByLabel('Box livre').selectOption({ label: rotulo(box.numero) });
      await boxes.getByRole('button', { name: 'Vincular box', exact: true }).click();
      await expect(page.getByText(`Box ${box.numero} vinculado.`)).toBeVisible();
    }
    const vinculados = boxes.getByRole('listitem');
    await expect(vinculados).toHaveCount(2);
    await expect(vinculados.filter({ hasText: `Box ${box1.numero}` })).toContainText(`· ${setor.nome}`);
    await expect(vinculados.filter({ hasText: `Box ${box2.numero}` })).toContainText(`· ${setor.nome}`);
    await expect(vinculados.first()).toContainText(/desde \d{2}\/\d{2}\/\d{4}/);
    // Box vinculado sai da lista de livres.
    await expect(boxes.getByLabel('Box livre').locator('option', { hasText: rotulo(box1.numero) })).toHaveCount(0);
    await semRolagemLateral(page);

    // Enquanto a ficha está aberta, outra pessoa da Diretoria vincula o box 3 a outro associado.
    await vincularBox(request, box3, outro.id);
    await boxes.getByLabel('Box livre').selectOption({ label: rotulo(box3.numero) });
    await boxes.getByRole('button', { name: 'Vincular box', exact: true }).click();
    await expect(
      boxes.getByText(
        `O box ${box3.numero} já está vinculado a ${outro.nome}. Desvincule o box antes de vincular de novo.`,
      ),
    ).toBeVisible();
    await expect(vinculados).toHaveCount(2);
    await expect(boxes.getByLabel('Box livre').locator('option', { hasText: rotulo(box3.numero) })).toHaveCount(0);

    // A tela de setores mostra o titular com link para a ficha.
    await page.goto('/diretoria/setores');
    const itemBox1 = page.getByRole('listitem').filter({ hasText: `Box ${box1.numero}` });
    await expect(itemBox1.getByRole('link', { name: associado.nome })).toBeVisible();
    await itemBox1.getByRole('link', { name: associado.nome }).click();
    await expect(page.getByRole('heading', { name: associado.nome, level: 1 })).toBeVisible();

    await boxes.getByRole('button', { name: `Desvincular box ${box1.numero}` }).click();
    const dialogo = page.getByRole('dialog', { name: `Desvincular o box ${box1.numero}?` });
    await dialogo.getByRole('button', { name: 'Desvincular', exact: true }).click();
    await expect(dialogo).toBeHidden();
    await expect(page.getByText(`Box ${box1.numero} desvinculado.`)).toBeVisible();
    await expect(vinculados).toHaveCount(1);
    await expect(vinculados.first()).toContainText(`Box ${box2.numero}`);
    // O box desvinculado volta a ficar livre.
    await expect(boxes.getByLabel('Box livre').locator('option', { hasText: rotulo(box1.numero) })).toHaveCount(1);
  });

  test('associado inexistente mostra aviso', async ({ page }) => {
    await entrarComoDiretoria(page);
    await page.goto('/diretoria/associados/999999999');
    await expect(page.getByText('Associado não encontrado.')).toBeVisible();
  });
});
