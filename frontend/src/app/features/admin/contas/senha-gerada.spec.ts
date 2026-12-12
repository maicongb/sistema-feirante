import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { senhaGeradaGuard } from '../../../app.routes';
import { FluxoContas } from './fluxo-contas';
import { SenhaGerada } from './senha-gerada';

/** F2-S1, critério 19 (T-A13): a senha aparece uma vez, só na memória, e some ao recarregar. */

const DADOS = { nome: 'Bruna', email: 'bruna@associacao.org', senha: 'abcd-efgh-jkmn', contexto: 'cadastro' as const };

describe('T-A13 senha gerada', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('mostra e-mail e senha em destaque, com o aviso, e apaga a senha ao sair', async () => {
    const fluxo = TestBed.inject(FluxoContas);
    fluxo.senhaGerada.set(DADOS);
    const fixture = TestBed.createComponent(SenhaGerada);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.senha')!.textContent?.trim()).toBe('abcd-efgh-jkmn');
    expect(texto(el)).toContain('bruna@associacao.org');
    expect(texto(el)).toContain(
      'Passe esta senha pessoalmente. Ela não será mostrada de novo e o sistema não a envia para ninguém. No primeiro acesso, a pessoa vai trocar a senha.',
    );
    fixture.destroy();
    expect(fluxo.senhaGerada()).toBeNull();
  });

  it('copia a senha e avisa', async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    TestBed.inject(FluxoContas).senhaGerada.set(DADOS);
    const fixture = TestBed.createComponent(SenhaGerada);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Copiar senha').click();
    await estabilizar(fixture);
    expect(escrever).toHaveBeenCalledWith('abcd-efgh-jkmn');
    expect(texto(el)).toContain('Senha copiada.');
    vi.unstubAllGlobals();
  });

  it('a senha não vai para armazenamento nem para a URL', async () => {
    TestBed.inject(FluxoContas).senhaGerada.set(DADOS);
    const fixture = TestBed.createComponent(SenhaGerada);
    await estabilizar(fixture);
    expect(JSON.stringify({ ...localStorage })).not.toContain('abcd-efgh-jkmn');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('abcd-efgh-jkmn');
    expect(location.href).not.toContain('abcd-efgh-jkmn');
  });

  it('recarregar a página (sem senha na memória) volta para a lista', () => {
    const executar = () => {
      const r = TestBed.runInInjectionContext(() => senhaGeradaGuard({} as never, {} as never));
      return r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r;
    };
    expect(executar()).toBe('/diretoria/contas');
    TestBed.inject(FluxoContas).senhaGerada.set(DADOS);
    expect(executar()).toBe(true);
  });
});
