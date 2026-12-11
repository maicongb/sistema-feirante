import { expect, test } from '@playwright/test';
import {
  PIN_NOVO,
  criarAssociado,
  entrarComoDiretoria,
  entrarComoFeirante,
  novoNome,
  novoTelefone,
  semRolagemLateral,
  trocarPin,
} from './ajudas';

test.describe('Diretoria cadastra associado (US-01, US-05)', () => {
  test('jornada da S1: cadastra com PIN gerado, o feirante entra, troca o PIN e abre a carteirinha', async ({
    page,
  }) => {
    const nome = novoNome('Jornada');
    const telefone = novoTelefone();

    await entrarComoDiretoria(page);
    await page.getByRole('link', { name: 'Novo associado' }).first().click();
    await expect(page.getByRole('heading', { name: 'Novo associado' })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByLabel('Nome').fill(nome);
    await page.getByLabel('Telefone').fill(telefone.digitos);
    await expect(page.getByLabel('Telefone')).toHaveValue(telefone.mascarado);
    // "Gerar PIN" já vem escolhido.
    await expect(page.getByRole('button', { name: 'Gerar PIN' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Cadastrar associado' }).click();

    // Tela de PIN gerado (Q-5): o PIN aparece aqui e só aqui.
    await expect(page).toHaveURL(/\/diretoria\/associados\/pin-gerado$/);
    await expect(page.getByRole('heading', { name: 'Associado cadastrado' })).toBeVisible();
    await expect(page.getByText('Este PIN só aparece agora. Anote e entregue ao associado.')).toBeVisible();
    const pinGerado = (await page.getByLabel('PIN gerado').innerText()).trim();
    expect(pinGerado).toMatch(/^\d{6}$/);

    // Critério 3: recarregar a tela não mostra o PIN de novo.
    await page.reload();
    await expect(page).toHaveURL(/\/diretoria\/associados$/);
    await expect(page.getByText(pinGerado, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Associados' })).toBeVisible();
    await semRolagemLateral(page);

    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/diretoria\/entrar$/);

    // O feirante entra com o PIN entregue pela Diretoria e é levado à troca obrigatória (Q-6).
    await entrarComoFeirante(page, telefone.mascarado, pinGerado);
    await expect(page).toHaveURL(/\/trocar-pin$/);
    await trocarPin(page, pinGerado, PIN_NOVO);

    await expect(page).toHaveURL(/\/carteirinha$/);
    await expect(page.getByText(nome, { exact: true })).toBeVisible();
    await expect(page.getByText('ATIVO', { exact: true })).toBeVisible();
  });

  test('recusa telefone já cadastrado e não cria nada', async ({ page, request }) => {
    const existente = await criarAssociado(request);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/associados/novo');
    await page.getByLabel('Nome').fill(novoNome('Duplicado'));
    await page.getByLabel('Telefone').fill(existente.telefone.digitos);
    await page.getByRole('button', { name: 'Cadastrar associado' }).click();

    await expect(page.getByText('Telefone já cadastrado.')).toBeVisible();
    await expect(page).toHaveURL(/\/diretoria\/associados\/novo$/);
  });

  test('recusa PIN inicial fraco (critério 4)', async ({ page }) => {
    await entrarComoDiretoria(page);
    await page.goto('/diretoria/associados/novo');
    await page.getByLabel('Nome').fill(novoNome('PinFraco'));
    await page.getByLabel('Telefone').fill(novoTelefone().digitos);
    await page.getByRole('button', { name: 'Digitar PIN' }).click();
    await page.getByLabel('PIN inicial').fill('123456');
    // Com o campo de PIN aberto, o formulário ainda cabe em 360 px.
    await semRolagemLateral(page);
    await page.getByRole('button', { name: 'Cadastrar associado' }).click();

    await expect(page.getByText('PIN muito fácil. Não use 123456 nem números repetidos.')).toBeVisible();
    await expect(page).toHaveURL(/\/diretoria\/associados\/novo$/);
  });
});
