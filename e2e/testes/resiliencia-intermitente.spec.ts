import { expect, test } from '@playwright/test';
import { comProduto, criarFeiranteComBanca, entrarComoFeirante, novoNome } from './ajudas';

/**
 * S9 (RNF-RES-05, US-38): o mesmo cenário da camada unitária, agora em navegador real contra a stack Docker.
 * O aparelho perde e recupera a conexão várias vezes enquanto o feirante troca a disponibilidade de produtos;
 * parte das chamadas falha (aborta, 503) e parte é aplicada pelo servidor mas tem a resposta perdida.
 * Meta: todas as trocas chegam ao servidor sem ninguém tocar em nada, no último valor pedido (0 efeito
 * duplicado: a troca é por valor absoluto e o servidor registra o estado, não a quantidade de chamadas).
 *
 * Só no projeto "celular" (o aparelho do feirante) e em série: mexe na rede do contexto inteiro.
 */
test.describe.configure({ mode: 'serial' });

const QUANTIDADE = 12;

test.describe('Rede intermitente (RNF-RES-05)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'celular', 'cenário do aparelho do feirante');
  });

  test(`${QUANTIDADE} trocas com quedas, 503, aborto e resposta perdida: todas chegam, no último valor`, async ({
    page,
    context,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    const nomes = Array.from({ length: QUANTIDADE }, (_, i) => novoNome(`Prod${i}`));
    const feirante = await criarFeiranteComBanca(request, nomes);
    await entrarComoFeirante(page, feirante.telefone.mascarado, feirante.pin);
    await expect(page).toHaveURL(/\/carteirinha$/);
    await page.goto('/produtos');
    await expect(page.getByRole('listitem').filter({ hasText: nomes[0] })).toBeVisible();

    const t0 = Date.now();
    const linha: string[] = [];
    page.on('request', (r) => r.url().includes('/api/') && linha.push(`${Date.now() - t0} > ${r.method()} ${r.url().split('/api/v1/')[1]}`));
    page.on('requestfailed', (r) => r.url().includes('/api/') && linha.push(`${Date.now() - t0} x ${r.url().split('/api/v1/')[1]}`));
    // Falhas por produto: cada um falha na primeira tentativa de uma das 3 formas; as seguintes passam.
    const modos = ['aborta', '503', 'perde-resposta', 'passa'] as const;
    const tentativas = new Map<string, number>();
    const chegadas = new Map<string, number>();
    await page.route('**/api/v1/feirante/produtos/*/disponibilidade', async (route) => {
      const url = route.request().url();
      const n = (tentativas.get(url) ?? 0) + 1;
      tentativas.set(url, n);
      const indice = Number(/produtos\/(\d+)\//.exec(url)?.[1]) % modos.length;
      const modo = n === 1 ? modos[indice] : 'passa';
      if (modo === 'aborta') {
        await route.abort('connectionreset');
      } else if (modo === '503') {
        await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      } else if (modo === 'perde-resposta') {
        const resposta = await route.fetch();
        chegadas.set(url, (chegadas.get(url) ?? 0) + 1);
        void resposta;
        await route.abort('connectionreset');
      } else {
        chegadas.set(url, (chegadas.get(url) ?? 0) + 1);
        await route.continue();
      }
    });

    // Quedas: o aparelho cai, o feirante toca em tudo, a rede volta, cai de novo, volta de vez.
    await context.setOffline(true);
    await expect(page.getByText('Sem conexão. Você vê dados salvos.')).toBeVisible();
    for (const nome of nomes.slice(0, QUANTIDADE / 2)) {
      await page
        .getByRole('listitem')
        .filter({ hasText: nome })
        .getByRole('button', { name: comProduto('Disponível', nome) })
        .click();
    }
    await context.setOffline(false);
    await page.waitForTimeout(1_000);
    await context.setOffline(true);
    for (const nome of nomes.slice(QUANTIDADE / 2)) {
      await page
        .getByRole('listitem')
        .filter({ hasText: nome })
        .getByRole('button', { name: comProduto('Disponível', nome) })
        .click();
    }
    // Muda de ideia sobre um: o último valor pedido é o que vale.
    const volta = nomes[0];
    await page
      .getByRole('listitem')
      .filter({ hasText: volta })
      .getByRole('button', { name: comProduto('Indisponível', volta) })
      .click();
    await context.setOffline(false);

    // Sem tocar em nada: a fila escoa sozinha (escada de espera 5 s, 30 s).
    await expect(page.getByText('Pendente de envio')).toHaveCount(0, { timeout: 150_000 });
    await expect(page.getByText('Falhou')).toHaveCount(0);

    const r = await request.get('/api/v1/feirante/produtos', { headers: { Authorization: `Bearer ${feirante.token}` } });
    const produtos = (await r.json()) as { nome: string; disponivel: boolean }[];
    for (const nome of nomes) {
      const esperado = nome === volta; // só o primeiro voltou a "disponível"
      expect(produtos.find((p) => p.nome === nome)?.disponivel, nome).toBe(esperado);
    }

    const resumo = {
      acoes: nomes.length,
      tentativasPorProduto: [...tentativas.values()],
      chegadasAoServidor: [...chegadas.values()],
      taxaConcluida: 1,
    };
    await testInfo.attach('linha-do-tempo.txt', { body: linha.join('\n'), contentType: 'text/plain' });
    await testInfo.attach('resiliencia.json', { body: JSON.stringify(resumo, null, 2), contentType: 'application/json' });
    // Nenhum produto ficou sem chegar ao servidor.
    expect(chegadas.size).toBeGreaterThanOrEqual(QUANTIDADE - 1);
  });
});
