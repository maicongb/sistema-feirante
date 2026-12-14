import { APIRequestContext, Page, expect } from '@playwright/test';
import { randomBytes, randomInt } from 'node:crypto';

export const URL_BASE = process.env['E2E_URL'] ?? 'http://localhost:8090';

/** Conta inicial da Diretoria. Os padrões são os de e2e/.env.e2e (valores só de teste). */
const SENHA_INICIAL_DA_DIRETORIA = process.env['E2E_DIRETORIA_SENHA'] ?? 'senha-e2e-diretoria';

/**
 * A conta inicial nasce com a troca de senha obrigatória (SEG-01). `prepararContaDaDiretoria` faz essa troca uma vez
 * por stack; depois dela os testes entram com `senha`, e `senhaInicial` não serve mais.
 */
export const DIRETORIA = {
  email: process.env['E2E_DIRETORIA_EMAIL'] ?? 'diretoria@e2e.local',
  senhaInicial: SENHA_INICIAL_DA_DIRETORIA,
  senha: `${SENHA_INICIAL_DA_DIRETORIA}-trocada`,
};

/**
 * Deixa a conta inicial pronta para os testes e diz se a stack respondeu: tenta a senha já trocada e, se ainda não
 * valer, entra com a inicial e faz a troca obrigatória. Devolve o status do último login (200 quando ficou pronta).
 * Tenta a trocada primeiro para não somar erros de senha na conta a cada rodada.
 */
export async function prepararContaDaDiretoria(api: APIRequestContext): Promise<number> {
  const entrar = (senha: string) =>
    api.post('/api/v1/auth/diretoria/login', { data: { email: DIRETORIA.email, senha } });
  const trocada = await entrar(DIRETORIA.senha);
  if (trocada.ok() || trocada.status() !== 401) {
    return trocada.status();
  }
  const inicial = await entrar(DIRETORIA.senhaInicial);
  if (!inicial.ok()) {
    return inicial.status();
  }
  const { accessToken, deveTrocarSenha } = (await inicial.json()) as { accessToken: string; deveTrocarSenha: boolean };
  if (!deveTrocarSenha) {
    throw new Error('A conta inicial da Diretoria deveria nascer com a troca de senha obrigatória (SEG-01).');
  }
  const troca = await api.put('/api/v1/auth/senha', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: { senhaAtual: DIRETORIA.senhaInicial, senhaNova: DIRETORIA.senha },
  });
  if (troca.status() !== 204) {
    throw new Error(`A troca de senha da conta inicial falhou (HTTP ${troca.status()}).`);
  }
  return (await entrar(DIRETORIA.senha)).status();
}

/**
 * F2-S8: nome do recebedor e cidade do Pix com valor. A configuração é única da feira e vários testes a gravam em
 * paralelo; todos gravam estes mesmos valores para o Pix com valor nunca desligar no meio de outro teste.
 */
export const PIX_NOME_RECEBEDOR = 'Associação dos Feirantes';
export const PIX_CIDADE = 'Brasília';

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

/**
 * Sufixo de largura fixa (8 hexadecimais). A busca da vitrine casa por trecho (`LIKE %termo%`), então um sufixo
 * curto como "1234" seria prefixo de "12345" de outro teste e a busca devolveria os dois (causa do flake da S8).
 * Com largura fixa, um sufixo nunca contém outro.
 */
export function sufixoUnico(): string {
  return randomBytes(4).toString('hex');
}

export function novoNome(prefixo = 'Feirante'): string {
  return `${prefixo} E2E ${sufixoUnico()}`;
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

// ---------------------------------------------------------------------------------------------
// S2: setores, boxes e vínculos. Número de box e nome de setor são únicos em cada lugar da feira (FI-S2), e
// cada teste cria os seus com valores aleatórios (os testes rodam em paralelo no mesmo banco).

/** Número de box com 6 dígitos: nenhum é prefixo de outro, então "Box N" acha só o box do teste. */
export function novoNumeroDeBox(): string {
  return String(randomInt(100_000, 1_000_000));
}

export function novoNomeDeSetor(prefixo = 'Setor'): string {
  return `${prefixo} E2E ${sufixoUnico()}`;
}

function comToken(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export interface SetorDeTeste {
  id: number;
  nome: string;
  /** O lugar da feira do setor (FI-S2). */
  local: string;
}

export interface BoxDeTeste {
  id: number;
  numero: string;
  setor: SetorDeTeste;
}

/** Sem `localId`, o setor vai para o primeiro lugar ativo (FI-S2). */
export async function criarSetor(
  api: APIRequestContext,
  nome = novoNomeDeSetor(),
  localId?: number,
): Promise<SetorDeTeste> {
  const r = await api.post('/api/v1/admin/setores', {
    headers: comToken(await tokenDaDiretoria(api)),
    data: localId ? { nome, localId } : { nome },
  });
  expect(r.status(), 'cadastro do setor pela API').toBe(201);
  const { id, local } = (await r.json()) as { id: number; local: string };
  return { id, nome, local };
}

export async function criarBox(
  api: APIRequestContext,
  setor: SetorDeTeste,
  numero = novoNumeroDeBox(),
): Promise<BoxDeTeste> {
  const r = await api.post('/api/v1/admin/boxes', {
    headers: comToken(await tokenDaDiretoria(api)),
    data: { numero, setorId: setor.id },
  });
  expect(r.status(), 'cadastro do box pela API').toBe(201);
  const { id } = (await r.json()) as { id: number };
  return { id, numero, setor };
}

export async function vincularBox(api: APIRequestContext, box: BoxDeTeste, associadoId: number): Promise<void> {
  const r = await api.post(`/api/v1/admin/boxes/${box.id}/vinculo`, {
    headers: comToken(await tokenDaDiretoria(api)),
    data: { associadoId },
  });
  expect(r.status(), 'vínculo do box pela API').toBe(201);
}

/** Login do feirante pela API (para checar o que a API devolve a ele). O PIN já precisa ter sido trocado. */
export async function tokenDoFeirante(api: APIRequestContext, telefone: Telefone, pin: string): Promise<string> {
  const r = await api.post('/api/v1/auth/feirante/login', { data: { telefone: telefone.e164, pin } });
  expect(r.status(), 'login do feirante pela API').toBe(200);
  return ((await r.json()) as { accessToken: string }).accessToken;
}

/** Associado que já trocou o PIN inicial: entra direto na carteirinha. */
export async function criarAssociadoComPinTrocado(
  api: APIRequestContext,
  pinNovo = PIN_NOVO,
): Promise<AssociadoDeTeste> {
  const associado = await criarAssociado(api);
  const login = await api.post('/api/v1/auth/feirante/login', {
    data: { telefone: associado.telefone.e164, pin: associado.pin },
  });
  expect(login.status(), 'primeiro login do feirante pela API').toBe(200);
  const { accessToken } = (await login.json()) as { accessToken: string };
  const troca = await api.put('/api/v1/auth/pin', {
    headers: comToken(accessToken),
    data: { pinAtual: associado.pin, pinNovo },
  });
  expect(troca.status(), 'troca do PIN pela API').toBe(204);
  return { ...associado, pin: pinNovo };
}

// ---------------------------------------------------------------------------------------------
// S3: banca, produtos e vitrine. A vitrine é compartilhada por todos os testes (rodam em paralelo no
// mesmo banco), então cada teste procura a própria banca pelo nome único, com a busca.

export interface FeiranteComBanca extends AssociadoDeTeste {
  token: string;
  bancaId: number;
  banca: string;
  produtos: { id: number; nome: string }[];
}

export async function idDaCategoria(api: APIRequestContext, nome: string): Promise<number> {
  const r = await api.get('/api/v1/public/categorias');
  expect(r.status(), 'categorias públicas').toBe(200);
  const categoria = ((await r.json()) as { id: number; nome: string }[]).find((c) => c.nome === nome);
  expect(categoria, `categoria ${nome} cadastrada`).toBeTruthy();
  return categoria!.id;
}

/** Feirante com PIN trocado, banca com nome único e os produtos pedidos, tudo pela API. */
export async function criarFeiranteComBanca(
  api: APIRequestContext,
  nomesDosProdutos: string[] = [novoNome('Produto')],
): Promise<FeiranteComBanca> {
  const associado = await criarAssociadoComPinTrocado(api);
  const token = await tokenDoFeirante(api, associado.telefone, associado.pin);
  const banca = novoNome('Banca');
  const rb = await api.put('/api/v1/feirante/banca', { headers: comToken(token), data: { nome: banca } });
  expect(rb.status(), 'banca salva pela API').toBe(200);
  const { id: bancaId } = (await rb.json()) as { id: number };
  const categoriaId = await idDaCategoria(api, 'Hortifrúti');
  const produtos: { id: number; nome: string }[] = [];
  for (const nome of nomesDosProdutos) {
    const rp = await api.post('/api/v1/feirante/produtos', {
      headers: comToken(token),
      data: { nome, categoriaId, precoInfo: 'R$ 5,00/kg' },
    });
    expect(rp.status(), 'produto cadastrado pela API').toBe(201);
    produtos.push({ id: ((await rp.json()) as { id: number }).id, nome });
  }
  return { ...associado, token, bancaId, banca, produtos };
}

export async function mudarStatus(api: APIRequestContext, associadoId: number, status: string, motivo?: string): Promise<void> {
  const r = await api.patch(`/api/v1/admin/associados/${associadoId}/status`, {
    headers: comToken(await tokenDaDiretoria(api)),
    data: motivo ? { status, motivo } : { status },
  });
  expect(r.status(), `status ${status} pela API`).toBe(200);
}

/**
 * Nome acessível do botão de disponibilidade: o estado visível e o produto (só para o leitor de tela).
 * O navegador pode pôr espaço antes dos dois-pontos, porque o nome do produto fica num elemento à parte.
 */
export function comProduto(estado: 'Disponível' | 'Indisponível', produto: string): RegExp {
  const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${estado}\\s*:\\s*${escapar(produto)}$`);
}

// ---------------------------------------------------------------------------------------------
// S4: reservas. Os dias de feira são globais; as reservas abrem a feira todos os dias, o dia todo.

/** Abre a feira todos os dias, de 00:00 a 23:59, para a reserva nunca esbarrar no horário. */
export async function abrirFeiraTodoDia(api: APIRequestContext): Promise<void> {
  const dias = [1, 2, 3, 4, 5, 6, 7].map((diaSemana) => ({ diaSemana, abertura: '00:00', fechamento: '23:59', ativo: true }));
  const r = await api.put('/api/v1/admin/feira/dias', { headers: comToken(await tokenDaDiretoria(api)), data: dias });
  expect(r.status(), 'dias de feira pela API').toBe(200);
}

/** Reserva feita pela API pública (o cliente não tem login). Devolve o id e o código. */
export async function reservarPelaApi(
  api: APIRequestContext,
  feirante: FeiranteComBanca,
  telefone = novoTelefone(),
): Promise<{ id: number; codigo: string; telefone: Telefone }> {
  const r = await api.post(`/api/v1/public/bancas/${feirante.bancaId}/reservas`, {
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    data: {
      clienteNome: 'Joana Cliente',
      clienteTelefone: telefone.e164,
      retiradaHorario: '12:00',
      itens: [{ produtoId: feirante.produtos[0].id, quantidade: '2 kg' }],
    },
  });
  expect(r.status(), 'reserva pela API pública').toBe(201);
  const corpo = (await r.json()) as { id?: number; codigo: string };
  const lista = await api.get('/api/v1/feirante/reservas', { headers: comToken(feirante.token) });
  const achada = ((await lista.json()) as { id: number; codigo: string }[]).find((x) => x.codigo === corpo.codigo);
  expect(achada, 'reserva aparece para o feirante').toBeTruthy();
  return { id: achada!.id, codigo: corpo.codigo, telefone };
}

// ---------------------------------------------------------------------------------------------
// S8: comunicados. São globais (a lista pública mostra todos os vigentes), então os testes usam títulos únicos,
// conferem por presença e retiram o que criaram.

export function novoTitulo(prefixo = 'Aviso'): string {
  return `${prefixo} E2E ${sufixoUnico()}`;
}

/** Publica pela API da Diretoria e devolve o id. */
export async function publicarComunicado(
  api: APIRequestContext,
  titulo: string,
  visibilidade: 'INTERNO' | 'PUBLICO',
  texto = `Texto de ${titulo}`,
): Promise<number> {
  const r = await api.post('/api/v1/admin/comunicados', {
    headers: comToken(await tokenDaDiretoria(api)),
    data: { titulo, texto, visibilidade, validoAte: null },
  });
  expect(r.status(), 'comunicado publicado pela API').toBe(201);
  return ((await r.json()) as { id: number }).id;
}

/** Retira (idempotente): usado no fim de cada teste para não sujar a vitrine dos outros. */
export async function retirarComunicado(api: APIRequestContext, id: number): Promise<void> {
  const r = await api.delete(`/api/v1/admin/comunicados/${id}`, { headers: comToken(await tokenDaDiretoria(api)) });
  expect([204, 404], 'comunicado retirado pela API').toContain(r.status());
}

/** Um PDF pequeno e válido (começa com %PDF- e termina com %%EOF), como o servidor confere (F2-S6). */
export function pdfDeTeste(texto = 'documento de teste'): Buffer {
  return Buffer.from(`%PDF-1.4\n% ${texto}\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n`, 'latin1');
}

/** Anexa o PDF ao comunicado pela API da Diretoria (F2-S6). */
export async function anexarDocumento(api: APIRequestContext, id: number, pdf: Buffer): Promise<void> {
  const r = await api.put(`/api/v1/admin/comunicados/${id}/documento`, {
    headers: { ...comToken(await tokenDaDiretoria(api)), 'Content-Type': 'application/pdf' },
    data: pdf,
  });
  expect(r.status(), 'documento anexado pela API').toBe(200);
}

/** Id de um comunicado pelo título, na lista da Diretoria. */
export async function idDoComunicado(api: APIRequestContext, titulo: string): Promise<number | null> {
  const r = await api.get('/api/v1/admin/comunicados?page=0&size=50', {
    headers: comToken(await tokenDaDiretoria(api)),
  });
  const lista = ((await r.json()) as { content: { id: number; titulo: string }[] }).content;
  return lista.find((c) => c.titulo === titulo)?.id ?? null;
}

// ---------------------------------------------------------------------------------------------
// F2-S1: contas da Diretoria. Os testes NUNCA trocam a senha da conta inicial nem a desativam (seção 9.1 do
// documento da fatia): os outros E2E entram com ela. Cada teste cria a sua conta, com e-mail único.

export interface ContaDeTeste {
  id: number;
  nome: string;
  email: string;
  senha: string;
}

/** Senha que passa na política (10 ou mais caracteres). */
export const SENHA_DE_CONTA = 'feira de domingo cedo';

export function novoEmailDaDiretoria(): string {
  return `diretoria-${sufixoUnico()}@e2e.local`;
}

/**
 * Cria uma conta da Diretoria pela API, com a conta inicial. Com `trocada`, já faz a troca obrigatória
 * da senha (também pela API), e a conta entra direto nas telas.
 */
export async function criarContaDaDiretoria(api: APIRequestContext, trocada = true): Promise<ContaDeTeste> {
  const token = await tokenDaDiretoria(api);
  const nome = novoNome('Diretoria');
  const email = novoEmailDaDiretoria();
  const inicial = 'senha-inicial-de-teste';
  const r = await api.post('/api/v1/admin/contas', {
    headers: comToken(token),
    data: { nome, email, senhaInicial: inicial },
  });
  expect(r.status(), 'criação da conta pela API').toBe(201);
  const { id } = (await r.json()) as { id: number };
  if (!trocada) {
    return { id, nome, email, senha: inicial };
  }
  const login = await api.post('/api/v1/auth/diretoria/login', { data: { email, senha: inicial } });
  expect(login.status()).toBe(200);
  const tokenDaConta = ((await login.json()) as { accessToken: string }).accessToken;
  const troca = await api.put('/api/v1/auth/senha', {
    headers: comToken(tokenDaConta),
    data: { senhaAtual: inicial, senhaNova: SENHA_DE_CONTA },
  });
  expect(troca.status(), 'troca da senha da conta pela API').toBe(204);
  return { id, nome, email, senha: SENHA_DE_CONTA };
}

/** Login da Diretoria com outra conta, como a pessoa faz. Não confere a tela de destino. */
export async function entrarComConta(page: Page, email: string, senha: string): Promise<void> {
  await page.goto('/diretoria/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

export async function trocarSenha(page: Page, atual: string, nova: string): Promise<void> {
  await page.getByLabel('Senha atual').fill(atual);
  await page.getByLabel('Senha nova', { exact: true }).fill(nova);
  await page.getByLabel('Repita a senha nova').fill(nova);
  await page.getByRole('button', { name: 'Trocar senha' }).click();
}
