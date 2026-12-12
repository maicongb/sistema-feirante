import { Browser, Page, expect, test } from '@playwright/test';
import {
  SENHA_DE_CONTA,
  URL_BASE,
  criarContaDaDiretoria,
  entrarComConta,
  entrarComoDiretoria,
  novoEmailDaDiretoria,
  novoNome,
  semRolagemLateral,
  trocarSenha,
} from './ajudas';

/**
 * F2-S1 (US-41), critérios 21 a 23. A conta inicial só cria, desativa e reativa contas de teste; a senha dela
 * nunca muda e ela nunca é desativada, porque os outros E2E entram com ela (seção 9.1 do documento da fatia).
 */

/** "Noutra aba": outro contexto do navegador, com o próprio armazenamento, como outro aparelho. */
async function outraPessoa(browser: Browser, page: Page): Promise<Page> {
  const contexto = await browser.newContext({
    baseURL: URL_BASE,
    viewport: page.viewportSize(),
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
  });
  return contexto.newPage();
}

function linhaDaConta(page: Page, email: string) {
  return page.getByRole('listitem').filter({ hasText: email });
}

test.describe('Contas da Diretoria (F2-S1, US-41)', () => {
  test('conta nova: senha gerada, troca obrigatória no primeiro acesso, e a senha gerada deixa de valer', async ({
    page,
    browser,
  }) => {
    const nome = novoNome('Diretoria');
    const email = novoEmailDaDiretoria();

    await entrarComoDiretoria(page);
    await page.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Contas' }).click();
    await expect(page.getByRole('heading', { name: 'Contas da Diretoria' })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole('link', { name: 'Nova conta' }).click();
    await expect(page.getByRole('heading', { name: 'Nova conta da Diretoria' })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByLabel('Nome').fill(nome);
    await page.getByLabel('E-mail').fill(email);
    await expect(page.getByRole('button', { name: 'Gerar senha' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Criar conta' }).click();

    await expect(page).toHaveURL(/\/diretoria\/contas\/senha-gerada$/);
    await expect(page.getByRole('heading', { name: 'Conta criada' })).toBeVisible();
    await expect(page.getByText('Passe esta senha pessoalmente.', { exact: false })).toBeVisible();
    const gerada = (await page.getByLabel('Senha gerada').innerText()).trim();
    expect(gerada).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    await semRolagemLateral(page);

    // Recarregar não mostra a senha de novo.
    await page.reload();
    await expect(page).toHaveURL(/\/diretoria\/contas$/);
    await expect(page.getByText(gerada, { exact: true })).toHaveCount(0);
    await expect(linhaDaConta(page, email).getByText('Troca de senha pendente')).toBeVisible();

    // A pessoa nova entra noutro aparelho e cai em "Minha conta", sem menu.
    const b = await outraPessoa(browser, page);
    await entrarComConta(b, email, gerada);
    await expect(b).toHaveURL(/\/diretoria\/minha-conta$/);
    await expect(b.getByText('Antes de continuar, troque a senha que você recebeu.')).toBeVisible();
    await expect(b.getByRole('navigation', { name: 'Diretoria' })).toHaveCount(0);
    await semRolagemLateral(b);

    await trocarSenha(b, gerada, SENHA_DE_CONTA);
    await expect(b).toHaveURL(/\/diretoria\/associados$/);
    await expect(b.getByText('Senha trocada.')).toBeVisible();
    await expect(b.getByRole('navigation', { name: 'Diretoria' })).toBeVisible();

    // Sai e entra com a senha nova; a gerada não entra mais.
    await b.getByRole('button', { name: 'Sair' }).click();
    await entrarComConta(b, email, gerada);
    await expect(b.getByText('E-mail ou senha inválidos')).toBeVisible();
    await entrarComConta(b, email, SENHA_DE_CONTA);
    await expect(b).toHaveURL(/\/diretoria\/associados$/);
    await b.context().close();
  });

  test('desativar derruba a sessão aberta da pessoa; reativar devolve o acesso com a mesma senha', async ({
    page,
    browser,
    request,
  }) => {
    const conta = await criarContaDaDiretoria(request);

    const b = await outraPessoa(browser, page);
    await entrarComConta(b, conta.email, conta.senha);
    await expect(b).toHaveURL(/\/diretoria\/associados$/);

    await entrarComoDiretoria(page);
    await page.goto('/diretoria/contas');
    const linha = linhaDaConta(page, conta.email);
    await linha.getByRole('button', { name: /^Desativar/ }).click();
    const dialogo = page.getByRole('dialog', { name: `Desativar a conta de ${conta.nome}?` });
    await expect(dialogo).toContainText(
      `${conta.nome} perde o acesso agora, inclusive se estiver usando o sistema. Você pode reativar depois.`,
    );
    await dialogo.getByRole('button', { name: 'Desativar conta' }).click();
    await expect(page.getByText(`Conta de ${conta.nome} desativada.`)).toBeVisible();
    await expect(linha.getByText('Desativada')).toBeVisible();

    // A aba da pessoa desativada volta para a entrada na próxima navegação.
    await b.getByRole('navigation', { name: 'Diretoria' }).getByRole('link', { name: 'Setores e boxes' }).click();
    await expect(b).toHaveURL(/\/diretoria\/entrar$/);
    await expect(b.getByText('Sua sessão acabou. Entre de novo.')).toBeVisible();
    await entrarComConta(b, conta.email, conta.senha);
    await expect(b.getByText('E-mail ou senha inválidos')).toBeVisible();

    // Reativar não pede confirmação e a senha continua a mesma.
    await linha.getByRole('button', { name: /^Reativar/ }).click();
    await expect(page.getByText(`Conta de ${conta.nome} reativada. A senha continua a mesma.`)).toBeVisible();
    await entrarComConta(b, conta.email, conta.senha);
    await expect(b).toHaveURL(/\/diretoria\/associados$/);
    await b.context().close();
  });

  test('trocar a própria senha em "Minha conta" (numa conta de teste, nunca na inicial)', async ({ page, request }) => {
    const conta = await criarContaDaDiretoria(request);
    const nova = 'outra frase para a feira';

    await entrarComConta(page, conta.email, conta.senha);
    await expect(page).toHaveURL(/\/diretoria\/associados$/);
    await page.getByRole('link', { name: 'Minha conta' }).click();
    await expect(page.getByRole('heading', { name: 'Minha conta' })).toBeVisible();
    await expect(page.getByText('Pelo menos 10 caracteres. Uma frase curta é uma boa senha.')).toBeVisible();
    await semRolagemLateral(page);

    // Confirmação diferente é barrada na tela, sem chamar o servidor.
    await page.getByLabel('Senha atual').fill(conta.senha);
    await page.getByLabel('Senha nova', { exact: true }).fill(nova);
    await page.getByLabel('Repita a senha nova').fill('outra coisa qualquer');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await expect(page.getByText('As duas senhas novas precisam ser iguais.')).toBeVisible();

    await trocarSenha(page, conta.senha, nova);
    await expect(page.getByText('Senha trocada.')).toBeVisible();
    await expect(page).toHaveURL(/\/diretoria\/minha-conta$/);

    await page.getByRole('button', { name: 'Sair' }).click();
    await entrarComConta(page, conta.email, conta.senha);
    await expect(page.getByText('E-mail ou senha inválidos')).toBeVisible();
    await entrarComConta(page, conta.email, nova);
    await expect(page).toHaveURL(/\/diretoria\/associados$/);
  });

  test('com a troca pendente, nenhuma outra tela abre; depois de recarregar, a troca pede para entrar de novo', async ({
    page,
    request,
  }) => {
    const conta = await criarContaDaDiretoria(request, false);
    await entrarComConta(page, conta.email, conta.senha);
    await expect(page).toHaveURL(/\/diretoria\/minha-conta$/);

    // Mesmo digitando o endereço, as outras telas não abrem antes da troca.
    await page.goto('/diretoria/contas');
    await expect(page).toHaveURL(/\/diretoria\/minha-conta$/);
    await expect(page.getByText('Antes de continuar, troque a senha que você recebeu.')).toBeVisible();

    // A página foi recarregada: o e-mail digitado na entrada não está mais na memória (nunca é guardado).
    await trocarSenha(page, conta.senha, SENHA_DE_CONTA);
    await expect(page).toHaveURL(/\/diretoria\/entrar$/);
    await expect(page.getByText('Senha trocada. Entre com a senha nova.')).toBeVisible();
    await entrarComConta(page, conta.email, SENHA_DE_CONTA);
    await expect(page).toHaveURL(/\/diretoria\/associados$/);
  });
});
