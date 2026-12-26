// Teste de carga do sistema-feirante: 100 pessoas ao mesmo tempo (70 clientes, 25 feirantes, 5 da Diretoria).
//
// Variáveis:
//   BASE      endereço do nginx (padrão http://web, de dentro da rede da stack)
//   DADOS     arquivo JSON do semear.mjs (padrão /s/dados.json)
//   IP_MODO   "unico" (todos do mesmo IP, como um ataque ou uma rede que divide um IP só veria) ou
//             "varios" (cada pessoa com o seu IP, como 100 celulares diferentes) ou
//             "porvisita" (um IP novo a cada visita: para medir o teto do servidor sem os limites por IP no meio)
//   PAUSA     "sim" (padrão: cada pessoa lê a tela de 2 a 6 s antes de seguir) ou "nao" (sem pausa: mede o teto)
//   PATAMAR   duração do patamar com 100 pessoas (padrão 5m); RAMPA: duração da subida (padrão 2m)
//
// No modo "varios" o k6 roda no endereço do proxy TLS (172.28.0.20), o único em que o nginx confia para o
// X-Forwarded-For. Assim cada pessoa chega ao backend com o seu IP, como no servidor real, e nada no código muda.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';
import exec from 'k6/execution';

const BASE = __ENV.BASE || 'http://web';
const DADOS = JSON.parse(open(__ENV.DADOS || '/s/dados.json'));
const IP_MODO = __ENV.IP_MODO || 'varios';
const PAUSA = (__ENV.PAUSA || 'sim') !== 'nao';
const PATAMAR = __ENV.PATAMAR || '5m';

const limitados = new Counter('respostas_429');
const reservasFeitas = new Counter('reservas_criadas');

function etapas(alvo) {
  return [
    { duration: __ENV.RAMPA || '2m', target: alvo },
    { duration: PATAMAR, target: alvo },
    { duration: '30s', target: 0 },
  ];
}

export const options = {
  scenarios: {
    clientes: { executor: 'ramping-vus', exec: 'cliente', startVUs: 0, stages: etapas(70), gracefulRampDown: '20s' },
    feirantes: { executor: 'ramping-vus', exec: 'feirante', startVUs: 0, stages: etapas(25), gracefulRampDown: '20s' },
    diretoria: { executor: 'ramping-vus', exec: 'diretoria', startVUs: 0, stages: etapas(5), gracefulRampDown: '20s' },
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  // Os números de cada tela saem da análise do arquivo JSON; estes limites só marcam no resumo se passou.
  thresholds: {
    'http_req_duration{tipo:api}': ['p(95)<1000'],
    http_req_failed: ['rate<0.01'],
  },
};

// 429 e 401 são respostas esperadas em alguns casos; contamos à parte e não como falha de rede.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }));

function ipDaPessoa() {
  // Uma pessoa = um VU (ou, em "porvisita", uma visita). 10.x.y.z único.
  const id = IP_MODO === 'porvisita' ? exec.vu.idInTest * 10000 + exec.vu.iterationInScenario : exec.vu.idInTest;
  return `10.${50 + Math.floor(id / 62500)}.${Math.floor(id / 250) % 250}.${(id % 250) + 1}`;
}

function cab(extra = {}) {
  const h = { ...extra };
  if (IP_MODO !== 'unico') h['X-Forwarded-For'] = ipDaPessoa();
  return h;
}

function req(metodo, caminho, tela, { corpo, token, extra } = {}) {
  const headers = cab(extra);
  if (token) headers.Authorization = `Bearer ${token}`;
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  const r = http.request(metodo, BASE + caminho, corpo === undefined ? null : JSON.stringify(corpo), {
    headers,
    tags: { tela, tipo: caminho.startsWith('/api/') ? 'api' : 'estatico' },
  });
  if (r.status === 429) limitados.add(1, { tela });
  return r;
}

function pausa(min = 2, max = 6) {
  if (PAUSA) sleep(min + Math.random() * (max - min));
}

function hojeEmBrasilia() {
  const d = new Date(Date.now() - 3 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function telefoneAleatorio() {
  return `+55619${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
}

function uuid() {
  const h = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < 32; i++) s += h[Math.floor(Math.random() * 16)];
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-4${s.slice(13, 16)}-a${s.slice(17, 20)}-${s.slice(20, 32)}`;
}

// Arquivos do app (só na primeira visita de cada pessoa; depois ficam no cache do celular).
const jaCarregou = {};
function abrirApp() {
  if (jaCarregou[exec.vu.idInTest]) return;
  jaCarregou[exec.vu.idInTest] = true;
  const r = req('GET', '/', 'app: index.html');
  const arquivos = [...String(r.body || '').matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
  for (const a of arquivos) req('GET', a.startsWith('/') ? a : `/${a}`, 'app: arquivos js/css');
}

// ---------------------------------------------------------------------------------------------------------------
// Cliente: abre a vitrine, procura, vê bancas e, em parte das visitas, faz uma reserva e acompanha.
export function cliente() {
  abrirApp();
  req('GET', '/api/v1/public/feira', 'vitrine: feira');
  req('GET', '/api/v1/public/categorias', 'vitrine: categorias');
  const lista = req('GET', '/api/v1/public/bancas?page=0&size=20', 'vitrine: lista de bancas');
  req('GET', '/api/v1/public/comunicados', 'vitrine: comunicados');
  check(lista, { 'vitrine abriu': (r) => r.status === 200 });
  pausa();

  const termo = ['tomate', 'queijo', 'mel', 'banana'][Math.floor(Math.random() * 4)];
  req('GET', `/api/v1/public/produtos?page=0&size=20&q=${termo}`, 'vitrine: busca de produto');
  pausa();

  const f = DADOS.feirantes[Math.floor(Math.random() * DADOS.feirantes.length)];
  const banca = req('GET', `/api/v1/public/bancas/${f.bancaId}`, 'vitrine: página da banca');
  check(banca, { 'banca abriu': (r) => r.status === 200 });
  pausa();

  if (Math.random() < 0.4) {
    const r = req('POST', `/api/v1/public/bancas/${f.bancaId}/reservas`, 'reserva: criar', {
      extra: { 'Idempotency-Key': uuid() },
      corpo: {
        clienteNome: 'Cliente Carga',
        clienteTelefone: telefoneAleatorio(),
        retiradaHorario: '23:45',
        itens: [
          { produtoId: f.produtos[0], quantidade: '2 kg', quantidadeNumero: 2 },
          { produtoId: f.produtos[3], quantidade: '1 kg', quantidadeNumero: 1 },
        ],
      },
    });
    check(r, { 'reserva criada': (x) => x.status === 201 });
    if (r.status === 201) {
      reservasFeitas.add(1);
      const codigo = r.json('codigo');
      for (let i = 0; i < 2; i++) {
        pausa(3, 8);
        req('GET', `/api/v1/public/reservas/${codigo}`, 'reserva: acompanhar');
      }
    }
  }
  pausa(5, 15);
}

// ---------------------------------------------------------------------------------------------------------------
// Feirante: entra, olha banca, produtos, reservas e cobrança; marca um produto e confirma uma reserva pendente.
export function feirante() {
  const f = DADOS.feirantes[(exec.vu.idInTest - 1) % DADOS.feirantes.length];
  const login = req('POST', '/api/v1/auth/feirante/login', 'feirante: login', {
    corpo: { telefone: f.telefone, pin: DADOS.pin },
  });
  if (!check(login, { 'feirante entrou': (r) => r.status === 200 })) {
    pausa(5, 10);
    return;
  }
  const token = login.json('accessToken');
  req('GET', '/api/v1/auth/me', 'feirante: quem sou', { token });
  req('GET', '/api/v1/feirante/banca', 'feirante: minha banca', { token });
  req('GET', '/api/v1/feirante/situacao', 'feirante: situação', { token });
  pausa();

  const reservas = req('GET', '/api/v1/feirante/reservas', 'feirante: reservas', { token });
  pausa();
  req('GET', '/api/v1/feirante/produtos', 'feirante: produtos', { token });
  const p = f.produtos[Math.floor(Math.random() * f.produtos.length)];
  req('PUT', `/api/v1/feirante/produtos/${p}/disponibilidade`, 'feirante: marcar disponível', {
    token,
    corpo: { disponivel: true },
  });
  pausa();

  if (reservas.status === 200) {
    const pendente = (reservas.json() || []).find((x) => x.estado === 'PENDENTE');
    if (pendente) {
      req('GET', `/api/v1/feirante/reservas/${pendente.id}`, 'feirante: detalhe da reserva', { token });
      req('POST', `/api/v1/feirante/reservas/${pendente.id}/confirmacao`, 'feirante: confirmar reserva', { token });
      pausa();
    }
  }
  req('GET', '/api/v1/feirante/lancamentos', 'feirante: cobranças', { token });
  req('GET', '/api/v1/feirante/comunicados', 'feirante: comunicados', { token });
  req('GET', '/api/v1/feirante/carteirinha', 'feirante: carteirinha', { token });
  pausa(5, 15);
}

// ---------------------------------------------------------------------------------------------------------------
// Diretoria: entra uma vez por pessoa e navega pelas telas de leitura do dia a dia.
const tokensDiretoria = {};
export function diretoria() {
  let token = tokensDiretoria[exec.vu.idInTest];
  if (!token) {
    const r = req('POST', '/api/v1/auth/diretoria/login', 'diretoria: login', { corpo: DADOS.diretoria });
    if (!check(r, { 'diretoria entrou': (x) => x.status === 200 })) {
      pausa(5, 10);
      return;
    }
    token = tokensDiretoria[exec.vu.idInTest] = r.json('accessToken');
  }
  req('GET', '/api/v1/admin/associados?page=0&size=20', 'diretoria: associados', { token });
  pausa();
  const a = DADOS.feirantes[Math.floor(Math.random() * DADOS.feirantes.length)];
  req('GET', `/api/v1/admin/associados/${a.associadoId}`, 'diretoria: ficha do associado', { token });
  req('GET', `/api/v1/admin/lancamentos?associadoId=${a.associadoId}`, 'diretoria: cobranças do associado', { token });
  pausa();
  req('GET', '/api/v1/admin/lancamentos?page=0&size=20', 'diretoria: cobranças', { token });
  req('GET', `/api/v1/admin/resumo-do-mes?competencia=${hojeEmBrasilia().slice(0, 7)}`, 'diretoria: resumo do mês', { token });
  pausa();
  req('GET', `/api/v1/admin/reservas/contagem?data=${hojeEmBrasilia()}`, 'diretoria: reservas do dia', { token });
  req('GET', '/api/v1/admin/comunicados?page=0&size=20', 'diretoria: comunicados', { token });
  req('GET', '/api/v1/admin/configuracao', 'diretoria: configuração', { token });
  req('GET', '/api/v1/admin/lugares', 'diretoria: lugares', { token });
  pausa(5, 15);
}
