// Auxiliar dos testes de operação (sem dependência). Fala com a API pelo proxy TLS da stack de teste.
//   node dados.mjs criar    -> cria associado, banca, produto e uma reserva; imprime {associadoId, reservaId, codigo}
//   node dados.mjs entrar   -> confere que a Diretoria consegue entrar; imprime "ok"
//   node dados.mjs foto <id> -> baixa a foto pública pela vitrine; imprime o SHA-256 dela (F2-S3)
// Variáveis: FEIRA_URL_BASE, FEIRA_DIRETORIA_EMAIL, FEIRA_DIRETORIA_SENHA. O certificado do Caddy interno não é
// confiável: quem chama define NODE_TLS_REJECT_UNAUTHORIZED=0 (só nesta stack descartável de teste).
import { createHash, randomInt, randomUUID } from 'node:crypto';

// Foto pequena (JPEG 48x32) para provar que o backup leva os arquivos (F2-S3, DF-5).
const FOTO = Buffer.from(
  '/9j/4AAQSkZJRgABAgAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAgADADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDEFOApAKcBXgn11eoKBTgKQCngUHj16gAU8CkApwFM8ivUKwFOApAKcBSPfr1BQKcBSAU8Cg8ivUFApwFIBTgKZ5Feof/Z',
  'base64',
);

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

// A conta inicial nasce com a troca de senha obrigatória (SEG-01): na primeira vez troca para `senhaTrocada` e daí
// em diante entra com ela. Tenta a trocada primeiro para não somar erros de senha na conta.
const senhaTrocada = `${senha}-trocada`;

async function tokenDaDiretoria() {
  const login = (s) => chamar('POST', '/api/v1/auth/diretoria/login', { corpo: { email, senha: s } });
  const trocada = await login(senhaTrocada);
  if (trocada.status !== 401) {
    return exigir(trocada, 200, 'login da Diretoria').accessToken;
  }
  const inicial = exigir(await login(senha), 200, 'login da Diretoria com a senha inicial');
  exigir(
    await chamar('PUT', '/api/v1/auth/senha', { token: inicial.accessToken, corpo: { senhaAtual: senha, senhaNova: senhaTrocada } }),
    204,
    'troca obrigatória da senha inicial',
  );
  return exigir(await login(senhaTrocada), 200, 'login da Diretoria com a senha trocada').accessToken;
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
  const foto = await fetch(base + '/api/v1/feirante/banca/foto', {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${feirante}` },
    body: FOTO,
  });
  if (foto.status !== 200) {
    throw new Error(`foto da banca: esperava 200, veio ${foto.status} ${await foto.text()}`);
  }
  const fotoId = (await foto.json()).fotoId;
  const cliente = `+55619${String(randomInt(0, 100_000_000)).padStart(8, '0')}`;
  const reserva = exigir(
    await chamar('POST', `/api/v1/public/bancas/${banca.id}/reservas`, {
      cabecalhos: { 'Idempotency-Key': randomUUID() },
      corpo: { clienteNome: 'Joana Cliente', clienteTelefone: cliente, retiradaHorario: '12:00', itens: [{ produtoId: produto.id, quantidade: '2 kg' }] },
    }),
    201,
    'reserva',
  );
  console.log(JSON.stringify({ associadoId: associado.id, codigo: reserva.codigo, fotoId }));
}

async function shaDaFoto(id) {
  const r = await fetch(`${base}/api/v1/public/imagens/${id}`);
  if (r.status !== 200) {
    throw new Error(`foto ${id}: esperava 200, veio ${r.status}`);
  }
  return createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');
}

const comando = process.argv[2];
try {
  if (comando === 'criar') {
    await criar();
  } else if (comando === 'foto') {
    console.log(await shaDaFoto(process.argv[3]));
  } else if (comando === 'entrar') {
    await tokenDaDiretoria();
    console.log('ok');
  } else {
    throw new Error('uso: node dados.mjs criar|entrar|foto <id>');
  }
} catch (e) {
  console.error(String(e.message ?? e));
  process.exit(1);
}
