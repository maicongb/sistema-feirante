import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { campoPorRotulo, digitar, enviar, estabilizar, texto } from '../../../../testing/ajudas';
import { SessaoService } from '../../../core/auth/sessao.service';
import { FluxoAssociado } from '../associados/fluxo-associado';
import { EntrarDiretoria } from '../entrar/entrar-diretoria';
import { TrocarSenha } from './trocar-senha';

/** F2-S1, critério 18 (T-A11) e a ida para "Minha conta" depois do login. */

const futuro = () => new Date(Date.now() + 1e7).toISOString();

function preparar(pendente: boolean) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const sessoes = TestBed.inject(SessaoService);
  sessoes.entrar({ accessToken: 'velho', expiraEm: futuro(), perfil: 'DIRETORIA', deveTrocarPin: pendente });
  sessoes.emailDaEntrada = 'bruna@associacao.org';
  return { backend: TestBed.inject(HttpTestingController), navegar, sessoes };
}

async function abrir() {
  const fixture = TestBed.createComponent(TrocarSenha);
  await estabilizar(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

function preencher(el: HTMLElement, atual: string, nova: string, repeticao = nova) {
  digitar(el, 'Senha atual', atual);
  digitar(el, 'Senha nova', nova);
  digitar(el, 'Repita a senha nova', repeticao);
}

describe('T-A1 entrar com troca de senha pendente', () => {
  it('login com deveTrocarSenha leva a "Minha conta" e guarda o e-mail só na memória', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(EntrarDiretoria);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'E-mail', 'bruna@associacao.org');
    digitar(el, 'Senha', 'abcd-efgh-jkmn');
    enviar(el);
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/auth/diretoria/login')
      .flush({ accessToken: 't', expiraEm: futuro(), deveTrocarSenha: true });
    await estabilizar(fixture);
    const sessoes = TestBed.inject(SessaoService);
    expect(sessoes.sessao()?.deveTrocarPin).toBe(true);
    expect(sessoes.emailDaEntrada).toBe('bruna@associacao.org');
    expect(localStorage.getItem('feira.sessao')).not.toContain('bruna@associacao.org');
    expect(navegar).toHaveBeenCalledWith('/diretoria/minha-conta');
  });
});

describe('T-A11 Minha conta: trocar senha', () => {
  it('mostra a regra antes do envio e o aviso de troca pendente', async () => {
    preparar(true);
    const { el } = await abrir();
    expect(texto(el)).toContain('Antes de continuar, troque a senha que você recebeu.');
    expect(texto(el)).toContain('Pelo menos 10 caracteres. Uma frase curta é uma boa senha.');
    expect(campoPorRotulo(el, 'Senha nova').type).toBe('password');
  });

  it('sem pendência, não mostra o aviso', async () => {
    preparar(false);
    const { el } = await abrir();
    expect(texto(el)).not.toContain('Antes de continuar');
  });

  it('barra na tela: senha curta, confirmação diferente e senha nova igual à atual', async () => {
    const { backend } = preparar(true);
    const { fixture, el } = await abrir();
    preencher(el, 'abcd-efgh-jkmn', 'curta-123', 'curta-123');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('A senha precisa ter pelo menos 10 caracteres.');

    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo', 'feira de domingo tarde');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('As duas senhas novas precisam ser iguais.');

    preencher(el, 'feira de domingo cedo', 'feira de domingo cedo');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('A senha nova precisa ser diferente da atual.');
    backend.expectNone('/api/v1/auth/senha');
  });

  it('acentos e espaços contam como caracteres, como no servidor', async () => {
    const { backend } = preparar(false);
    const { el } = await abrir();
    preencher(el, 'abcd-efgh-jkmn', 'maçã é bôa');
    enviar(el);
    expect(backend.expectOne('/api/v1/auth/senha').request.body).toEqual({
      senhaAtual: 'abcd-efgh-jkmn',
      senhaNova: 'maçã é bôa',
    });
  });

  it('com pendência: troca, entra de novo com a senha nova e segue para Associados', async () => {
    const { backend, navegar, sessoes } = preparar(true);
    const { fixture, el } = await abrir();
    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo');
    enviar(el);
    const troca = backend.expectOne('/api/v1/auth/senha');
    expect(troca.request.method).toBe('PUT');
    troca.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    const login = backend.expectOne('/api/v1/auth/diretoria/login');
    expect(login.request.body).toEqual({ email: 'bruna@associacao.org', senha: 'feira de domingo cedo' });
    login.flush({ accessToken: 'novo', expiraEm: futuro(), deveTrocarSenha: false });
    await estabilizar(fixture);
    expect(sessoes.sessao()?.accessToken).toBe('novo');
    expect(sessoes.sessao()?.deveTrocarPin).toBe(false);
    expect(TestBed.inject(FluxoAssociado).aviso()).toBe('Senha trocada.');
    expect(navegar).toHaveBeenCalledWith('/diretoria/associados');
    expect(campoPorRotulo(el, 'Senha nova').value).toBe('');
  });

  it('sem pendência: troca e fica na tela com "Senha trocada"', async () => {
    const { backend, navegar } = preparar(false);
    const { fixture, el } = await abrir();
    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo');
    enviar(el);
    backend.expectOne('/api/v1/auth/senha').flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    backend
      .expectOne('/api/v1/auth/diretoria/login')
      .flush({ accessToken: 'novo', expiraEm: futuro(), deveTrocarSenha: false });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Senha trocada.');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('sem o e-mail na memória (página recarregada), pede para entrar com a senha nova', async () => {
    const { backend, navegar, sessoes } = preparar(true);
    sessoes.emailDaEntrada = null;
    const { fixture, el } = await abrir();
    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo');
    enviar(el);
    backend.expectOne('/api/v1/auth/senha').flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    expect(sessoes.sessao()).toBeNull();
    expect(sessoes.aviso()).toBe('Senha trocada. Entre com a senha nova.');
    expect(navegar).toHaveBeenCalledWith('/diretoria/entrar');
  });

  it('erros 401, 422 e 423 viram mensagem ao lado do campo', async () => {
    const { backend } = preparar(true);
    const { fixture, el } = await abrir();

    preencher(el, 'errada-errada', 'feira de domingo cedo');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/senha')
      .flush({ codigo: 'CREDENCIAIS_INVALIDAS', detail: 'Senha atual incorreta.' }, { status: 401, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Senha atual incorreta.');

    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/senha')
      .flush({ codigo: 'SENHA_FRACA', detail: 'A senha pode ter no máximo 128 caracteres.' }, { status: 422, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('A senha pode ter no máximo 128 caracteres.');

    preencher(el, 'abcd-efgh-jkmn', 'feira de domingo cedo');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/senha')
      .flush(
        { codigo: 'CONTA_BLOQUEADA', detail: 'Muitas tentativas. Tente de novo em 15 minutos.' },
        { status: 423, statusText: 'x' },
      );
    await estabilizar(fixture);
    expect(texto(el)).toContain('Muitas tentativas. Tente de novo em 15 minutos.');
  });
});
