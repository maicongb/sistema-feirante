import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { authInterceptor } from '../http/auth.interceptor';
import { MINHA_CONTA, diretoriaGuard, trocaDeSenhaGuard } from './guards';
import { Perfil, SessaoService } from './sessao.service';

/** F2-S1, critério 17: troca de senha pendente da Diretoria e sessão que cai depois de desativada. */

function sessao(perfil: Perfil, pendente = false) {
  return {
    accessToken: 'token-de-teste',
    expiraEm: new Date(Date.now() + 3_600_000).toISOString(),
    perfil,
    deveTrocarPin: pendente,
  };
}

function filho(url: string): boolean | string {
  const r = TestBed.runInInjectionContext(() => trocaDeSenhaGuard({} as never, { url } as RouterStateSnapshot));
  return r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : (r as boolean);
}

describe('trocaDeSenhaGuard (Diretoria com troca de senha pendente)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('com troca pendente, qualquer tela da Diretoria leva a "Minha conta"', () => {
    TestBed.inject(SessaoService).entrar(sessao('DIRETORIA', true));
    expect(filho('/diretoria/associados')).toBe(MINHA_CONTA);
    expect(filho('/diretoria/contas')).toBe(MINHA_CONTA);
    expect(filho(MINHA_CONTA)).toBe(true);
  });

  it('sem pendência, todas abrem, e "Minha conta" continua acessível', () => {
    TestBed.inject(SessaoService).entrar(sessao('DIRETORIA'));
    expect(filho('/diretoria/associados')).toBe(true);
    expect(filho(MINHA_CONTA)).toBe(true);
  });

  it('sem sessão da Diretoria vai à entrada da Diretoria', () => {
    expect(filho(MINHA_CONTA)).toBe('/diretoria/entrar');
    TestBed.inject(SessaoService).entrar(sessao('FEIRANTE', true));
    expect(filho(MINHA_CONTA)).toBe('/diretoria/entrar');
  });

  it('o guarda da área continua só conferindo a sessão (a pendência é dos filhos)', () => {
    TestBed.inject(SessaoService).entrar(sessao('DIRETORIA', true));
    const r = TestBed.runInInjectionContext(() => diretoriaGuard({} as never, {} as never));
    expect(r).toBe(true);
  });
});

describe('interceptor e as contas da Diretoria', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let sessoes: SessaoService;
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    sessoes = TestBed.inject(SessaoService);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => backend.verify());

  it('conta desativada: o 401 seguinte volta para a entrada da Diretoria com "Sua sessão acabou. Entre de novo."', () => {
    sessoes.entrar(sessao('DIRETORIA'));
    sessoes.emailDaEntrada = 'bruna@associacao.org';
    http.get('/api/v1/admin/associados').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/v1/admin/associados')
      .flush({ codigo: 'NAO_AUTENTICADO' }, { status: 401, statusText: 'Unauthorized' });
    expect(sessoes.sessao()).toBeNull();
    expect(sessoes.emailDaEntrada).toBeNull();
    expect(sessoes.aviso()).toBe('Sua sessão acabou. Entre de novo.');
    expect(navegar).toHaveBeenCalledWith('/diretoria/entrar');
  });

  it('403 TROCA_DE_SENHA_PENDENTE marca a pendência e leva a "Minha conta"', () => {
    sessoes.entrar(sessao('DIRETORIA'));
    http.get('/api/v1/admin/contas').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/v1/admin/contas')
      .flush({ codigo: 'TROCA_DE_SENHA_PENDENTE' }, { status: 403, statusText: 'Forbidden' });
    expect(sessoes.sessao()?.deveTrocarPin).toBe(true);
    expect(navegar).toHaveBeenCalledWith(MINHA_CONTA);
  });

  it('outro 403 não mexe na sessão', () => {
    sessoes.entrar(sessao('DIRETORIA'));
    http.get('/api/v1/admin/contas').subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/admin/contas').flush({ codigo: 'ACESSO_NEGADO' }, { status: 403, statusText: 'Forbidden' });
    expect(sessoes.sessao()?.deveTrocarPin).toBe(false);
    expect(navegar).not.toHaveBeenCalled();
  });

  it('a troca de senha leva o token; o login não', () => {
    sessoes.entrar(sessao('DIRETORIA', true));
    http.put('/api/v1/auth/senha', {}).subscribe();
    http.post('/api/v1/auth/diretoria/login', {}).subscribe();
    expect(backend.expectOne('/api/v1/auth/senha').request.headers.get('Authorization')).toBe('Bearer token-de-teste');
    expect(backend.expectOne('/api/v1/auth/diretoria/login').request.headers.has('Authorization')).toBe(false);
  });
});
