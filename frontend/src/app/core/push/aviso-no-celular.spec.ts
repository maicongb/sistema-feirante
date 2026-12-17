import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SwPush } from '@angular/service-worker';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessaoService } from '../auth/sessao.service';
import { AvisoNoCelular, CHAVE_ENDERECO_DO_AVISO } from './aviso-no-celular';

const URL = '/api/v1/feirante/push';
const ENDERECO = 'https://fcm.googleapis.com/fcm/send/abc';

async function folga(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url: string, metodo = 'GET'): Promise<TestRequest> {
  for (let i = 0; i < 300; i++) {
    const achados = backend.match((r) => r.url === url && r.method === metodo);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`Nenhum pedido ${metodo} ${url}`);
}

function inscricao(endpoint = ENDERECO) {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'chave-do-aparelho', auth: 'segredo' } }),
  } as unknown as PushSubscription;
}

/** Service worker falso: só o que o serviço usa. */
function swFalso(inscrito: PushSubscription | null = null, habilitado = true) {
  const subscription = new BehaviorSubject<PushSubscription | null>(inscrito);
  return {
    isEnabled: habilitado,
    subscription,
    requestSubscription: vi.fn(async () => {
      const nova = inscricao();
      subscription.next(nova);
      return nova;
    }),
    unsubscribe: vi.fn(async () => subscription.next(null)),
  };
}

function preparar(sw: ReturnType<typeof swFalso>, extras: { permissao?: string; push?: boolean } = {}) {
  vi.stubGlobal('Notification', { permission: extras.permissao ?? 'default' });
  if (extras.push !== false) {
    vi.stubGlobal('PushManager', class {});
  } else {
    // 'in window' precisa ser falso: remove a propriedade que o ambiente tenha.
    vi.stubGlobal('PushManager', undefined);
    Reflect.deleteProperty(globalThis, 'PushManager');
  }
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SwPush, useValue: sw }],
  });
  return { servico: TestBed.inject(AvisoNoCelular), backend: TestBed.inject(HttpTestingController) };
}

function sessaoDoFeirante(token = 'token-do-feirante') {
  TestBed.inject(SessaoService).entrar({
    accessToken: token,
    expiraEm: new Date(Date.now() + 1e7).toISOString(),
    perfil: 'FEIRANTE',
    deveTrocarPin: false,
  });
}

describe('AvisoNoCelular', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('navegador sem push: o cartão não aparece', async () => {
    const { servico } = preparar(swFalso(), { push: false });
    await servico.carregar();
    expect(servico.estado()).toBe('indisponivel');
  });

  it('service worker desligado (desenvolvimento): indisponível, sem chamar o servidor', async () => {
    const { servico, backend } = preparar(swFalso(null, false));
    await servico.carregar();
    expect(servico.estado()).toBe('indisponivel');
    backend.expectNone(`${URL}/chave`);
  });

  it('iPhone fora da tela inicial: manda instalar o app', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)');
    const { servico } = preparar(swFalso());
    await servico.carregar();
    expect(servico.estado()).toBe('instalar-no-iphone');
  });

  it('servidor sem as chaves (404): indisponível; sem rede: oferece tentar de novo', async () => {
    const { servico, backend } = preparar(swFalso());
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ detail: 'desligado' }, { status: 404, statusText: 'Not Found' });
    await carga;
    expect(servico.estado()).toBe('indisponivel');

    const outra = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).error(new ProgressEvent('error'));
    await outra;
    expect(servico.estado()).toBe('sem-conexao');
  });

  it('permissão negada no navegador: bloqueado', async () => {
    const { servico, backend } = preparar(swFalso(), { permissao: 'denied' });
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    expect(servico.estado()).toBe('bloqueado');
  });

  it('ativar: pede a inscrição com a chave do servidor, manda para a conta e guarda o endereço', async () => {
    const sw = swFalso();
    const { servico, backend } = preparar(sw);
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    expect(servico.estado()).toBe('desligado');

    const ativar = servico.ativar();
    const req = await pedido(backend, `${URL}/inscricao`, 'PUT');
    expect(sw.requestSubscription).toHaveBeenCalledWith({ serverPublicKey: 'CHAVE' });
    expect(req.request.body).toEqual({ endpoint: ENDERECO, chaves: { p256dh: 'chave-do-aparelho', auth: 'segredo' } });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await ativar;
    expect(servico.estado()).toBe('ligado');
    expect(servico.mensagem()).toContain('Avisos ativados');
    expect(localStorage.getItem(CHAVE_ENDERECO_DO_AVISO)).toBe(ENDERECO);
  });

  it('ativar e a pessoa recusar a permissão: bloqueado, ou pede para escolher Permitir', async () => {
    const sw = swFalso();
    const { servico, backend } = preparar(sw);
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;

    sw.requestSubscription.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    await servico.ativar();
    expect(servico.estado()).toBe('desligado');
    expect(servico.mensagem()).toContain('Permitir');

    sw.requestSubscription.mockImplementationOnce(async () => {
      vi.stubGlobal('Notification', { permission: 'denied' });
      throw new Error('negado');
    });
    await servico.ativar();
    expect(servico.estado()).toBe('bloqueado');
  });

  it('já inscrito: aparece ligado e o servidor recebe o aparelho de novo (celular emprestado)', async () => {
    const { servico, backend } = preparar(swFalso(inscricao()), { permissao: 'granted' });
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    expect(servico.estado()).toBe('ligado');
    (await pedido(backend, `${URL}/inscricao`, 'PUT')).flush(null, { status: 204, statusText: 'No Content' });
    await folga();
    expect(localStorage.getItem(CHAVE_ENDERECO_DO_AVISO)).toBe(ENDERECO);
  });

  it('desativar: tira o aparelho do servidor, cancela no navegador e esquece o endereço', async () => {
    const sw = swFalso(inscricao());
    const { servico, backend } = preparar(sw, { permissao: 'granted' });
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    (await pedido(backend, `${URL}/inscricao`, 'PUT')).flush(null, { status: 204, statusText: 'No Content' });
    await folga();

    const desativar = servico.desativar();
    const req = await pedido(backend, `${URL}/inscricao/remocao`, 'POST');
    expect(req.request.body).toEqual({ endpoint: ENDERECO });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await desativar;
    expect(sw.unsubscribe).toHaveBeenCalled();
    expect(servico.estado()).toBe('desligado');
    expect(localStorage.getItem(CHAVE_ENDERECO_DO_AVISO)).toBeNull();
  });

  it('testar: avisa que foi enviado, e mostra o motivo quando o servidor recusa', async () => {
    const { servico, backend } = preparar(swFalso(inscricao()), { permissao: 'granted' });
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    (await pedido(backend, `${URL}/inscricao`, 'PUT')).flush(null, { status: 204, statusText: 'No Content' });

    const teste = servico.testar();
    (await pedido(backend, `${URL}/teste`, 'POST')).flush({ aparelhos: 1 });
    await teste;
    expect(servico.mensagem()).toContain('Aviso de teste enviado');

    const outro = servico.testar();
    (await pedido(backend, `${URL}/teste`, 'POST')).flush(
      { detail: 'Espere alguns segundos para testar de novo.' },
      { status: 429, statusText: 'Too Many Requests' },
    );
    await outro;
    expect(servico.mensagem()).toBeTruthy();
    expect(servico.ocupado()).toBe(false);
  });

  it('sair da conta tira este aparelho do servidor com o token que ainda valia, e cancela no navegador', async () => {
    const sw = swFalso(inscricao());
    const { servico, backend } = preparar(sw, { permissao: 'granted' });
    const carga = servico.carregar();
    (await pedido(backend, `${URL}/chave`)).flush({ chavePublica: 'CHAVE' });
    await carga;
    (await pedido(backend, `${URL}/inscricao`, 'PUT')).flush(null, { status: 204, statusText: 'No Content' });
    await folga();
    sessaoDoFeirante('token-do-feirante');
    const busca = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', busca);

    TestBed.inject(SessaoService).sair();

    expect(busca).toHaveBeenCalledTimes(1);
    const chamada = busca.mock.calls[0] as unknown as [string, RequestInit];
    expect(chamada[0]).toBe(`${URL}/inscricao/remocao`);
    expect(chamada[1].method).toBe('POST');
    expect(chamada[1].keepalive).toBe(true);
    expect((chamada[1].headers as Record<string, string>)['Authorization']).toBe('Bearer token-do-feirante');
    expect(JSON.parse(chamada[1].body as string)).toEqual({ endpoint: ENDERECO });
    expect(sw.unsubscribe).toHaveBeenCalled();
    expect(localStorage.getItem(CHAVE_ENDERECO_DO_AVISO)).toBeNull();
    expect(servico.estado()).toBe('carregando');
  });

  it('sair sem nunca ter ativado os avisos não chama o servidor', async () => {
    const { servico } = preparar(swFalso());
    sessaoDoFeirante();
    const busca = vi.fn();
    vi.stubGlobal('fetch', busca);
    TestBed.inject(SessaoService).sair();
    expect(busca).not.toHaveBeenCalled();
    expect(servico.estado()).toBe('carregando');
  });
});
