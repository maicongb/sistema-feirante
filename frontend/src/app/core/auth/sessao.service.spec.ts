import { TestBed } from '@angular/core/testing';
import { SessaoService } from './sessao.service';

/** F2-S1, critério 17: a pendência da troca de senha sobrevive ao recarregar; o e-mail e a senha nunca são guardados. */
describe('SessaoService (Diretoria)', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  const sessao = {
    accessToken: 'token-de-teste',
    expiraEm: new Date(Date.now() + 3_600_000).toISOString(),
    perfil: 'DIRETORIA' as const,
    deveTrocarPin: true,
  };

  it('guarda a pendência da troca, mas nunca o e-mail da entrada', () => {
    const sessoes = TestBed.inject(SessaoService);
    sessoes.entrar(sessao);
    sessoes.emailDaEntrada = 'bruna@associacao.org';
    const guardado = localStorage.getItem('feira.sessao') ?? '';
    expect(guardado).toContain('"deveTrocarPin":true');
    expect(guardado).not.toContain('bruna@associacao.org');
    expect(guardado).not.toMatch(/senha/i);
  });

  it('a pendência volta depois de recarregar a página; o e-mail não', () => {
    const primeira = TestBed.inject(SessaoService);
    primeira.entrar(sessao);
    primeira.emailDaEntrada = 'bruna@associacao.org';
    const recarregada = TestBed.runInInjectionContext(() => new SessaoService());
    expect(recarregada.sessao()?.deveTrocarPin).toBe(true);
    expect(recarregada.emailDaEntrada).toBeNull();
  });

  it('sair apaga o e-mail da memória', () => {
    const sessoes = TestBed.inject(SessaoService);
    sessoes.entrar(sessao);
    sessoes.emailDaEntrada = 'bruna@associacao.org';
    sessoes.sair();
    expect(sessoes.emailDaEntrada).toBeNull();
    expect(localStorage.getItem('feira.sessao')).toBeNull();
  });
});
