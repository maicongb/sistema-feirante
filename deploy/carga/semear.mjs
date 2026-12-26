// Dados de teste para o teste de carga (deploy/carga, sem dependência). Roda uma vez, num contêiner na rede da stack de carga.
//   node semear.mjs > dados.json
// Cria: troca a senha inicial da Diretoria, abre a feira todos os dias, N feirantes (associado, troca de PIN, banca,
// 6 produtos com preço), 2 comunicados, uma cobrança avulsa por feirante. Imprime JSON com o que o k6 precisa.
// Cada chamada leva um X-Forwarded-For próprio para não bater no limite de login por IP: o contêiner roda no
// endereço do proxy (172.28.0.20), o único em que o nginx confia.
import { randomInt, randomUUID } from 'node:crypto';

const base = process.env.BASE ?? 'http://web';
const email = process.env.EMAIL;
const senha = process.env.SENHA;
const N = Number(process.env.FEIRANTES ?? 40);
let ipSeq = 0;
const ip = () => `10.200.${Math.floor(++ipSeq / 250)}.${(ipSeq % 250) + 1}`;

async function chamar(metodo, caminho, { token, corpo, cabecalhos } = {}) {
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: {
      'X-Forwarded-For': ip(),
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...cabecalhos,
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  let json = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { json = texto; }
  return { status: r.status, json };
}
function exigir(r, esperado, o) {
  if (r.status !== esperado) throw new Error(`${o}: esperava ${esperado}, veio ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
}

const senhaNova = `${senha}-trocada`;
async function diretoria() {
  const login = (s) => chamar('POST', '/api/v1/auth/diretoria/login', { corpo: { email, senha: s } });
  const t = await login(senhaNova);
  if (t.status === 200) return t.json.accessToken;
  const ini = exigir(await login(senha), 200, 'login inicial da Diretoria');
  exigir(await chamar('PUT', '/api/v1/auth/senha', { token: ini.accessToken, corpo: { senhaAtual: senha, senhaNova } }), 204, 'troca de senha');
  return exigir(await login(senhaNova), 200, 'login da Diretoria').accessToken;
}

const NOMES = ['Tomate', 'Alface', 'Banana', 'Queijo minas', 'Pão caseiro', 'Mel'];
const PIN_INI = '583920';
const PIN = '740318';

const adm = await diretoria();
const dias = [1, 2, 3, 4, 5, 6, 7].map((diaSemana) => ({ diaSemana, abertura: '00:00', fechamento: '23:59', ativo: true }));
exigir(await chamar('PUT', '/api/v1/admin/feira/dias', { token: adm, corpo: dias }), 200, 'dias de feira');
const cats = exigir(await chamar('GET', '/api/v1/public/categorias'), 200, 'categorias');
const hort = cats.find((c) => c.nome === 'Hortifrúti').id;
const alim = cats.find((c) => c.nome === 'Alimentos').id;

const feirantes = [];
for (let i = 0; i < N; i++) {
  const telefone = `+55619${String(90000000 + i).padStart(8, '0')}`;
  const a = exigir(await chamar('POST', '/api/v1/admin/associados', { token: adm, corpo: { nome: `Feirante Carga ${i + 1}`, telefone, pinInicial: PIN_INI } }), 201, 'associado');
  const l1 = exigir(await chamar('POST', '/api/v1/auth/feirante/login', { corpo: { telefone, pin: PIN_INI } }), 200, 'login 1');
  exigir(await chamar('PUT', '/api/v1/auth/pin', { token: l1.accessToken, corpo: { pinAtual: PIN_INI, pinNovo: PIN } }), 204, 'troca de PIN');
  const tok = exigir(await chamar('POST', '/api/v1/auth/feirante/login', { corpo: { telefone, pin: PIN } }), 200, 'login 2').accessToken;
  const banca = exigir(await chamar('PUT', '/api/v1/feirante/banca', { token: tok, corpo: { nome: `Banca ${i + 1} ${randomUUID().slice(0, 4)}` } }), 200, 'banca');
  const produtos = [];
  for (const [k, nome] of NOMES.entries()) {
    const p = exigir(await chamar('POST', '/api/v1/feirante/produtos', { token: tok, corpo: { nome, categoriaId: k < 3 ? hort : alim, precoInfo: `R$ ${5 + k},00/kg`, preco: 5 + k, unidade: 'KG' } }), 201, 'produto');
    produtos.push(p.id);
  }
  exigir(await chamar('POST', '/api/v1/admin/lancamentos', { token: adm, corpo: { associadoId: a.id, descricao: 'Taxa de teste', valor: 30, vencimento: '2027-01-10' } }), 201, 'cobrança avulsa');
  feirantes.push({ associadoId: a.id, telefone, bancaId: banca.id, produtos });
}
for (const [t, v] of [['Reunião de janeiro', 'INTERNO'], ['Feira de fim de ano', 'PUBLICO']]) {
  exigir(await chamar('POST', '/api/v1/admin/comunicados', { token: adm, corpo: { titulo: t, texto: 'Texto de teste para a carga.', visibilidade: v } }), 201, 'comunicado');
}
// Uma reserva de prova, para ver se a reserva pública aceita a banca nova.
const f0 = feirantes[0];
const prova = await chamar('POST', `/api/v1/public/bancas/${f0.bancaId}/reservas`, {
  cabecalhos: { 'Idempotency-Key': randomUUID() },
  corpo: { clienteNome: 'Cliente Prova', clienteTelefone: `+55619${randomInt(10000000, 89999999)}`, retiradaHorario: '23:00', itens: [{ produtoId: f0.produtos[0], quantidade: '1 kg', quantidadeNumero: 1 }] },
});
console.error('reserva de prova:', prova.status, JSON.stringify(prova.json).slice(0, 300));
console.log(JSON.stringify({ pin: PIN, diretoria: { email, senha: senhaNova }, feirantes }));
