// Auxiliar dos testes de operação (sem dependência). Fala com a API pelo proxy TLS da stack de teste.
//   node dados.mjs criar    -> cria associado, banca, produto e uma reserva; imprime {associadoId, reservaId, codigo}
//   node dados.mjs entrar   -> confere que a Diretoria consegue entrar; imprime "ok"
// Variáveis: FEIRA_URL_BASE, FEIRA_DIRETORIA_EMAIL, FEIRA_DIRETORIA_SENHA. O certificado do Caddy interno não é
// confiável: quem chama define NODE_TLS_REJECT_UNAUTHORIZED=0 (só nesta stack descartável de teste).
import { randomInt, randomUUID } from 'node:crypto';

const base = process.env.FEIRA_URL_BASE;
const email = process.env.FEIRA_DIRETORIA_EMAIL;
const senha = process.env.FEIRA_DIRETORIA_SENHA;

async function chamar(metodo, caminho, { token, corpo, cabecalhos } = {}) {
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: {
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...cabecalhos,
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  return { status: r.status, json: texto ? JSON.parse(texto) : null };
}

function exigir(r, esperado, o_que) {
  if (r.status !== esperado) {
    throw new Error(`${o_que}: esperava ${esperado}, veio ${r.status} ${JSON.stringify(r.json)}`);
  }
  return r.json;
}

async function tokenDaDiretoria() {
  return exigir(await chamar('POST', '/api/v1/auth/diretoria/login', { corpo: { email, senha } }), 200, 'login da Diretoria')
    .accessToken;
}

async function criar() {
  const diretoria = await tokenDaDiretoria();
  const telefone = `+55619${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
  const pin = '583920';
  const pinNovo = '740318';
  const associado = exigir(
    await chamar('POST', '/api/v1/admin/associados', {
      token: diretoria,
      corpo: { nome: 'Maria da Operacao', telefone, pinInicial: pin },
    }),
    201,
    'cadastro do associado',
  );
  const primeiro = exigir(await chamar('POST', '/api/v1/auth/feirante/login', { corpo: { telefone, pin } }), 200, 'login do feirante');
  exigir(await chamar('PUT', '/api/v1/auth/pin', { token: primeiro.accessToken, corpo: { pinAtual: pin, pinNovo } }), 204, 'troca de PIN');
  const feirante = exigir(await chamar('POST', '/api/v1/auth/feirante/login', { corpo: { telefone, pin: pinNovo } }), 200, 'segundo login').accessToken;

  const dias = [1, 2, 3, 4, 5, 6, 7].map((diaSemana) => ({ diaSemana, abertura: '00:00', fechamento: '23:59', ativo: true }));
  exigir(await chamar('PUT', '/api/v1/admin/feira/dias', { token: diretoria, corpo: dias }), 200, 'dias de feira');
  const banca = exigir(await chamar('PUT', '/api/v1/feirante/banca', { token: feirante, corpo: { nome: `Banca Operacao ${randomUUID().slice(0, 8)}` } }), 200, 'banca');
  const categorias = exigir(await chamar('GET', '/api/v1/public/categorias'), 200, 'categorias');
  const categoriaId = categorias.find((c) => c.nome === 'Hortifrúti').id;
  const produto = exigir(
    await chamar('POST', '/api/v1/feirante/produtos', { token: feirante, corpo: { nome: 'Tomate', categoriaId, precoInfo: 'R$ 5,00/kg' } }),
    201,
    'produto',
  );
  const cliente = `+55619${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
  const reserva = exigir(
    await chamar('POST', `/api/v1/public/bancas/${banca.id}/reservas`, {
      cabecalhos: { 'Idempotency-Key': randomUUID() },
      corpo: { clienteNome: 'Joana Cliente', clienteTelefone: cliente, retiradaHorario: '12:00', itens: [{ produtoId: produto.id, quantidade: '2 kg' }] },
    }),
    201,
    'reserva',
  );
  console.log(JSON.stringify({ associadoId: associado.id, codigo: reserva.codigo }));
}

const comando = process.argv[2];
try {
  if (comando === 'criar') {
    await criar();
  } else if (comando === 'entrar') {
    await tokenDaDiretoria();
    console.log('ok');
  } else {
    throw new Error('uso: node dados.mjs criar|entrar');
  }
} catch (e) {
  console.error(String(e.message ?? e));
  process.exit(1);
}
