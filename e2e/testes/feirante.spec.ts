import { expect, test } from '@playwright/test';
import {
  PIN_ERRADO,
  PIN_NOVO,
  criarAssociado,
  entrarComoFeirante,
  novoTelefone,
  semRolagemLateral,
  trocarPin,
} from './ajudas';

test.describe('Feirante: login, troca de PIN e carteirinha (US-03, US-04, US-06)', () => {
  test('primeiro acesso: entra com telefone mascarado, troca o PIN e vê a carteirinha sem rolagem', async ({
    page,
    request,
  }) => {
    const associado = await criarAssociado(request);

    await page.goto('/entrar');
    await semRolagemLateral(page);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/trocar-pin$/);
    await expect(page.getByRole('heading', { name: 'Troque seu PIN' })).toBeVisible();
    await semRolagemLateral(page);

    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);

    // Critério 10: nome, telefone e status em texto e cor.
    await expect(page.getByRole('heading', { name: 'Carteirinha' })).toBeVisible();
    await expect(page.getByText(associado.nome, { exact: true })).toBeVisible();
    await expect(page.getByText(associado.telefone.mascarado, { exact: true })).toBeVisible();
    const badge = page.locator('app-badge-status');
    await expect(badge).toHaveText('ATIVO');
    await expect(badge).toHaveAttribute('data-status', 'ativo');
    await expect(page.getByText('Boxes: nenhum box vinculado')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();

    const rolagem = await page.evaluate(() => ({
      conteudo: document.documentElement.scrollHeight,
      janela: window.innerHeight,
    }));
    expect(rolagem.conteudo, 'a carteirinha cabe na tela sem rolar').toBeLessThanOrEqual(rolagem.janela);
    await semRolagemLateral(page);
  });

  test('depois da troca, o PIN antigo não entra mais e o novo entra (telefone sem máscara)', async ({
    page,
    request,
  }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.digitos, associado.pin);
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/entrar$/);

    await entrarComoFeirante(page, associado.telefone.digitos, associado.pin);
    await expect(page.getByText('Telefone ou PIN inválidos')).toBeVisible();
    await expect(page).toHaveURL(/\/entrar$/);

    // Telefone colado no formato +55: o app normaliza. Sem troca pendente, vai direto à carteirinha.
    await entrarComoFeirante(page, associado.telefone.e164, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await expect(page.getByText(associado.nome, { exact: true })).toBeVisible();
  });

  test('erro de login não diz qual campo errou e 5 erros bloqueiam a conta por 15 minutos', async ({
    page,
    request,
  }) => {
    // Telefone que não existe: mesma mensagem de PIN errado.
    await entrarComoFeirante(page, novoTelefone().mascarado, PIN_ERRADO);
    await expect(page.getByText('Telefone ou PIN inválidos')).toBeVisible();

    const associado = await criarAssociado(request);
    for (let tentativa = 1; tentativa <= 5; tentativa++) {
      await entrarComoFeirante(page, associado.telefone.mascarado, PIN_ERRADO);
      await expect(page.getByText('Telefone ou PIN inválidos')).toBeVisible();
    }

    // Na 6ª tentativa deste aparelho, mesmo com o PIN certo, o login fica bloqueado por 15 minutos (SEG-05: o bloqueio é por telefone e IP).
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page.getByText('Muitas tentativas. Tente de novo em 15 minutos.')).toBeVisible();
    await expect(page).toHaveURL(/\/entrar$/);
  });

  test('troca obrigatória: nenhuma tela abre antes, PIN fraco e PINs diferentes são recusados', async ({
    page,
    request,
  }) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/trocar-pin$/);

    // Abrir a carteirinha pelo endereço (recarrega a página) volta para a troca.
    await page.goto('/carteirinha');
    await expect(page).toHaveURL(/\/trocar-pin$/);

    await trocarPin(page, associado.pin, '111111');
    await expect(page.getByText('PIN muito fácil. Não use 123456 nem números repetidos.')).toBeVisible();

    await trocarPin(page, associado.pin, PIN_NOVO, '740319');
    await expect(page.getByText('Os dois PINs novos precisam ser iguais.')).toBeVisible();
    await expect(page).toHaveURL(/\/trocar-pin$/);

    // Depois de recarregar, o app não guarda o telefone para o login silencioso:
    // a troca funciona e ele pede para entrar com o PIN novo.
    await trocarPin(page, associado.pin, PIN_NOVO);
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByText('PIN trocado. Entre com o novo PIN.')).toBeVisible();
    await entrarComoFeirante(page, associado.telefone.mascarado, PIN_NOVO);
    await expect(page).toHaveURL(/\/carteirinha$/);
  });
});
