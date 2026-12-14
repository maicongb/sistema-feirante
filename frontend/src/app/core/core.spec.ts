import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { diretoriaGuard, feiranteGuard, trocaDePinGuard } from './auth/guards';
import { AVISO_MUITO_TEMPO_SEM_SERVIDOR, LIMITE_SEM_SERVIDOR_MS, Perfil, SessaoService } from './auth/sessao.service';
import { ArmazenamentoLocal, CHAVE_BANCA, CHAVE_DONO_DA_FILA, CHAVE_RESERVAS } from './offline/armazenamento-local';
import { authInterceptor } from './http/auth.interceptor';
import { paraErroApi } from './http/erro-api';

function sessaoValida(perfil: Perfil, deveTrocarPin = false) {
  return {
    accessToken: 'token-de-teste',
    expiraEm: new Date(Date.now() + 3_600_000).toISOString(),
    perfil,
    deveTrocarPin,
  };
}

function executar(guard: typeof feiranteGuard): boolean | string {
  const r = TestBed.runInInjectionContext(() => guard({} as never, {} as never));
  return r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : (r as boolean);
}

describe('guards', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('feirante sem sessão vai para /entrar', () => {
    expect(executar(feiranteGuard)).toBe('/entrar');
  });

  it('REQ-11: com troca de PIN pendente, qualquer tela do feirante leva a /trocar-pin', () => {
    TestBed.inject(SessaoService).entrar(sessaoValida('FEIRANTE', true));
    expect(executar(feiranteGuard)).toBe('/trocar-pin');
    expect(executar(trocaDePinGuard)).toBe(true);
  });

  it('depois da troca, /trocar-pin leva à carteirinha', () => {
    TestBed.inject(SessaoService).entrar(sessaoValida('FEIRANTE', false));
    expect(executar(feiranteGuard)).toBe(true);
    expect(executar(trocaDePinGuard)).toBe('/carteirinha');
  });

  it('REQ-16: feirante em /diretoria/* é levado à entrada da Diretoria', () => {
    TestBed.inject(SessaoService).entrar(sessaoValida('FEIRANTE'));
    expect(executar(diretoriaGuard)).toBe('/diretoria/entrar');
  });

  it('sem sessão em /diretoria/* vai à entrada da Diretoria', () => {
    expect(executar(diretoriaGuard)).toBe('/diretoria/entrar');
  });

  it('a Diretoria entra nas telas da Diretoria, mas não nas do feirante', () => {
    TestBed.inject(SessaoService).entrar(sessaoValida('DIRETORIA'));
    expect(executar(diretoriaGuard)).toBe(true);
    expect(executar(feiranteGuard)).toBe('/entrar');
  });

  it('token vencido limpa a sessão e pede nova entrada', () => {
    const sessoes = TestBed.inject(SessaoService);
    sessoes.entrar({ ...sessaoValida('FEIRANTE'), expiraEm: new Date(Date.now() - 1000).toISOString() });
    expect(executar(feiranteGuard)).toBe('/entrar');
    expect(sessoes.sessao()).toBeNull();
    expect(sessoes.aviso()).toBe('Sua sessão acabou. Entre de novo.');
  });

  it('SEG-03: feirante há mais de 7 dias sem falar com o servidor entra de novo', () => {
    const sessoes = TestBed.inject(SessaoService);
    sessoes.entrar({ ...sessaoValida('FEIRANTE'), confirmadaEm: Date.now() - LIMITE_SEM_SERVIDOR_MS - 1000 });
    expect(executar(feiranteGuard)).toBe('/entrar');
    expect(sessoes.sessao()).toBeNull();
    expect(sessoes.aviso()).toBe(AVISO_MUITO_TEMPO_SEM_SERVIDOR);
  });

  it('SEG-03: dentro dos 7 dias a sessão segue sem rede', () => {
    TestBed.inject(SessaoService).entrar({ ...sessaoValida('FEIRANTE'), confirmadaEm: Date.now() - LIMITE_SEM_SERVIDOR_MS + 60_000 });
    expect(executar(feiranteGuard)).toBe(true);
  });
});

describe('SEG-03: dados do feirante no aparelho', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  async function guardarDados(armazenamento: ArmazenamentoLocal): Promise<void> {
    for (const chave of [CHAVE_BANCA, CHAVE_RESERVAS, CHAVE_DONO_DA_FILA]) {
      await armazenamento.gravarDado(chave, { associadoId: 7, valor: chave, gravadoEm: Date.now() });
    }
  }

  it('sessão que acaba apaga banca e reservas, mas guarda o dono da fila', async () => {
    const sessoes = TestBed.inject(SessaoService);
    const armazenamento = TestBed.inject(ArmazenamentoLocal);
    sessoes.entrar(sessaoValida('FEIRANTE'));
    await guardarDados(armazenamento);
    let limpou = false;
    sessoes.aoEncerrar(() => (limpou = true));

    sessoes.expirar();
    await armazenamento.listarFila();

    expect(limpou).toBe(true);
    expect(await armazenamento.lerDado(CHAVE_BANCA)).toBeNull();
    expect(await armazenamento.lerDado(CHAVE_RESERVAS)).toBeNull();
    expect((await armazenamento.lerDado<string>(CHAVE_DONO_DA_FILA))?.valor).toBe(CHAVE_DONO_DA_FILA);
  });

  it('a resposta do servidor renova a contagem dos 7 dias', () => {
    const sessoes = TestBed.inject(SessaoService);
    const antiga = Date.now() - 3 * 24 * 60 * 60 * 1000;
    sessoes.entrar({ ...sessaoValida('FEIRANTE'), confirmadaEm: antiga });
    sessoes.confirmar();
    expect(sessoes.sessao()?.confirmadaEm).toBeGreaterThan(antiga);
    expect(JSON.parse(localStorage.getItem('feira.sessao') ?? '{}').confirmadaEm).toBe(sessoes.sessao()?.confirmadaEm);
  });
});

describe('sessão', () => {
  beforeEach(() => localStorage.clear());

  it('guarda só o token, nunca PIN, senha ou telefone', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const sessoes = TestBed.inject(SessaoService);
    sessoes.telefoneDaEntrada = '(11) 98765-4321';
    sessoes.entrar(sessaoValida('FEIRANTE'));
    const guardado = localStorage.getItem('feira.sessao') ?? '';
    expect(guardado).toContain('token-de-teste');
    expect(guardado).not.toMatch(/98765|"pin"|senha/i);
    sessoes.sair();
    expect(localStorage.getItem('feira.sessao')).toBeNull();
    expect(sessoes.telefoneDaEntrada).toBeNull();
  });
});

describe('interceptor e erros da API', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let sessoes: SessaoService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    sessoes = TestBed.inject(SessaoService);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  it('põe o token só nas chamadas à API', () => {
    sessoes.entrar(sessaoValida('FEIRANTE'));
    http.get('/api/v1/feirante/carteirinha').subscribe();
    http.get('/ngsw.json').subscribe();
    expect(backend.expectOne('/api/v1/feirante/carteirinha').request.headers.get('Authorization')).toBe(
      'Bearer token-de-teste',
    );
    expect(backend.expectOne('/ngsw.json').request.headers.has('Authorization')).toBe(false);
  });

  it('login nunca leva token, nem com sessão guardada (login silencioso depois de trocar o PIN)', () => {
    sessoes.entrar(sessaoValida('FEIRANTE'));
    http.post('/api/v1/auth/feirante/login', {}).subscribe();
    http.post('/api/v1/auth/diretoria/login', {}).subscribe();
    http.put('/api/v1/auth/pin', {}).subscribe();
    const login = backend.expectOne('/api/v1/auth/feirante/login').request;
    const loginDiretoria = backend.expectOne('/api/v1/auth/diretoria/login').request;
    const trocaDePin = backend.expectOne('/api/v1/auth/pin').request;
    expect(login.headers.has('Authorization')).toBe(false);
    expect(loginDiretoria.headers.has('Authorization')).toBe(false);
    expect(trocaDePin.headers.get('Authorization')).toBe('Bearer token-de-teste');
  });

  it('SEG-03: resposta autenticada conta como contato com o servidor', () => {
    const antiga = Date.now() - 2 * 24 * 60 * 60 * 1000;
    sessoes.entrar({ ...sessaoValida('FEIRANTE'), confirmadaEm: antiga });
    http.get('/api/v1/public/vitrine').subscribe();
    backend.expectOne('/api/v1/public/vitrine').flush({});
    expect(sessoes.sessao()?.confirmadaEm).toBe(antiga);
    http.get('/api/v1/feirante/carteirinha').subscribe();
    backend.expectOne('/api/v1/feirante/carteirinha').flush({});
    expect(sessoes.sessao()?.confirmadaEm).toBeGreaterThan(antiga);
  });

  it('401 de sessão encerrada limpa a sessão e leva à entrada certa', () => {
    sessoes.entrar(sessaoValida('FEIRANTE'));
    http.get('/api/v1/feirante/carteirinha').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/v1/feirante/carteirinha')
      .flush({ codigo: 'NAO_AUTENTICADO' }, { status: 401, statusText: 'Unauthorized' });
    expect(sessoes.sessao()).toBeNull();
    expect(sessoes.aviso()).toBe('Sua sessão acabou. Entre de novo.');
    expect(router.navigateByUrl).toHaveBeenCalledWith('/entrar');
  });

  it('401 de PIN atual errado não derruba a sessão', () => {
    sessoes.entrar(sessaoValida('FEIRANTE'));
    http.put('/api/v1/auth/pin', {}).subscribe({ error: () => undefined });
    backend
      .expectOne('/api/v1/auth/pin')
      .flush({ codigo: 'CREDENCIAIS_INVALIDAS' }, { status: 401, statusText: 'Unauthorized' });
    expect(sessoes.sessao()).not.toBeNull();
  });

  it('traduz 401, 423, 429, 5xx e falta de rede em português simples', () => {
    const http401 = new Error();
    expect(http401).toBeTruthy();
    http.post('/api/v1/auth/feirante/login', {}).subscribe({
      error: (e: unknown) => expect(paraErroApi(e).mensagem).toBe('Telefone ou PIN inválidos'),
    });
    backend
      .expectOne('/api/v1/auth/feirante/login')
      .flush({ detail: 'Telefone ou PIN inválidos', codigo: 'CREDENCIAIS_INVALIDAS' }, { status: 401, statusText: 'x' });

    http.post('/api/v1/auth/feirante/login', {}).subscribe({
      error: (e: unknown) => expect(paraErroApi(e).mensagem).toBe('Muitas tentativas. Tente de novo em 15 minutos.'),
    });
    backend
      .expectOne('/api/v1/auth/feirante/login')
      .flush({ detail: 'Muitas tentativas. Tente de novo em 15 minutos.' }, { status: 423, statusText: 'x' });

    http.post('/api/v1/auth/feirante/login', {}).subscribe({
      error: (e: unknown) =>
        expect(paraErroApi(e).mensagem).toBe('Muitas tentativas. Aguarde um pouco e tente de novo.'),
    });
    backend.expectOne('/api/v1/auth/feirante/login').flush(null, { status: 429, statusText: 'x' });

    http.get('/api/v1/feirante/carteirinha').subscribe({
      error: (e: unknown) =>
        expect(paraErroApi(e).mensagem).toBe('Algo deu errado. Tente de novo em instantes.'),
    });
    backend.expectOne('/api/v1/feirante/carteirinha').flush('boom', { status: 500, statusText: 'x' });

    http.get('/api/v1/feirante/carteirinha').subscribe({
      error: (e: unknown) => {
        const erro = paraErroApi(e);
        expect(erro.semConexao).toBe(true);
        expect(erro.mensagem).toBe('Sem conexão. Tente novamente.');
      },
    });
    backend.expectOne('/api/v1/feirante/carteirinha').error(new ProgressEvent('error'));
  });
});
