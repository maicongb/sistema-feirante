import { APIRequestContext, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIRETORIA, pdfDeTeste, prepararContaDaDiretoria } from '../testes/ajudas';

/**
 * Dados de exemplo FICTÍCIOS para os prints dos guias. Nenhum nome, telefone, chave Pix ou endereço é de pessoa real:
 * os telefones usam o prefixo (61) 99000 e a chave Pix é um código aleatório de exemplo.
 * Roda numa stack recém-criada (`npm run stack:subir` depois de `npm run stack:descer`): não confere duplicidade.
 */

const IMAGENS = join(__dirname, 'imagens-de-exemplo');

/** Preço em número e unidade dos produtos da Maria (etapa 2 do Pix da banca). */
const PRECOS_EM_NUMERO: Record<string, [number, string]> = {
  Tomate: [8, 'KG'],
  'Alface crespa': [3, 'UNIDADE'],
  'Laranja pera': [6, 'KG'],
  'Cheiro-verde': [2, 'MACO'],
};
export const imagem = (arquivo: string): Buffer => readFileSync(join(IMAGENS, arquivo));

export const CONTA_DA_DIRETORIA = {
  nome: 'Ana Ribeiro',
  email: 'ana.ribeiro@feira.exemplo',
  senha: 'feira de domingo cedo',
};

export const PIN_DOS_FEIRANTES = '740318';

export interface Feirante {
  id: number;
  nome: string;
  telefone: string;
  token: string;
  bancaId?: number;
  produtos: Record<string, number>;
}

export interface DadosDeExemplo {
  maria: Feirante;
  pedro: Feirante;
  francisco: Feirante;
  reservaPendente: string;
  reservaConfirmada: string;
  lugares: Record<string, number>;
  /** Mês que terminou: as mensalidades dele vencem neste mês (usa primeiro, paga depois). */
  mesPassado: string;
  /** Mês atual, ainda sem mensalidade: o print da geração mostra o aviso de mês não terminado. */
  competenciaAtual: string;
}

const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const competencia = (d: Date): string => iso(d).slice(0, 7);

/** Próxima data (depois de hoje) com o dia da semana pedido (1 = segunda ... 7 = domingo), pulando `semanas`. */
function proxima(diaSemana: number, semanas = 0): Date {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  do {
    d.setDate(d.getDate() + 1);
  } while (((d.getDay() + 6) % 7) + 1 !== diaSemana);
  d.setDate(d.getDate() + 7 * semanas);
  return d;
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function ok(r: Awaited<ReturnType<APIRequestContext['get']>>, oque: string): Promise<unknown> {
  expect(r.ok(), `${oque}: HTTP ${r.status()} ${await r.text()}`).toBeTruthy();
  const texto = await r.text();
  return texto ? JSON.parse(texto) : null;
}

async function login(api: APIRequestContext, email: string, senha: string): Promise<string> {
  const r = await api.post('/api/v1/auth/diretoria/login', { data: { email, senha } });
  return ((await ok(r, 'login da Diretoria')) as { accessToken: string }).accessToken;
}

/**
 * `comprovante` desenha o print fictício do Pix com o valor da mensalidade (no navegador, para o valor bater com a
 * cobrança do mês em que os prints são tirados).
 */
export async function criarDadosDeExemplo(
  api: APIRequestContext,
  comprovante: (valor: string) => Promise<Buffer>,
): Promise<DadosDeExemplo> {
  expect(await prepararContaDaDiretoria(api), 'troca de senha da conta inicial').toBe(200);
  const tokenInicial = await login(api, DIRETORIA.email, DIRETORIA.senha);

  // Conta da Diretoria usada nos prints (a inicial continua existindo, como no sistema de verdade).
  const conta = (await ok(
    await api.post('/api/v1/admin/contas', {
      headers: auth(tokenInicial),
      data: { nome: CONTA_DA_DIRETORIA.nome, email: CONTA_DA_DIRETORIA.email, senhaInicial: 'senha-inicial-exemplo' },
    }),
    'conta da Diretoria',
  )) as { id: number };
  void conta;
  const tokenAna0 = await login(api, CONTA_DA_DIRETORIA.email, 'senha-inicial-exemplo');
  await ok(
    await api.put('/api/v1/auth/senha', {
      headers: auth(tokenAna0),
      data: { senhaAtual: 'senha-inicial-exemplo', senhaNova: CONTA_DA_DIRETORIA.senha },
    }),
    'troca da senha da Ana',
  );
  await ok(
    await api.post('/api/v1/admin/contas', {
      headers: auth(tokenInicial),
      data: { nome: 'José Carvalho', email: 'jose.carvalho@feira.exemplo', senhaInicial: 'senha-inicial-exemplo' },
    }),
    'segunda conta',
  );
  const t = await login(api, CONTA_DA_DIRETORIA.email, CONTA_DA_DIRETORIA.senha);

  // Lugares: o primeiro ("Local da feira") é renomeado, como o guia manda.
  const lugaresAtuais = (await ok(await api.get('/api/v1/admin/lugares', { headers: auth(t) }), 'lugares')) as {
    id: number;
    nome: string;
  }[];
  const lugares: Record<string, number> = {};
  const estadio = lugaresAtuais[0].id;
  await ok(
    await api.put(`/api/v1/admin/lugares/${estadio}`, {
      headers: auth(t),
      data: { nome: 'Estacionamento do Estádio', endereco: 'Eixo Monumental, Brasília - DF', ativo: true },
    }),
    'renomear lugar',
  );
  lugares['Estádio'] = estadio;
  for (const [chave, nome, endereco] of [
    ['Ceilândia', 'Estacionamento do Metrô da Ceilândia', 'Ceilândia Centro, Brasília - DF'],
    ['Riacho Fundo', 'Praça do Riacho Fundo', 'Riacho Fundo I, Brasília - DF'],
    ['Samambaia', 'Estacionamento de Samambaia', 'Samambaia Sul, Brasília - DF'],
  ]) {
    const l = (await ok(
      await api.post('/api/v1/admin/lugares', { headers: auth(t), data: { nome, endereco } }),
      `lugar ${nome}`,
    )) as { id: number };
    lugares[chave] = l.id;
  }

  // Dias de feira: segunda a quinta, cada um no seu lugar de costume.
  const dias = await api.get('/api/v1/admin/feira/dias', { headers: auth(t) });
  const formato = (await ok(dias, 'dias de feira')) as Record<string, unknown>[];
  void formato;
  const localDoDia: Record<number, number> = {
    1: lugares['Estádio'],
    2: lugares['Ceilândia'],
    3: lugares['Riacho Fundo'],
    4: lugares['Samambaia'],
  };
  await ok(
    await api.put('/api/v1/admin/feira/dias', {
      headers: auth(t),
      data: [1, 2, 3, 4].map((diaSemana) => ({
        diaSemana,
        abertura: '07:00',
        fechamento: '13:00',
        ativo: true,
        localId: localDoDia[diaSemana],
      })),
    }),
    'salvar dias de feira',
  );

  // Setores e boxes de cada lugar.
  const boxes: Record<string, number> = {};
  const setores: [string, string, string[]][] = [
    ['Estádio', 'Setor Central', ['1', '2', '3', '4']],
    ['Estádio', 'Setor Norte', ['5', '6']],
    ['Ceilândia', 'Setor A', ['1', '2', '3']],
    ['Riacho Fundo', 'Setor Único', ['1', '2', '3']],
    ['Samambaia', 'Setor A', ['10', '11']],
    ['Samambaia', 'Setor B', ['12', '13', '14']],
  ];
  for (const [lugar, nome, numeros] of setores) {
    const s = (await ok(
      await api.post('/api/v1/admin/setores', { headers: auth(t), data: { nome, localId: lugares[lugar] } }),
      `setor ${nome}`,
    )) as { id: number };
    for (const numero of numeros) {
      const b = (await ok(
        await api.post('/api/v1/admin/boxes', { headers: auth(t), data: { numero, setorId: s.id } }),
        `box ${numero}`,
      )) as { id: number };
      boxes[`${lugar}/${numero}`] = b.id;
    }
  }

  // Configuração: cobrança por dia de feira, R$ 32,50 por feira, no valor exato.
  await ok(
    await api.put('/api/v1/admin/configuracao', {
      headers: auth(t),
      data: {
        valorPadraoBox: 130,
        diaVencimento: 15,
        toleranciaDias: 5,
        chavePix: '7f3c2a10-5b6e-4d8a-9c1f-2e4b6a8d0c13',
        whatsappAssociacao: '+5561990000000',
        limiteReservasPendentes: 3,
        pixNomeRecebedor: 'Associacao Feirantes',
        pixCidade: 'Brasilia',
        regraCobranca: 'POR_DIA',
        valorPorFeira: 32.5,
        senhaAtual: CONTA_DA_DIRETORIA.senha,
      },
    }),
    'configuração de cobrança',
  );

  const hoje = new Date();
  // Usa primeiro, paga depois: a mensalidade de um mês vence no mês seguinte e é gerada depois que o mês termina.
  const inicioMesRetrasado = new Date(hoje.getFullYear(), hoje.getMonth() - 2, 1, 12);
  const mesRetrasado = competencia(inicioMesRetrasado);
  const inicioMesPassado = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1, 12);
  const mesPassado = competencia(inicioMesPassado);
  const competenciaAtual = competencia(hoje);
  const categorias = (await ok(await api.get('/api/v1/public/categorias'), 'categorias')) as {
    id: number;
    nome: string;
  }[];
  const categoria = (nome: string) => categorias.find((c) => c.nome === nome)!.id;

  // Associados (nomes e telefones fictícios), com dias, boxes, banca e produtos.
  interface Plano {
    nome: string;
    /** Sem trocar o PIN inicial: serve para o print da troca no primeiro acesso. */
    primeiroAcesso?: boolean;
    telefone: string;
    boxes: string[];
    dias: number[];
    banca?: { nome: string; descricao: string; whatsapp: string; foto?: string };
    produtos?: [string, string, string, string, string?][];
  }
  const planos: Plano[] = [
    {
      nome: 'Maria das Graças Lima',
      telefone: '+5561990000101',
      boxes: ['Samambaia/12', 'Estádio/3'],
      dias: [1, 4],
      banca: {
        nome: 'Horta da Maria',
        descricao: 'Verduras e frutas colhidas na véspera, sem agrotóxico.',
        whatsapp: '+5561990000101',
        foto: 'banca-horta-da-maria.jpg',
      },
      produtos: [
        ['Tomate', 'Hortifrúti', 'Tomate italiano maduro', '', 'produto-tomate.jpg'],
        ['Alface crespa', 'Hortifrúti', 'Pé grande, colhido ontem', '2 por R$ 5,00', 'produto-alface.jpg'],
        ['Laranja pera', 'Hortifrúti', 'Boa para suco', '', 'produto-laranja.jpg'],
        ['Cheiro-verde', 'Hortifrúti', 'Salsinha e cebolinha', ''],
      ],
    },
    {
      nome: 'Pedro Henrique Santos',
      telefone: '+5561990000102',
      boxes: ['Estádio/1', 'Ceilândia/1', 'Riacho Fundo/1', 'Samambaia/10'],
      dias: [1, 2, 3, 4],
      banca: {
        nome: 'Pastel do Pedro',
        descricao: 'Pastel frito na hora e caldo de cana.',
        whatsapp: '+5561990000102',
        foto: 'banca-pastel-do-pedro.jpg',
      },
      produtos: [
        ['Pastel de carne', 'Alimentos', 'Massa fina e crocante', 'R$ 9,00'],
        ['Pastel de queijo', 'Alimentos', 'Queijo minas', 'R$ 9,00'],
        ['Caldo de cana', 'Alimentos', 'Copo de 500 ml', 'R$ 7,00'],
      ],
    },
    {
      nome: 'Rosa Almeida',
      telefone: '+5561990000103',
      boxes: ['Riacho Fundo/2', 'Samambaia/11'],
      dias: [3, 4],
      banca: {
        nome: 'Temperos da Rosa',
        descricao: 'Temperos caseiros, pimentas e conservas.',
        whatsapp: '+5561990000103',
        foto: 'banca-temperos-da-rosa.jpg',
      },
      produtos: [
        ['Tempero baiano', 'Alimentos', 'Pote de 100 g', 'R$ 6,00'],
        ['Pimenta biquinho', 'Alimentos', 'Conserva 300 g', 'R$ 15,00'],
      ],
    },
    {
      nome: 'Carlos Nogueira',
      telefone: '+5561990000104',
      boxes: ['Estádio/5', 'Ceilândia/2'],
      dias: [1, 2],
      banca: { nome: 'Moda do Carlos', descricao: 'Camisetas, bermudas e bonés.', whatsapp: '+5561990000104' },
      produtos: [['Camiseta lisa', 'Roupas', 'Algodão, P ao GG', 'R$ 30,00']],
    },
    {
      nome: 'Antônia Ferreira',
      telefone: '+5561990000105',
      boxes: ['Estádio/2', 'Samambaia/13'],
      dias: [1, 4],
      banca: { nome: 'Sabonetes da Antônia', descricao: 'Sabonetes artesanais e óleos.', whatsapp: '+5561990000105' },
      produtos: [['Sabonete de erva-doce', 'Cosméticos', 'Feito à mão', 'R$ 8,00']],
    },
    {
      nome: 'Francisco Oliveira',
      telefone: '+5561990000106',
      primeiroAcesso: true,
      boxes: ['Ceilândia/3'],
      dias: [2],
    },
  ];

  const feirantes: Record<string, Feirante> = {};
  for (const p of planos) {
    const a = (await ok(
      await api.post('/api/v1/admin/associados', {
        headers: auth(t),
        data: { nome: p.nome, telefone: p.telefone, pinInicial: '583920' },
      }),
      `associado ${p.nome}`,
    )) as { id: number };
    for (const b of p.boxes) {
      await ok(
        await api.post(`/api/v1/admin/boxes/${boxes[b]}/vinculo`, { headers: auth(t), data: { associadoId: a.id } }),
        `vínculo ${b}`,
      );
    }
    for (const dia of p.dias) {
      await ok(
        await api.post(`/api/v1/admin/associados/${a.id}/participacoes`, {
          headers: auth(t),
          data: { diaSemana: dia, inicio: iso(inicioMesRetrasado) },
        }),
        `dia ${dia} de ${p.nome}`,
      );
    }
    if (p.primeiroAcesso) {
      feirantes[p.nome.split(' ')[0]] = { id: a.id, nome: p.nome, telefone: p.telefone, token: '', produtos: {} };
      continue;
    }
    // Primeiro acesso: o feirante troca o PIN (pela API, para os prints já começarem na carteirinha).
    const l0 = (await ok(
      await api.post('/api/v1/auth/feirante/login', { data: { telefone: p.telefone, pin: '583920' } }),
      'primeiro login',
    )) as { accessToken: string };
    await ok(
      await api.put('/api/v1/auth/pin', {
        headers: auth(l0.accessToken),
        data: { pinAtual: '583920', pinNovo: PIN_DOS_FEIRANTES },
      }),
      'troca do PIN',
    );
    const l = (await ok(
      await api.post('/api/v1/auth/feirante/login', { data: { telefone: p.telefone, pin: PIN_DOS_FEIRANTES } }),
      'login',
    )) as { accessToken: string };
    const f: Feirante = { id: a.id, nome: p.nome, telefone: p.telefone, token: l.accessToken, produtos: {} };
    if (p.banca) {
      const b = (await ok(
        await api.put('/api/v1/feirante/banca', {
          headers: auth(f.token),
          data: { nome: p.banca.nome, descricao: p.banca.descricao, whatsappComercial: p.banca.whatsapp },
        }),
        'banca',
      )) as { id: number };
      f.bancaId = b.id;
      if (p.banca.foto) {
        await ok(
          await api.put('/api/v1/feirante/banca/foto', {
            headers: { ...auth(f.token), 'Content-Type': 'image/jpeg' },
            data: imagem(p.banca.foto),
          }),
          'foto da banca',
        );
      }
      for (const [nome, cat, descricaoCurta, precoInfo, foto] of p.produtos ?? []) {
        // Etapa 2 do Pix da banca: os produtos da Maria têm preço em número, para a reserva ser somada.
        const preco = PRECOS_EM_NUMERO[nome];
        const pr = (await ok(
          await api.post('/api/v1/feirante/produtos', {
            headers: auth(f.token),
            data: {
              nome,
              categoriaId: categoria(cat),
              descricaoCurta,
              precoInfo: precoInfo || undefined,
              ...(preco ? { preco: preco[0], unidade: preco[1] } : {}),
            },
          }),
          `produto ${nome}`,
        )) as { id: number };
        f.produtos[nome] = pr.id;
        if (foto) {
          await ok(
            await api.put(`/api/v1/feirante/produtos/${pr.id}/foto`, {
              headers: { ...auth(f.token), 'Content-Type': 'image/jpeg' },
              data: imagem(foto),
            }),
            'foto do produto',
          );
        }
      }
    }
    feirantes[p.nome.split(' ')[0]] = f;
  }
  const { Maria: maria, Pedro: pedro, Carlos: carlos } = feirantes;

  // Cheiro-verde acabou: aparece como indisponível.
  await ok(
    await api.put(`/api/v1/feirante/produtos/${maria.produtos['Cheiro-verde']}/disponibilidade`, {
      headers: auth(maria.token),
      data: { disponivel: false },
    }),
    'indisponível',
  );

  // Foto da carteirinha da Maria (ilustração, não é foto de pessoa).
  await ok(
    await api.put(`/api/v1/admin/associados/${maria.id}/foto`, {
      headers: { ...auth(t), 'Content-Type': 'image/jpeg' },
      data: imagem('foto-carteirinha.jpg'),
    }),
    'foto da carteirinha',
  );

  // Mudanças por data: uma feira em outro lugar e uma cancelada; a Maria avisou que não vai numa segunda.
  await ok(
    await api.post('/api/v1/admin/feira/excecoes', {
      headers: auth(t),
      data: { data: iso(proxima(2, 1)), tipo: 'OUTRO_LOCAL', localId: lugares['Riacho Fundo'], motivo: 'Obra no estacionamento' },
    }),
    'feira em outro lugar',
  );
  await ok(
    await api.post('/api/v1/admin/feira/excecoes', {
      headers: auth(t),
      data: { data: iso(proxima(4, 2)), tipo: 'CANCELADA', motivo: 'Evento no local' },
    }),
    'feira cancelada',
  );
  await ok(
    await api.post(`/api/v1/admin/associados/${maria.id}/ausencias`, {
      headers: auth(t),
      data: { data: iso(proxima(1, 2)) },
    }),
    'data sem ir',
  );

  // Mensalidades do mês retrasado (pagas no mês passado, menos a do Carlos) e do mês passado (vencem neste mês).
  await ok(await api.post('/api/v1/admin/mensalidades/geracao', { headers: auth(t), data: { competencia: mesRetrasado } }), 'gerar mês retrasado');
  await ok(await api.post('/api/v1/admin/mensalidades/geracao', { headers: auth(t), data: { competencia: mesPassado } }), 'gerar mês passado');
  const lancamentos = (
    (await ok(await api.get('/api/v1/admin/lancamentos?size=50', { headers: auth(t) }), 'lançamentos')) as {
      content: { id: number; associadoId?: number; associado?: { id: number }; competencia?: string; associadoNome?: string }[];
    }
  ).content as Record<string, unknown>[];
  const doAssociado = (l: Record<string, unknown>): number =>
    (l['associadoId'] as number) ?? ((l['associado'] as { id: number } | undefined)?.id as number);
  const daCompetencia = (l: Record<string, unknown>): string => String(l['competencia'] ?? '').slice(0, 7);
  const formas = ['PIX', 'PIX', 'DINHEIRO', 'PIX', 'PIX'];
  let k = 0;
  for (const l of lancamentos) {
    if (daCompetencia(l) === mesRetrasado && doAssociado(l) !== carlos.id) {
      await ok(
        await api.post(`/api/v1/admin/lancamentos/${l['id']}/baixa`, {
          headers: auth(t),
          data: { dataPagamento: iso(new Date(inicioMesPassado.getFullYear(), inicioMesPassado.getMonth(), 12, 12)), forma: formas[k++ % formas.length] },
        }),
        'baixa do mês retrasado',
      );
    }
  }
  // Mês passado (vence neste mês): Pedro e Rosa já pagaram; a Maria informou e mandou o comprovante.
  for (const l of lancamentos) {
    if (daCompetencia(l) !== mesPassado) continue;
    const quem = doAssociado(l);
    if (quem === pedro.id || quem === feirantes['Rosa'].id) {
      await ok(
        await api.post(`/api/v1/admin/lancamentos/${l['id']}/baixa`, {
          headers: auth(t),
          data: { dataPagamento: iso(new Date(hoje.getFullYear(), hoje.getMonth(), Math.min(hoje.getDate(), 5), 12)), forma: 'PIX' },
        }),
        'baixa do mês passado',
      );
    }
    if (quem === maria.id) {
      await ok(
        await api.put(`/api/v1/feirante/lancamentos/${l['id']}/comprovante`, {
          headers: { ...auth(maria.token), 'Content-Type': 'image/jpeg' },
          data: await comprovante(String(l['valor'])),
        }),
        'comprovante',
      );
    }
  }

  // Comunicados: um para todo mundo e um só para associados, com a ata em PDF. A Maria leu o segundo.
  await ok(
    await api.post('/api/v1/admin/comunicados', {
      headers: auth(t),
      data: {
        titulo: 'Horário especial de fim de ano',
        texto: 'Nas semanas de Natal e Ano-Novo a feira abre às 6h. Confira na vitrine as datas sem feira.',
        visibilidade: 'PUBLICO',
        validoAte: null,
      },
    }),
    'comunicado público',
  );
  const interno = (await ok(
    await api.post('/api/v1/admin/comunicados', {
      headers: auth(t),
      data: {
        titulo: 'Assembleia de janeiro',
        texto: 'A assembleia será na primeira segunda-feira de janeiro, depois da feira. A ata da última reunião está em anexo.',
        visibilidade: 'INTERNO',
        validoAte: null,
      },
    }),
    'comunicado interno',
  )) as { id: number };
  await ok(
    await api.put(`/api/v1/admin/comunicados/${interno.id}/documento`, {
      headers: { ...auth(t), 'Content-Type': 'application/pdf' },
      data: pdfDeTeste('ata de exemplo'),
    }),
    'ata',
  );
  await ok(
    await api.post(`/api/v1/feirante/comunicados/${interno.id}/leitura`, { headers: auth(pedro.token) }),
    'leitura do Pedro',
  );

  // Pix da banca da Maria: chave aleatória de exemplo, inventada (não é de ninguém).
  await ok(
    await api.put('/api/v1/feirante/banca/pix', {
      headers: auth(maria.token),
      data: {
        chave: '3b9e1d42-7a6c-4f05-8e2d-91c4b7a0f6e8',
        titular: 'Maria das Gracas Lima',
        cidade: 'Brasilia',
        pin: PIN_DOS_FEIRANTES,
      },
    }),
    'Pix da banca da Maria',
  );

  // Reservas de clientes (fictícios) na banca da Maria: uma esperando resposta e uma confirmada.
  const reservar = async (nome: string, telefone: string, itens: [string, number][]): Promise<string> => {
    const r = (await ok(
      await api.post(`/api/v1/public/bancas/${maria.bancaId}/reservas`, {
        headers: { 'Idempotency-Key': randomUUID() },
        data: {
          clienteNome: nome,
          clienteTelefone: telefone,
          retiradaHorario: '09:00',
          observacao: 'Se puder, tomates mais firmes.',
          itens: itens.map(([produto, quantidadeNumero]) => ({
            produtoId: maria.produtos[produto],
            quantidade: String(quantidadeNumero),
            quantidadeNumero,
          })),
        },
      }),
      'reserva',
    )) as { codigo: string };
    return r.codigo;
  };
  const reservaConfirmada = await reservar('Luiza Cliente', '+5561990000201', [
    ['Laranja pera', 3],
    ['Alface crespa', 2],
  ]);
  const reservaPendente = await reservar('Joana Cliente', '+5561990000202', [
    ['Tomate', 1.5],
    ['Alface crespa', 1],
  ]);
  const lista = (await ok(await api.get('/api/v1/feirante/reservas', { headers: auth(maria.token) }), 'reservas')) as {
    id: number;
    codigo: string;
  }[];
  const confirmada = lista.find((r) => r.codigo === reservaConfirmada)!;
  await ok(await api.post(`/api/v1/feirante/reservas/${confirmada.id}/confirmacao`, { headers: auth(maria.token) }), 'confirmar');

  return { maria, pedro, francisco: feirantes['Francisco'], reservaPendente, reservaConfirmada, lugares, mesPassado, competenciaAtual };
}
