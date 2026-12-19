import { Browser, BrowserContext, Locator, Page, devices, expect, request, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTA_DA_DIRETORIA, DadosDeExemplo, PIN_DOS_FEIRANTES, criarDadosDeExemplo } from './dados-de-exemplo';

/**
 * Prints dos guias. Cada `print` grava docs/imagens/guias/<nome>.png, e os guias apontam para esses arquivos.
 * Celular: 360 × 640 (o tamanho dos E2E). Computador: 1024 × 768. Os dois com mais pixels por ponto, para o PDF.
 */
const SAIDA = join(__dirname, '..', '..', 'docs', 'imagens', 'guias');
const ARQUIVO_DOS_DADOS = join(__dirname, '.dados-de-exemplo.json');
/** Endereço real da stack (a API dos dados de exemplo usa este). */
const STACK = process.env['E2E_URL'] ?? 'http://localhost:8090';

let dados: DadosDeExemplo;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
  mkdirSync(SAIDA, { recursive: true });
  // Com PULAR_DADOS=1 reaproveita os dados da última execução (para refazer só os prints).
  if (process.env['PULAR_DADOS'] && existsSync(ARQUIVO_DOS_DADOS)) {
    dados = JSON.parse(readFileSync(ARQUIVO_DOS_DADOS, 'utf8')) as DadosDeExemplo;
    return;
  }
  const api = await request.newContext({ baseURL: STACK });
  const desenho = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2 });
  dados = await criarDadosDeExemplo(api, async (valor) => {
    const reais = Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    await desenho.setContent(comprovanteHtml(reais));
    return desenho.screenshot({ type: 'jpeg', quality: 85 });
  });
  await desenho.close();
  await api.dispose();
  writeFileSync(ARQUIVO_DOS_DADOS, JSON.stringify(dados, null, 2));
});

/** Print FICTÍCIO de um Pix, do tamanho de uma tela de celular. */
function comprovanteHtml(valor: string): string {
  const linha = (rotulo: string, texto: string) =>
    `<p style="margin:14px 0 0;color:#666;font-size:13px">${rotulo}</p><p style="margin:2px 0 0;font-size:17px">${texto}</p>`;
  return `<body style="margin:0;font-family:sans-serif;background:#f4f5f7;height:640px">
    <div style="background:#2a6e5a;color:#fff;padding:28px 20px;font-size:22px;font-weight:bold">Banco Exemplo</div>
    <div style="padding:8px 20px">
      <p style="font-size:20px;font-weight:bold;margin:18px 0 4px">Comprovante de Pix</p>
      ${linha('Valor', `<b style="font-size:28px">${valor}</b>`)}
      ${linha('Data', 'Pago hoje às 09:41')}
      ${linha('Para', 'Associacao Feirantes')}
      ${linha('De', 'Maria das Gracas Lima')}
      ${linha('ID da transação', 'E000000000EXEMPLO')}
      <p style="margin-top:28px;background:#fff0c8;color:#8a5a00;padding:12px;border-radius:10px;font-weight:bold;text-align:center">IMAGEM FICTÍCIA PARA O GUIA</p>
    </div></body>`;
}

const comum = {
  locale: 'pt-BR',
  timezoneId: 'America/Sao_Paulo',
  serviceWorkers: 'block' as const,
};

/**
 * Em http://feira.exemplo o navegador não oferece crypto.randomUUID (só em https ou localhost),
 * e a tela de reservar usa. Aqui entra um substituto, só nos prints.
 */
async function comUuid(ctx: BrowserContext): Promise<BrowserContext> {
  await ctx.addInitScript(() => {
    if (!crypto.randomUUID) {
      (crypto as { randomUUID: () => string }).randomUUID = () =>
        '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
          (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16),
        );
    }
  });
  return ctx;
}

async function celular(browser: Browser): Promise<BrowserContext> {
  return comUuid(await browser.newContext({ ...devices['Pixel 5'], viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, ...comum }));
}

async function computador(browser: Browser): Promise<BrowserContext> {
  return comUuid(
    await browser.newContext({ ...devices['Desktop Chrome'], viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, ...comum }),
  );
}

/** Espera a tela assentar (rede parada, fontes e imagens carregadas) antes do print. */
async function assentar(page: Page): Promise<void> {
  // A vitrine e as telas do feirante ficam com uma conexão aberta para as mudanças ao vivo: a rede nunca fica parada.
  await page.waitForLoadState('networkidle', { timeout: 3_000 }).catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images)
        .filter((i) => !i.complete)
        .map(
          (i) =>
            new Promise((ok) => {
              i.addEventListener('load', ok, { once: true });
              setTimeout(ok, 3000);
            }),
        ),
    );
  });
  await page.waitForTimeout(400);
}

/**
 * Print da tela. `altura`: a janela cresce até essa altura (ou até o fim da página, o que vier antes), e a barra fixa
 * de baixo fica no pé da imagem, como no celular. Sem `altura`, só o que cabe na janela.
 */
async function print(page: Page, nome: string, altura?: number): Promise<void> {
  await assentar(page);
  const original = page.viewportSize()!;
  await page.evaluate(() => window.scrollTo(0, 0));
  if (altura) {
    const total = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: original.width, height: Math.max(original.height, Math.min(altura, total)) });
    await assentar(page);
  }
  await page.screenshot({ path: join(SAIDA, `${nome}.png`), animations: 'disabled', caret: 'hide' });
  if (altura) {
    await page.setViewportSize(original);
  }
}

/** Print só de um pedaço da tela (uma seção, um diálogo, um cartão). */
async function printDe(alvo: Locator, nome: string): Promise<void> {
  const page = alvo.page();
  await assentar(page);
  // Se o pedaço for mais alto que a tela, a tela cresce (senão a barra de baixo fica por cima dele).
  const original = page.viewportSize()!;
  const altura = (await alvo.boundingBox())?.height ?? 0;
  if (altura + 120 > original.height) {
    await page.setViewportSize({ width: original.width, height: Math.ceil(altura) + 240 });
  }
  // Pedaço no alto da tela, longe da barra fixa de baixo.
  await alvo.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await assentar(page);
  await alvo.screenshot({ path: join(SAIDA, `${nome}.png`), animations: 'disabled', caret: 'hide' });
  await page.setViewportSize(original);
}

/** A seção da tela pelo título (as telas usam `<section aria-labelledby>` com um `<h2>`). */
function secao(page: Page, titulo: string): Locator {
  return page.locator('section').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) }).first();
}

const semDdi = (e164: string) => e164.replace('+55', '');

async function entrarComoFeirante(page: Page, telefone: string, pin: string): Promise<void> {
  await page.goto('/entrar');
  await page.getByLabel('Telefone').fill(semDdi(telefone));
  await page.getByLabel('PIN', { exact: true }).fill(pin);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test('feirante (celular)', async ({ browser }) => {
  const ctx = await celular(browser);
  const page = await ctx.newPage();

  // Primeiro acesso: entrar e trocar o PIN (o Francisco ainda não trocou; o print é tirado antes de enviar).
  await page.goto('/entrar');
  await page.getByLabel('Telefone').fill(semDdi(dados.francisco.telefone));
  await page.getByLabel('PIN', { exact: true }).fill('583920');
  await print(page, 'feirante-entrar');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/trocar-pin/);
  await page.getByLabel('PIN atual').fill('583920');
  await page.getByLabel('Novo PIN', { exact: true }).fill('740318');
  await page.getByLabel('Repita o novo PIN').fill('740318');
  await print(page, 'feirante-trocar-pin');
  await ctx.clearCookies();
  await page.evaluate(() => localStorage.clear());

  await entrarComoFeirante(page, dados.maria.telefone, PIN_DOS_FEIRANTES);
  await expect(page).toHaveURL(/carteirinha/);
  await print(page, 'feirante-carteirinha', 1000);

  await page.goto('/comunicados');
  await print(page, 'feirante-comunicados');
  for (const titulo of ['Assembleia de janeiro', 'Horário especial de fim de ano']) {
    const cartao = page.locator('article, li, section').filter({ hasText: titulo }).last();
    await cartao.getByRole('button', { name: 'Ler' }).click();
  }
  await page.waitForTimeout(500);

  await page.goto('/minha-banca');
  await print(page, 'feirante-minha-banca', 1100);
  await page.goto('/minha-banca/cartaz');
  await print(page, 'feirante-cartaz', 1000);

  await page.goto('/produtos');
  await print(page, 'feirante-produtos', 900);
  await page.getByRole('link', { name: 'Tomate' }).click();
  await expect(page).toHaveURL(/produtos\/\d+/);
  await print(page, 'feirante-produto', 1100);

  await page.goto('/reservas');
  await print(page, 'feirante-reservas');
  await page.getByText(dados.reservaPendente).click();
  await expect(page).toHaveURL(/reservas\/\d+/);
  await print(page, 'feirante-reserva', 1100);

  await page.goto('/mensalidades');
  await print(page, 'feirante-mensalidades', 1500);
  await page.getByText('Como a conta foi feita').first().click();
  const cobranca = page.locator('li, article').filter({ hasText: `Mensalidade ${dados.mesPassado.slice(5)}/` }).first();
  await printDe(cobranca, 'feirante-mensalidade-conta');

  // Sem conexão: a troca de disponibilidade fica "Pendente de envio" e aparece em Pendências.
  // A tela Pendências é aberta antes, com rede, para o app já ter o código dela quando a rede cair.
  await page.goto('/pendencias');
  await assentar(page);
  await page.getByRole('link', { name: 'Produtos' }).click();
  await assentar(page);
  // Refazendo os prints com os mesmos dados, a laranja pode ter ficado indisponível: volta para disponível com rede.
  const indisponivel = page.getByRole('button', { name: /^Indisponível\s*:\s*Laranja pera$/ });
  if (await indisponivel.isVisible()) {
    await indisponivel.click();
    await expect(page.getByRole('button', { name: /^Disponível\s*:\s*Laranja pera$/ })).toBeVisible();
    await assentar(page);
  }
  await ctx.setOffline(true);
  await page.getByRole('button', { name: /^Disponível\s*:\s*Laranja pera$/ }).click();
  await page.waitForTimeout(800);
  await print(page, 'feirante-sem-conexao');
  await page.getByRole('link', { name: /aguardando/ }).first().click();
  await expect(page).toHaveURL(/pendencias/);
  await print(page, 'feirante-pendencias');
  await ctx.setOffline(false);
  await page.waitForTimeout(3000);
  await ctx.close();
});

test('cliente (celular)', async ({ browser }) => {
  const ctx = await celular(browser);
  const page = await ctx.newPage();
  await page.goto('/');
  await assentar(page);
  // Escolhe a data da próxima quinta: só aparecem as bancas que vão nela.
  await page.getByRole('group', { name: 'Dia da feira' }).getByRole('button', { name: /^Qui / }).first().click();
  await assentar(page);
  // Da escolha da data para baixo: a data marcada e as bancas que vão nela.
  await page.setViewportSize({ width: 360, height: 1000 });
  await assentar(page);
  await page.getByRole('group', { name: 'Dia da feira' }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await page.evaluate(() => window.scrollBy(0, -12));
  await page.screenshot({ path: join(SAIDA, 'cliente-vitrine-por-data.png'), animations: 'disabled' });
  await page.setViewportSize({ width: 360, height: 640 });

  await page.goto(`/bancas/${dados.maria.bancaId}`);
  await print(page, 'cliente-banca', 1300);
  await page.goto(`/bancas/${dados.maria.bancaId}/reservar`);
  await page.getByLabel('Quantidade de Tomate (kg)').fill('1,5');
  await page.getByLabel('Quantidade de Alface crespa (unidades)').fill('2');
  await page.getByLabel('Seu nome').fill('Cliente de Exemplo');
  await page.getByLabel('Seu WhatsApp').fill('(61) 99000-0299');
  await page.getByLabel('Horário de retirada').fill('09:30');
  await page.getByLabel('Horário de retirada').blur();
  await print(page, 'cliente-reservar', 1250);

  await page.goto(`/reserva/${dados.reservaConfirmada}`);
  await print(page, 'cliente-acompanhar-reserva', 1150);

  // Histórico do cliente: as reservas abertas por este celular entram em "Minhas reservas".
  await page.goto(`/reserva/${dados.reservaPendente}`);
  await assentar(page);
  await page.goto('/minhas-reservas');
  await print(page, 'cliente-minhas-reservas', 1300);
  await ctx.close();
});

test('diretoria (computador)', async ({ browser }) => {
  const ctx = await computador(browser);
  const page = await ctx.newPage();

  await page.goto('/diretoria/entrar');
  await page.getByLabel('E-mail').fill(CONTA_DA_DIRETORIA.email);
  await page.getByLabel('Senha', { exact: true }).fill(CONTA_DA_DIRETORIA.senha);
  await print(page, 'diretoria-entrar');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/diretoria\/associados$/);
  await print(page, 'diretoria-associados');

  // Ficha do associado, por partes.
  await page.goto(`/diretoria/associados/${dados.maria.id}`);
  await assentar(page);
  await printDe(secao(page, 'Foto do associado'), 'diretoria-ficha-foto');
  await printDe(secao(page, 'Boxes'), 'diretoria-ficha-boxes');
  await printDe(secao(page, 'Dias na feira'), 'diretoria-ficha-dias');
  await page.evaluate(() => window.scrollTo(0, 0));
  await print(page, 'diretoria-ficha');

  await page.goto('/diretoria/lugares');
  await assentar(page);
  await printDe(secao(page, 'Lugares'), 'diretoria-lugares');
  await printDe(secao(page, 'Mudanças por data'), 'diretoria-mudancas');

  await page.goto('/diretoria/feira');
  await print(page, 'diretoria-dias-de-feira', 1400);

  await page.goto('/diretoria/setores');
  await assentar(page);
  await page.getByLabel('Lugar', { exact: true }).selectOption({ label: 'Estacionamento de Samambaia' });
  await print(page, 'diretoria-setores-e-boxes', 1400);

  await page.goto('/diretoria/categorias');
  await print(page, 'diretoria-categorias', 1100);

  await page.goto('/diretoria/cobranca/configuracao');
  await assentar(page);
  await printDe(secao(page, 'Mensalidade'), 'diretoria-configuracao-mensalidade');
  await printDe(secao(page, 'Pagamento'), 'diretoria-configuracao-pagamento');

  await page.goto('/diretoria/cobranca');
  await print(page, 'diretoria-cobrancas');
  const daMaria = page.locator('li, article').filter({ hasText: 'Maria das Graças Lima' }).filter({ hasText: 'Com comprovante' }).first();
  await daMaria.getByText('Como a conta foi feita').click();
  await printDe(daMaria, 'diretoria-como-a-conta');
  await daMaria.getByRole('button', { name: /Dar baixa/ }).click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await print(page, 'diretoria-dar-baixa', 1300);
  await dialogo.getByRole('button', { name: /Cancelar|Voltar|Fechar/ }).first().click();

  await page.getByRole('button', { name: 'Gerar mensalidades' }).click();
  // O mês atual ainda não terminou: o print mostra o vencimento no mês seguinte e o aviso.
  await page.getByLabel('Mês das mensalidades').selectOption(dados.competenciaAtual);
  await expect(page.getByRole('dialog').getByRole('status').first()).toContainText('vence em');
  await expect(page.getByRole('dialog').getByText('ainda não terminou')).toBeVisible();
  await printDe(page.getByRole('dialog'), 'diretoria-gerar-mensalidades');
  await page.getByRole('dialog').getByRole('button', { name: /Cancelar|Voltar|Fechar/ }).first().click();

  await page.goto('/diretoria/cobranca/resumo');
  await page.getByLabel('Mês', { exact: true }).selectOption(dados.mesPassado);
  await assentar(page);
  await print(page, 'diretoria-resumo-do-mes', 1400);

  await page.goto('/diretoria/comunicados');
  await print(page, 'diretoria-comunicados');
  await page.getByRole('button', { name: 'Ver quem não leu' }).first().click();
  await assentar(page);
  await print(page, 'diretoria-quem-nao-leu', 1100);
  await page.getByRole('button', { name: 'Novo comunicado' }).click();
  await page.getByLabel('Título').fill('Mutirão de limpeza');
  await page.getByLabel('Texto').fill('No sábado, às 8h, mutirão de limpeza no Estacionamento de Samambaia. Contamos com todos!');
  await print(page, 'diretoria-novo-comunicado', 1300);

  await page.goto('/diretoria/contas');
  await print(page, 'diretoria-contas');
  await page.goto('/diretoria/minha-conta');
  await print(page, 'diretoria-minha-conta');
  await page.goto('/diretoria/cartazes');
  await print(page, 'diretoria-cartazes');

  // Por último, porque cria um associado novo: cadastro e PIN gerado.
  await page.goto('/diretoria/associados/novo');
  await page.getByLabel('Nome').fill('Lucas Martins');
  await page.getByLabel('Telefone').fill('(61) 99000-0107');
  await print(page, 'diretoria-novo-associado');
  await page.getByRole('button', { name: 'Cadastrar associado' }).click();
  await expect(page).toHaveURL(/pin-gerado/);
  await print(page, 'diretoria-pin-gerado');
  await ctx.close();
});
