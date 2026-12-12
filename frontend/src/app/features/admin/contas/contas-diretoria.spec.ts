import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { botaoPorTexto, digitar, enviar, estabilizar, texto } from '../../../../testing/ajudas';
import { ContaDaDiretoria } from '../../../core/http/api.service';
import { Contas } from './contas';
import { FluxoContas } from './fluxo-contas';
import { NovaConta } from './nova-conta';

/** F2-S1, critério 19 (T-A12): lista, selos, regras do botão "Desativar", diálogos e nova conta. */

const CONTAS = '/api/v1/admin/contas';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  return { backend: TestBed.inject(HttpTestingController), navegar, fluxo: TestBed.inject(FluxoContas) };
}

const conta = (id: number, nome: string, extra: Partial<ContaDaDiretoria> = {}): ContaDaDiretoria => ({
  id,
  nome,
  email: `${nome.toLowerCase()}@associacao.org`,
  ativa: true,
  deveTrocarSenha: false,
  criadaEm: new Date().toISOString(),
  voce: false,
  ...extra,
});

async function abrirLista(backend: HttpTestingController, contas: ContaDaDiretoria[]) {
  const fixture = TestBed.createComponent(Contas);
  await estabilizar(fixture);
  backend.expectOne(CONTAS).flush(contas);
  await estabilizar(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

function linha(el: HTMLElement, nome: string): HTMLElement {
  const li = Array.from(el.querySelectorAll<HTMLElement>('li')).find((l) => l.querySelector('strong')?.textContent === nome);
  if (!li) {
    throw new Error(`Conta "${nome}" não está na lista`);
  }
  return li;
}

function botoes(li: HTMLElement): string[] {
  return Array.from(li.querySelectorAll('button')).map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
}

describe('T-A12 contas da Diretoria', () => {
  it('mostra nome, e-mail e selos com texto e ícone', async () => {
    const { backend } = preparar();
    const { el } = await abrirLista(backend, [
      conta(1, 'Ana', { voce: true }),
      conta(2, 'Bruna', { deveTrocarSenha: true }),
      conta(3, 'Caio', { ativa: false }),
    ]);
    expect(texto(linha(el, 'Ana'))).toContain('ana@associacao.org');
    expect(texto(linha(el, 'Ana'))).toContain('Ativa');
    expect(texto(linha(el, 'Ana'))).toContain('Você');
    expect(texto(linha(el, 'Bruna'))).toContain('Troca de senha pendente');
    expect(texto(linha(el, 'Caio'))).toContain('Desativada');
    expect(texto(linha(el, 'Caio'))).not.toContain('Troca de senha pendente');
    for (const selo of Array.from(el.querySelectorAll('app-selo-conta'))) {
      expect(selo.querySelector('app-icone')).toBeTruthy();
      expect(selo.textContent?.trim()).not.toBe('');
    }
    expect(texto(el)).toContain('Ninguém desativa a própria conta, e a última conta ativa não pode ser desativada.');
  });

  it('"Desativar" não aparece na própria conta; "Redefinir senha" também não', async () => {
    const { backend } = preparar();
    const { el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    expect(botoes(linha(el, 'Ana'))).toEqual([]);
    expect(botoes(linha(el, 'Bruna'))).toEqual(['Desativar a conta de Bruna', 'Redefinir senha de Bruna']);
  });

  it('"Desativar" não aparece na última conta ativa', async () => {
    const { backend } = preparar();
    const { el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true, ativa: true }), conta(2, 'Bruna', { ativa: false })]);
    expect(el.textContent).not.toContain('Desativar a conta');
    expect(botoes(linha(el, 'Bruna'))).toContain('Reativar a conta de Bruna');
  });

  it('desativar pede confirmação com o texto combinado e recarrega a lista', async () => {
    const { backend, fluxo } = preparar();
    const { fixture, el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    botaoPorTexto(linha(el, 'Bruna'), 'Desativar').click();
    await estabilizar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(texto(dialogo)).toContain('Desativar a conta de Bruna?');
    expect(texto(dialogo)).toContain('Bruna perde o acesso agora, inclusive se estiver usando o sistema. Você pode reativar depois.');

    botaoPorTexto(dialogo, 'Desativar conta').click();
    const req = backend.expectOne(`${CONTAS}/2/ativa`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ ativa: false });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    backend.expectOne(CONTAS).flush([conta(1, 'Ana', { voce: true }), conta(2, 'Bruna', { ativa: false })]);
    await estabilizar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(fluxo.aviso()).toBe('Conta de Bruna desativada.');
    expect(texto(linha(el, 'Bruna'))).toContain('Desativada');
  });

  it('a recusa do servidor (última ativa) aparece no diálogo', async () => {
    const { backend } = preparar();
    const { fixture, el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    botaoPorTexto(linha(el, 'Bruna'), 'Desativar').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Desativar conta').click();
    backend.expectOne(`${CONTAS}/2/ativa`).flush(
      {
        codigo: 'ULTIMA_CONTA_ATIVA',
        detail: 'Esta é a última conta ativa da Diretoria e não pode ser desativada.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await estabilizar(fixture);
    expect(texto(el.querySelector('[role="dialog"]')!)).toContain(
      'Esta é a última conta ativa da Diretoria e não pode ser desativada.',
    );
  });

  it('Cancelar e Esc fecham o diálogo sem chamar a API', async () => {
    const { backend } = preparar();
    const { fixture, el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    botaoPorTexto(linha(el, 'Bruna'), 'Desativar').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('[role="dialog"]')!, 'Cancelar').click();
    await estabilizar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    botaoPorTexto(linha(el, 'Bruna'), 'Desativar').click();
    await estabilizar(fixture);
    el.querySelector('app-dialogo-confirmacao')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await estabilizar(fixture);
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    backend.expectNone(`${CONTAS}/2/ativa`);
  });

  it('reativar não pede confirmação', async () => {
    const { backend, fluxo } = preparar();
    const { fixture, el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna', { ativa: false })]);
    botaoPorTexto(linha(el, 'Bruna'), 'Reativar').click();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    const req = backend.expectOne(`${CONTAS}/2/ativa`);
    expect(req.request.body).toEqual({ ativa: true });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    backend.expectOne(CONTAS).flush([conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    await estabilizar(fixture);
    expect(fluxo.aviso()).toBe('Conta de Bruna reativada. A senha continua a mesma.');
  });

  it('redefinir senha confirma, gera e leva à tela de senha gerada', async () => {
    const { backend, navegar, fluxo } = preparar();
    const { fixture, el } = await abrirLista(backend, [conta(1, 'Ana', { voce: true }), conta(2, 'Bruna')]);
    botaoPorTexto(linha(el, 'Bruna'), 'Redefinir senha').click();
    await estabilizar(fixture);
    const dialogo = el.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(texto(dialogo)).toContain('Redefinir a senha de Bruna?');
    expect(texto(dialogo)).toContain('A senha atual deixa de valer agora e a pessoa sai do sistema.');
    botaoPorTexto(dialogo, 'Redefinir senha').click();
    const req = backend.expectOne(`${CONTAS}/2/senha`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ senhaGerada: 'abcd-efgh-jkmn' });
    await estabilizar(fixture);
    expect(fluxo.senhaGerada()).toEqual({
      nome: 'Bruna',
      email: 'bruna@associacao.org',
      senha: 'abcd-efgh-jkmn',
      contexto: 'redefinicao',
    });
    expect(navegar).toHaveBeenCalledWith('/diretoria/contas/senha-gerada');
  });

  it('sem conexão mostra a mensagem e "Tentar de novo"', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(Contas);
    await estabilizar(fixture);
    backend.expectOne(CONTAS).error(new ProgressEvent('error'), { status: 0 });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    botaoPorTexto(el, 'Tentar de novo').click();
    backend.expectOne(CONTAS).flush([]);
  });
});

describe('T-A12 nova conta', () => {
  async function abrir() {
    const fixture = TestBed.createComponent(NovaConta);
    await estabilizar(fixture);
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('"Gerar senha" é o padrão: cria sem senhaInicial e leva à senha gerada', async () => {
    const { backend, navegar, fluxo } = preparar();
    const { fixture, el } = await abrir();
    expect(botaoPorTexto(el, 'Gerar senha').getAttribute('aria-pressed')).toBe('true');
    digitar(el, 'Nome', ' Bruna Souza ');
    digitar(el, 'E-mail', ' Bruna@Associacao.org ');
    enviar(el);
    const req = backend.expectOne(CONTAS);
    expect(req.request.body).toEqual({ nome: 'Bruna Souza', email: 'bruna@associacao.org' });
    req.flush({ id: 9, senhaGerada: 'abcd-efgh-jkmn' }, { status: 201, statusText: 'Created' });
    await estabilizar(fixture);
    expect(fluxo.senhaGerada()).toEqual({
      nome: 'Bruna Souza',
      email: 'bruna@associacao.org',
      senha: 'abcd-efgh-jkmn',
      contexto: 'cadastro',
    });
    expect(navegar).toHaveBeenCalledWith('/diretoria/contas/senha-gerada');
  });

  it('"Digitar senha" confere a regra na tela e não abre a senha gerada', async () => {
    const { backend, navegar, fluxo } = preparar();
    const { fixture, el } = await abrir();
    botaoPorTexto(el, 'Digitar senha').click();
    await estabilizar(fixture);
    digitar(el, 'Nome', 'Bruna');
    digitar(el, 'E-mail', 'bruna@associacao.org');
    digitar(el, 'Senha inicial', 'curta');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('A senha precisa ter pelo menos 10 caracteres.');
    backend.expectNone(CONTAS);

    digitar(el, 'Senha inicial', 'feira de domingo cedo');
    enviar(el);
    const req = backend.expectOne(CONTAS);
    expect(req.request.body).toEqual({ nome: 'Bruna', email: 'bruna@associacao.org', senhaInicial: 'feira de domingo cedo' });
    req.flush({ id: 9 }, { status: 201, statusText: 'Created' });
    await estabilizar(fixture);
    expect(fluxo.senhaGerada()).toBeNull();
    expect(fluxo.aviso()).toBe('Conta de Bruna criada. Passe a senha pessoalmente.');
    expect(navegar).toHaveBeenCalledWith('/diretoria/contas');
  });

  it('campos vazios e e-mail repetido viram mensagem no campo', async () => {
    const { backend } = preparar();
    const { fixture, el } = await abrir();
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('Informe o nome.');
    expect(texto(el)).toContain('Informe um e-mail válido.');
    backend.expectNone(CONTAS);

    digitar(el, 'Nome', 'Bruna');
    digitar(el, 'E-mail', 'bruna@associacao.org');
    enviar(el);
    backend
      .expectOne(CONTAS)
      .flush({ codigo: 'EMAIL_JA_CADASTRADO', detail: 'Já existe uma conta com este e-mail.' }, { status: 409, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Já existe uma conta com este e-mail.');
  });
});
