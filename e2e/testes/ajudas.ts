import { APIRequestContext, Page, expect } from '@playwright/test';
import { randomInt } from 'node:crypto';

export const URL_BASE = process.env['E2E_URL'] ?? 'http://localhost:8090';

/** Conta inicial da Diretoria. Os padrões são os de e2e/.env.e2e (valores só de teste). */
export const DIRETORIA = {
  email: process.env['E2E_DIRETORIA_EMAIL'] ?? 'diretoria@e2e.local',
  senha: process.env['E2E_DIRETORIA_SENHA'] ?? 'senha-e2e-diretoria',
};

/** PINs que passam na política (sem sequência, sem repetição). */
export const PIN_INICIAL = '583920';
export const PIN_NOVO = '740318';
export const PIN_ERRADO = '916284';

export interface Telefone {
  /** Como o servidor guarda: +5561987654321 */
  e164: string;
  /** Só os 11 dígitos nacionais: 61987654321 */
  digitos: string;
  /** Como a tela mostra: (61) 98765-4321 */
  mascarado: string;
}

/** Celular do DF aleatório, para cada teste ter o seu associado (o bloqueio por conta não vaza entre testes). */
export function novoTelefone(): Telefone {
  const assinante = String(randomInt(0, 100_000_000)).padStart(8, '0');
  const digitos = `619${assinante}`;
  return {
    e164: `+55${digitos}`,
    digitos,
    mascarado: `(61) 9${assinante.slice(0, 4)}-${assinante.slice(4)}`,
  };
}

export function novoNome(prefixo = 'Feirante'): string {
  return `${prefixo} E2E ${randomInt(0, 1_000_000)}`;
}

export async function tokenDaDiretoria(api: APIRequestContext): Promise<string> {
  const r = await api.post('/api/v1/auth/diretoria/login', {
    data: { email: DIRETORIA.email, senha: DIRETORIA.senha },
  });
  expect(r.status(), 'login da Diretoria pela API').toBe(200);
  return ((await r.json()) as { accessToken: string }).accessToken;
}

export interface AssociadoDeTeste {
  id: number;
  nome: string;
  telefone: Telefone;
  pin: string;
}

/** Cadastra um associado direto pela API (atalho para testes que começam no feirante). */
export async function criarAssociado(api: APIRequestContext, pin = PIN_INICIAL): Promise<AssociadoDeTeste> {
  const token = await tokenDaDiretoria(api);
  const nome = novoNome();
  const telefone = novoTelefone();
  const r = await api.post('/api/v1/admin/associados', {
    headers: { Authorization: `Bearer ${token}` },
    data: { nome, telefone: telefone.e164, pinInicial: pin },
  });
  expect(r.status(), 'cadastro do associado pela API').toBe(201);
  const { id } = (await r.json()) as { id: number };
  return { id, nome, telefone, pin };
}

/** Preenche o login do feirante como a pessoa faz: rótulo visível, teclado e botão "Entrar". */
export async function entrarComoFeirante(page: Page, telefone: string, pin: string): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('Telefone').fill(telefone);
  await page.getByLabel('PIN', { exact: true }).fill(pin);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

export async function entrarComoDiretoria(page: Page): Promise<void> {
  await page.goto('/diretoria/entrar');
  await page.getByLabel('E-mail').fill(DIRETORIA.email);
  await page.getByLabel('Senha').fill(DIRETORIA.senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/diretoria\/associados$/);
}

export async function trocarPin(page: Page, atual: string, novo: string, repeticao = novo): Promise<void> {
  await page.getByLabel('PIN atual').fill(atual);
  await page.getByLabel('Novo PIN', { exact: true }).fill(novo);
  await page.getByLabel('Repita o novo PIN').fill(repeticao);
  await page.getByRole('button', { name: 'Trocar PIN' }).click();
}

/**
 * A tela cabe na largura do aparelho (sem rolagem para o lado). No celular emulado, um conteúdo mais
 * largo que 360 px alarga a página inteira e desloca os toques, então isso é checado à parte.
 */
export async function semRolagemLateral(page: Page): Promise<void> {
  const largura = page.viewportSize()?.width ?? 0;
  const conteudo = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(conteudo, `a tela ${new URL(page.url()).pathname} cabe em ${largura} px de largura`).toBeLessThanOrEqual(
    largura,
  );
}
