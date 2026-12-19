import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  abrirFeiraTodoDia,
  criarAssociado,
  criarFeiranteComBanca,
  entrarComoDiretoria,
  entrarComoFeirante,
  reservarPelaApi,
} from './ajudas';

/**
 * S9 (INV-6 e INV-9, RNF-USA): auditoria axe no NAVEGADOR REAL, em todas as rotas do app e nos dois tamanhos de tela.
 * Complementa a auditoria em jsdom (frontend/src/app/acessibilidade.spec.ts), que não calcula cor nem layout:
 * aqui o contraste (WCAG AA) e o alvo de toque contam. Falha com qualquer violação crítica ou séria.
 * O contraste reforçado (AAA, 7:1) é informativo: vai anexado ao relatório, sem reprovar.
 *
 * Rotas conferidas contra frontend/src/app/app.routes.ts. Fora da lista: `/diretoria/associados/pin-gerado` e
 * `/diretoria/contas/senha-gerada` (só existem logo depois de um cadastro, telas cobertas no jsdom e pelos fluxos
 * de cadastro do E2E).
 */
test.use({ bypassCSP: true });

const axeFonte = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const excecoes = (JSON.parse(readFileSync(join(__dirname, 'acessibilidade-excecoes.json'), 'utf8')) as {
  excecoes: { regra: string; rota: string }[];
}).excecoes;

async function auditar(page: Page, rota: string, testInfo: import('@playwright/test').TestInfo): Promise<void> {
  await page.goto(rota);
  // Não dá para esperar a rede ficar parada (networkidle): as telas mantêm um canal ao vivo (SSE) aberto.
  await page.waitForLoadState('load');
  await expect(page.locator('h1').first()).toBeVisible();
  await page.addScriptTag({ content: axeFonte });
  const resultado = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (c: object, o: object) => Promise<{ violations: unknown[] }> } }).axe;
    const aa = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    const aaa = await axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast-enhanced'] } });
    return { aa: aa.violations, aaa: aaa.violations };
  });
  type Violacao = { id: string; impact: string | null; help: string; nodes: { html: string; target: string[] }[] };
  const graves = (resultado.aa as Violacao[]).filter(
    (v) =>
      (v.impact === 'critical' || v.impact === 'serious') &&
      !excecoes.some((e) => e.regra === v.id && e.rota === rota),
  );
  const aaa = resultado.aaa as Violacao[];
  if (aaa.length > 0) {
    await testInfo.attach(`contraste-reforcado ${rota.replace(/\W+/g, '_')}.json`, {
      body: JSON.stringify(aaa.map((v) => ({ regra: v.id, itens: v.nodes.map((n) => n.target.join(' ')) })), null, 2),
      contentType: 'application/json',
    });
  }
  expect(
    graves.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.html.slice(0, 160)).join('\n  ')}`),
    `violações graves em ${rota}`,
  ).toEqual([]);
}

test.describe('Auditoria axe no navegador real', () => {
  test('rotas públicas e login', async ({ page, request }, testInfo) => {
    const feirante = await criarFeiranteComBanca(request);
    for (const rota of ['/', `/bancas/${feirante.bancaId}`, '/entrar', '/diretoria/entrar']) {
      await auditar(page, rota, testInfo);
    }
    await abrirFeiraTodoDia(request);
    await auditar(page, `/bancas/${feirante.bancaId}/reservar`, testInfo);
    const reserva = await reservarPelaApi(request, feirante);
    await auditar(page, `/reserva/${reserva.codigo}`, testInfo); // F2-S9
    await auditar(page, '/minhas-reservas', testInfo); // histórico do cliente, já com a reserva acima
  });

  test('primeiro acesso do feirante: trocar PIN', async ({ page, request }, testInfo) => {
    const associado = await criarAssociado(request);
    await entrarComoFeirante(page, associado.telefone.mascarado, associado.pin);
    await expect(page).toHaveURL(/\/trocar-pin$/);
    await auditar(page, '/trocar-pin', testInfo);
  });

  test('telas do feirante', async ({ page, request }, testInfo) => {
    await abrirFeiraTodoDia(request);
    const feirante = await criarFeiranteComBanca(request);
    const reserva = await reservarPelaApi(request, feirante);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    const rotas = [
      '/carteirinha',
      '/comunicados',
      '/mensalidades',
      '/pendencias',
      '/minha-banca',
      '/minha-banca/cartaz',
      '/reservas',
      `/reservas/${reserva.id}`,
      '/produtos',
      '/produtos/novo',
      `/produtos/${feirante.produtos[0].id}`,
    ];
    for (const rota of rotas) {
      await auditar(page, rota, testInfo);
    }
  });

  test('telas da Diretoria', async ({ page, request }, testInfo) => {
    const associado = await criarAssociado(request);
    const feirante = await criarFeiranteComBanca(request);
    await entrarComoDiretoria(page);
    const rotas = [
      '/diretoria/associados',
      '/diretoria/associados/novo',
      `/diretoria/associados/${associado.id}`,
      '/diretoria/setores',
      '/diretoria/feira',
      // FI-S1: lugares e mudanças por data.
      '/diretoria/lugares',
      '/diretoria/cobranca',
      '/diretoria/cobranca/configuracao',
      '/diretoria/comunicados',
      '/diretoria/categorias',
      // F2-S1: na conta inicial "Minha conta" só é auditada (a senha dela nunca muda nos E2E).
      '/diretoria/minha-conta',
      '/diretoria/contas',
      '/diretoria/contas/nova',
      // F2-S2: o cartaz de uma banca (a lista de todas cresce com os outros testes, que rodam no mesmo banco).
      `/diretoria/cartazes?associado=${feirante.id}`,
    ];
    for (const rota of rotas) {
      await auditar(page, rota, testInfo);
    }
  });
});
