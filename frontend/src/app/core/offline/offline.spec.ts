import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessaoService } from '../auth/sessao.service';
import { ConexaoService } from '../conexao.service';
import { ArmazenamentoLocal, CHAVE_BANCA, CHAVE_PRODUTOS } from './armazenamento-local';
import { ESPERAS_MS, FilaDeEnvio } from './fila-de-envio';

const rota = (id: number) => `/api/v1/feirante/produtos/${id}/disponibilidade`;

/** Token de mentira com a claim associadoId (só o corpo importa para o app). */
function tokenDe(associadoId: number): string {
  const corpo = btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '');
  return `cabecalho.${corpo}.assinatura`;
}

function preparar(associadoId = 7) {
  localStorage.clear();
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const sessoes = TestBed.inject(SessaoService);
  sessoes.entrar({
    accessToken: tokenDe(associadoId),
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
  return {
    sessoes,
    fila: TestBed.inject(FilaDeEnvio),
    backend: TestBed.inject(HttpTestingController),
    armazenamento: TestBed.inject(ArmazenamentoLocal),
    conexao: TestBed.inject(ConexaoService),
  };
}

async function pedido(backend: HttpTestingController, url: string): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match(url);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido para ${url}`);
}

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

const produto = (id: number, disponivel: boolean) => ({ id, nome: `P${id}`, categoriaId: 1, categoria: 'Hortifrúti', disponivel });

describe('sessão: associado do token', () => {
  it('lê a claim associadoId do token do feirante', () => {
    const { sessoes } = preparar(42);
    expect(sessoes.associadoId()).toBe(42);
    sessoes.sair();
    expect(sessoes.associadoId()).toBeNull();
  });
});

describe('fila de envio (Arquitetura 5.3, seção 6.3)', () => {
  it('sem rede guarda como "Pendente de envio" com o valor provisório e envia em ordem quando volta', async () => {
    const { fila, backend, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await fila.alternar(2, true);
    expect(backend.match(() => true)).toEqual([]);
    expect(fila.selo(1)).toBe('pendente');
    expect(fila.disponivel({ id: 1, disponivel: true })).toBe(false);
    expect(fila.pendentes()).toBe(2);

    conexao.online.set(true);
    const rodada = fila.processar(true);
    const primeiro = await pedido(backend, rota(1));
    expect(primeiro.request.method).toBe('PUT');
    expect(primeiro.request.body).toEqual({ disponivel: false });
    expect(backend.match(rota(2))).toEqual([]);
    primeiro.flush(produto(1, false));
    const segundo = await pedido(backend, rota(2));
    segundo.flush(produto(2, true));
    await rodada;

    expect(fila.pendentes()).toBe(0);
    expect(fila.selo(1)).toBe('enviado');
    expect(fila.disponivel({ id: 1, disponivel: true })).toBe(false);
    backend.verify();
  });

  it('erro de rede tenta de novo com espera crescente (5 s, 30 s, 2 min, 5 min, 10 min) e depois "Falhou"', async () => {
    const { fila, backend } = preparar();
    await fila.iniciar(7);
    const primeira = fila.alternar(1, false);
    for (let i = 0; i < ESPERAS_MS.length; i++) {
      const rodada = i === 0 ? primeira : fila.processar(true);
      (await pedido(backend, rota(1))).error(new ProgressEvent('error'));
      await rodada;
      const acao = fila.acoes()[0];
      expect(acao.estado).toBe('pendente');
      expect(acao.tentativas).toBe(i + 1);
      const espera = acao.proximaTentativa - Date.now();
      expect(espera).toBeGreaterThan(ESPERAS_MS[i] - 2000);
      expect(espera).toBeLessThanOrEqual(ESPERAS_MS[i]);
      // Sem forçar, respeita a espera e não envia.
      await fila.processar();
      expect(backend.match(rota(1))).toEqual([]);
    }
    const ultima = fila.processar(true);
    (await pedido(backend, rota(1))).error(new ProgressEvent('error'));
    await ultima;
    expect(fila.selo(1)).toBe('falhou');
    expect(fila.motivoDaFalha(1)).toBe('Sem conexão. Não foi possível enviar.');
  });

  it('para no primeiro erro de rede: a ação de trás não passa na frente', async () => {
    const { fila, backend, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await fila.alternar(2, false);
    conexao.online.set(true);
    const rodada = fila.processar(true);
    (await pedido(backend, rota(1))).error(new ProgressEvent('error'));
    await rodada;
    await folga();
    expect(backend.match(rota(2))).toEqual([]);
    expect(fila.pendentes()).toBe(2);
  });

  it('4xx falha na hora com o motivo em português e segue para a próxima; 404 vira "Este produto foi removido."', async () => {
    const { fila, backend, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await fila.alternar(2, false);
    conexao.online.set(true);
    const rodada = fila.processar(true);
    (await pedido(backend, rota(1))).flush(
      { detail: 'Produto não encontrado.', codigo: 'PRODUTO_NAO_ENCONTRADO' },
      { status: 404, statusText: 'Not Found' },
    );
    (await pedido(backend, rota(2))).flush(produto(2, false));
    await rodada;
    expect(fila.selo(1)).toBe('falhou');
    expect(fila.motivoDaFalha(1)).toBe('Este produto foi removido.');
    expect(fila.selo(2)).toBe('enviado');

    // "Descartar" tira a ação; o valor volta a ser o da lista.
    await fila.descartar(1);
    expect(fila.selo(1)).toBeNull();
    expect(fila.disponivel({ id: 1, disponivel: true })).toBe(true);
  });

  it('"Tentar de novo" volta a ação para a fila e envia', async () => {
    const { fila, backend } = preparar();
    await fila.iniciar(7);
    const envio = fila.alternar(1, true);
    (await pedido(backend, rota(1))).flush({ detail: 'Dados inválidos.' }, { status: 400, statusText: 'Bad Request' });
    await envio;
    expect(fila.selo(1)).toBe('falhou');
    const retomada = fila.tentarDeNovo(1);
    (await pedido(backend, rota(1))).flush(produto(1, true));
    await retomada;
    expect(fila.selo(1)).toBe('enviado');
  });

  it('401 pausa a fila e mantém as ações; o novo login retoma', async () => {
    const { fila, backend } = preparar();
    await fila.iniciar(7);
    const envio = fila.alternar(1, false);
    (await pedido(backend, rota(1))).flush(
      { detail: 'Sua sessão acabou.', codigo: 'NAO_AUTENTICADO' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await envio;
    expect(fila.pausada()).toBe(true);
    expect(fila.selo(1)).toBe('pendente');

    const retomada = fila.iniciar(7);
    (await pedido(backend, rota(1))).flush(produto(1, false));
    await retomada;
    expect(fila.pausada()).toBe(false);
    expect(fila.pendentes()).toBe(0);
  });

  it('o envio confirmado atualiza a lista guardada no aparelho', async () => {
    const { fila, backend, armazenamento } = preparar();
    await fila.iniciar(7);
    await armazenamento.gravarDado(CHAVE_PRODUTOS, { associadoId: 7, valor: [produto(1, true)], gravadoEm: 1 });
    const envio = fila.alternar(1, false);
    (await pedido(backend, rota(1))).flush(produto(1, false));
    await envio;
    const guardado = await armazenamento.lerDado<ReturnType<typeof produto>[]>(CHAVE_PRODUTOS);
    expect(guardado?.valor[0].disponivel).toBe(false);
  });
});

describe('dados do feirante no aparelho (seção 6.2 e 6.5)', () => {
  it('entrar com outro feirante apaga banca, produtos e fila do anterior', async () => {
    const { fila, armazenamento, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await armazenamento.gravarDado(CHAVE_BANCA, { associadoId: 7, valor: { nome: 'Banca' }, gravadoEm: 1 });

    await fila.iniciar(8);
    expect(fila.acoes()).toEqual([]);
    expect(await armazenamento.listarFila()).toEqual([]);
    expect(await armazenamento.lerDado(CHAVE_BANCA)).toBeNull();
  });

  it('o mesmo feirante encontra a fila como deixou', async () => {
    const { fila, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await fila.iniciar(7);
    expect(fila.pendentes()).toBe(1);
  });

  it('limpar (Sair) apaga banca, produtos e fila', async () => {
    const { fila, armazenamento, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await armazenamento.gravarDado(CHAVE_BANCA, { associadoId: 7, valor: { nome: 'Banca' }, gravadoEm: 1 });
    await armazenamento.gravarDado(CHAVE_PRODUTOS, { associadoId: 7, valor: [produto(1, true)], gravadoEm: 1 });

    await fila.limpar();
    expect(fila.acoes()).toEqual([]);
    expect(await armazenamento.listarFila()).toEqual([]);
    expect(await armazenamento.lerDado(CHAVE_BANCA)).toBeNull();
    expect(await armazenamento.lerDado(CHAVE_PRODUTOS)).toBeNull();
  });

  it('a fila do armazenamento sai em ordem de chegada', async () => {
    const { armazenamento } = preparar();
    const base = {
      tipo: 'disponibilidade' as const,
      metodo: 'PUT' as const,
      corpo: { disponivel: true },
      estado: 'pendente' as const,
      tentativas: 0,
      proximaTentativa: 0,
      associadoId: 7,
    };
    await armazenamento.adicionarNaFila({ ...base, rota: rota(3), produtoId: 3 });
    await armazenamento.adicionarNaFila({ ...base, rota: rota(1), produtoId: 1 });
    expect((await armazenamento.listarFila()).map((a) => (a.tipo === 'disponibilidade' ? a.produtoId : -1))).toEqual([3, 1]);
  });
});

describe('fila de envio: marcar comunicado como lido (S8)', () => {
  const rotaLeitura = (id: number) => `/api/v1/feirante/comunicados/${id}/leitura`;

  it('sem rede entra como pendente e sai quando a conexão volta, em ordem com os outros tipos', async () => {
    const { fila, backend, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.alternar(1, false);
    await fila.marcarComunicadoLido(30);
    expect(fila.pendentes()).toBe(2);
    expect(fila.idsDeLeituraNaFila()).toEqual([30]);
    expect(backend.match(() => true)).toEqual([]);

    conexao.online.set(true);
    const rodada = fila.processar(true);
    (await pedido(backend, rota(1))).flush(produto(1, false));
    expect(backend.match(rotaLeitura(30))).toEqual([]);
    const leitura = await pedido(backend, rotaLeitura(30));
    expect(leitura.request.method).toBe('POST');
    leitura.flush(null, { status: 204, statusText: 'No Content' });
    await rodada;
    expect(fila.pendentes()).toBe(0);
    expect(fila.idsDeLeituraNaFila()).toEqual([]);
    backend.verify();
  });

  it('tocar de novo no que já está na fila não enfileira outra ação', async () => {
    const { fila, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.marcarComunicadoLido(30);
    await fila.marcarComunicadoLido(30);
    expect(fila.acoes().length).toBe(1);
  });

  it('erro de rede tenta de novo com espera crescente e depois "Falhou"', async () => {
    const { fila, backend } = preparar();
    await fila.iniciar(7);
    const primeira = fila.marcarComunicadoLido(30);
    for (let i = 0; i < ESPERAS_MS.length; i++) {
      const rodada = i === 0 ? primeira : fila.processar(true);
      (await pedido(backend, rotaLeitura(30))).error(new ProgressEvent('error'));
      await rodada;
      expect(fila.acoes()[0].estado).toBe('pendente');
      expect(fila.acoes()[0].tentativas).toBe(i + 1);
    }
    const ultima = fila.processar(true);
    (await pedido(backend, rotaLeitura(30))).error(new ProgressEvent('error'));
    await ultima;
    expect(fila.acoes()[0].estado).toBe('falhou');
  });

  it('404 (retirado ou vencido) descarta em silêncio: sem "Falhou" e a próxima ação segue', async () => {
    const { fila, backend, conexao } = preparar();
    await fila.iniciar(7);
    conexao.online.set(false);
    await fila.marcarComunicadoLido(30);
    await fila.alternar(1, false);
    conexao.online.set(true);
    const rodada = fila.processar(true);
    (await pedido(backend, rotaLeitura(30))).flush(
      { detail: 'Comunicado não encontrado.', codigo: 'COMUNICADO_NAO_ENCONTRADO' },
      { status: 404, statusText: 'Not Found' },
    );
    (await pedido(backend, rota(1))).flush(produto(1, false));
    await rodada;
    expect(fila.acoes()).toEqual([]);
    expect((await TestBed.inject(ArmazenamentoLocal).listarFila()).length).toBe(0);
  });

  it('401 pausa sem perder a ação; o novo login retoma', async () => {
    const { fila, backend } = preparar();
    await fila.iniciar(7);
    const envio = fila.marcarComunicadoLido(30);
    (await pedido(backend, rotaLeitura(30))).flush(
      { detail: 'Sua sessão acabou.', codigo: 'NAO_AUTENTICADO' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await envio;
    expect(fila.pausada()).toBe(true);
    expect(fila.idsDeLeituraNaFila()).toEqual([30]);
    const retomada = fila.iniciar(7);
    (await pedido(backend, rotaLeitura(30))).flush(null, { status: 204, statusText: 'No Content' });
    await retomada;
    expect(fila.pendentes()).toBe(0);
  });
});
