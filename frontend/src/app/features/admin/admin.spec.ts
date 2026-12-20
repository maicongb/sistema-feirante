import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, digitar, enviar, estabilizar, texto } from '../../../testing/ajudas';
import { pinGeradoGuard } from '../../app.routes';
import { SessaoService } from '../../core/auth/sessao.service';
import { EntrarDiretoria } from './entrar/entrar-diretoria';
import { FluxoAssociado } from './associados/fluxo-associado';
import { ListaAssociados } from './associados/lista-associados';
import { NovoAssociado } from './associados/novo-associado';
import { PinGerado } from './associados/pin-gerado';

const ADMIN = '/api/v1/admin/associados';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  return {
    backend: TestBed.inject(HttpTestingController),
    navegar,
    fluxo: TestBed.inject(FluxoAssociado),
    sessoes: TestBed.inject(SessaoService),
  };
}

const resumo = (id: number, nome: string, status = 'ativo', extra: Record<string, unknown> = {}) => ({
  id,
  nome,
  telefone: '+5511987654321',
  status,
  criadoEm: new Date().toISOString(),
  valorEmAberto: 0,
  valorVencido: 0,
  emAtraso: false,
  ...extra,
});

describe('T-A1 entrar (Diretoria)', () => {
  it('entra com e-mail e senha e abre a lista de associados', async () => {
    const { backend, navegar, sessoes } = preparar();
    const fixture = TestBed.createComponent(EntrarDiretoria);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'E-mail', 'diretoria@associacao.org');
    digitar(el, 'Senha', 'uma-senha-longa-123');
    enviar(el);
    const req = backend.expectOne('/api/v1/auth/diretoria/login');
    expect(req.request.body).toEqual({ email: 'diretoria@associacao.org', senha: 'uma-senha-longa-123' });
    req.flush({ accessToken: 't', expiraEm: new Date(Date.now() + 1e7).toISOString() });
    await estabilizar(fixture);
    expect(sessoes.sessao()?.perfil).toBe('DIRETORIA');
    expect(navegar).toHaveBeenCalledWith('/diretoria/associados');
  });

  it('mostra erro genérico e bloqueio, e a falta de conexão', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarDiretoria);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'E-mail', 'diretoria@associacao.org');
    digitar(el, 'Senha', 'errada-errada-123');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/diretoria/login')
      .flush({ detail: 'E-mail ou senha inválidos' }, { status: 401, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('E-mail ou senha inválidos');

    digitar(el, 'Senha', 'errada-errada-123');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/diretoria/login')
      .flush({ detail: 'Muitas tentativas. Tente de novo em 15 minutos.' }, { status: 423, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Muitas tentativas. Tente de novo em 15 minutos.');

    digitar(el, 'Senha', 'errada-errada-123');
    enviar(el);
    backend.expectOne('/api/v1/auth/diretoria/login').error(new ProgressEvent('error'));
    await estabilizar(fixture);
    expect(texto(el)).toContain('Sem conexão. Para entrar é preciso internet.');
  });
});

describe('T-A3 novo associado', () => {
  it('REQ-02: "Gerar PIN" cadastra sem pinInicial e leva à tela de PIN gerado', async () => {
    const { backend, navegar, fluxo } = preparar();
    const fixture = TestBed.createComponent(NovoAssociado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Nome', '  Maria Feirante ');
    digitar(el, 'Telefone', '11987654321');
    enviar(el);
    const req = backend.expectOne(ADMIN);
    expect(req.request.body).toEqual({ nome: 'Maria Feirante', telefone: '(11) 98765-4321' });
    req.flush({ ...resumo(1, 'Maria Feirante'), pinGerado: '483915' }, { status: 201, statusText: 'Created' });
    await estabilizar(fixture);
    expect(fluxo.pinGerado()).toEqual({ nome: 'Maria Feirante', pin: '483915', contexto: 'cadastro' });
    expect(navegar).toHaveBeenCalledWith('/diretoria/associados/pin-gerado');
  });

  it('digitar o PIN envia pinInicial e não abre a tela de PIN gerado', async () => {
    const { backend, navegar, fluxo } = preparar();
    const fixture = TestBed.createComponent(NovoAssociado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Digitar PIN').click();
    await estabilizar(fixture);
    digitar(el, 'Nome', 'João');
    digitar(el, 'Telefone', '11987654322');
    digitar(el, 'PIN inicial', '483915');
    enviar(el);
    const req = backend.expectOne(ADMIN);
    expect(req.request.body).toEqual({ nome: 'João', telefone: '(11) 98765-4322', pinInicial: '483915' });
    req.flush(resumo(2, 'João'), { status: 201, statusText: 'Created' });
    await estabilizar(fixture);
    expect(fluxo.pinGerado()).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/diretoria/associados');
    expect(fluxo.aviso()).toBe('Associado cadastrado.');
  });

  it('PIN fraco digitado é recusado na hora, com mensagem clara', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(NovoAssociado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Digitar PIN').click();
    await estabilizar(fixture);
    digitar(el, 'Nome', 'João');
    digitar(el, 'Telefone', '11987654322');
    digitar(el, 'PIN inicial', '123456');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('PIN muito fácil');
    backend.expectNone(ADMIN);
  });

  it('409 mostra "Telefone já cadastrado." no campo de telefone', async () => {
    const { backend, navegar } = preparar();
    const fixture = TestBed.createComponent(NovoAssociado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Nome', 'Maria');
    digitar(el, 'Telefone', '11987654321');
    enviar(el);
    backend
      .expectOne(ADMIN)
      .flush({ codigo: 'TELEFONE_JA_CADASTRADO', detail: 'Telefone já cadastrado.' }, { status: 409, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Telefone já cadastrado.');
    expect(campoPorRotulo(el, 'Telefone').getAttribute('aria-invalid')).toBe('true');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('não oferece campo de foto nem de arquivo (sem upload no MVP)', async () => {
    preparar();
    const fixture = TestBed.createComponent(NovoAssociado);
    await estabilizar(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type="file"]')).toBeNull();
  });
});

describe('tela de PIN gerado', () => {
  it('REQ-02: mostra o PIN em destaque com o aviso e o apaga da memória ao sair', async () => {
    const { fluxo } = preparar();
    fluxo.pinGerado.set({ nome: 'Maria Feirante', pin: '483915', contexto: 'cadastro' });
    const fixture = TestBed.createComponent(PinGerado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.pin')!.textContent?.trim()).toBe('483915');
    expect(texto(el)).toContain('Este PIN só aparece agora. Anote e entregue ao associado.');
    expect(botaoPorTexto(el, 'Copiar PIN')).toBeTruthy();

    fixture.destroy();
    expect(fluxo.pinGerado()).toBeNull();
  });

  it('copia o PIN e avisa', async () => {
    const { fluxo } = preparar();
    const escrever = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    fluxo.pinGerado.set({ nome: 'Maria', pin: '483915', contexto: 'redefinicao' });
    const fixture = TestBed.createComponent(PinGerado);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Copiar PIN').click();
    await estabilizar(fixture);
    expect(escrever).toHaveBeenCalledWith('483915');
    expect(texto(el)).toContain('PIN copiado.');
    vi.unstubAllGlobals();
  });

  it('o PIN não vai para armazenamento nem para a URL', async () => {
    const { fluxo } = preparar();
    fluxo.pinGerado.set({ nome: 'Maria', pin: '483915', contexto: 'cadastro' });
    const fixture = TestBed.createComponent(PinGerado);
    await estabilizar(fixture);
    expect(JSON.stringify({ ...localStorage })).not.toContain('483915');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('483915');
    expect(location.href).not.toContain('483915');
  });
});

describe('T-A2 lista de associados', () => {
  it('estado vazio com o botão de novo associado', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}?page=0&size=20`).flush({ content: [], page: 0, size: 20, totalElements: 0 });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Nenhum associado cadastrado');
    expect(el.querySelectorAll('a[href="/diretoria/associados/novo"]').length).toBeGreaterThan(0);
  });

  it('S6: mostra valores em aberto e vencido e filtra os em atraso', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}?page=0&size=20`).flush({
      content: [
        resumo(1, 'Ana', 'ativo', { valorEmAberto: 240, valorVencido: 120, emAtraso: true }),
        resumo(2, 'Zeca', 'ativo', { valorEmAberto: 120 }),
      ],
      page: 0,
      size: 20,
      totalElements: 2,
    });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('R$ 240,00');
    expect(texto(el)).toContain('R$ 120,00 (em atraso)');
    expect(texto(el).match(/em atraso/g)?.length).toBe(1);

    botaoPorTexto(el, 'Em atraso').click();
    const req = backend.expectOne((r) => r.url === ADMIN && r.params.get('emAtraso') === 'true');
    expect(req.request.params.get('page')).toBe('0');
    req.flush({
      content: [resumo(1, 'Ana', 'ativo', { valorEmAberto: 240, valorVencido: 120, emAtraso: true })],
      page: 0,
      size: 20,
      totalElements: 1,
    });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Ana');
    expect(texto(el)).not.toContain('Zeca');
    expect(botaoPorTexto(el, 'Em atraso').getAttribute('aria-pressed')).toBe('true');
  });

  it('mostra nome, telefone e badge de status, e pagina', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend.expectOne(`${ADMIN}?page=0&size=20`).flush({
      content: [resumo(1, 'Ana'), resumo(2, 'Zeca', 'suspenso')],
      page: 0,
      size: 20,
      totalElements: 45,
    });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Ana');
    expect(texto(el)).toContain('(11) 98765-4321');
    expect(Array.from(el.querySelectorAll('app-badge-status')).map((b) => b.textContent?.trim())).toEqual([
      'ATIVO',
      'SUSPENSO',
    ]);
    expect(texto(el)).toContain('Página 1 de 3');
    botaoPorTexto(el, 'Próxima').click();
    backend.expectOne(`${ADMIN}?page=1&size=20`);
  });

  it('redefinir PIN: confirma, gera e mostra o PIN uma vez', async () => {
    const { backend, navegar, fluxo } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend
      .expectOne(`${ADMIN}?page=0&size=20`)
      .flush({ content: [resumo(7, 'Ana')], page: 0, size: 20, totalElements: 1 });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;

    botaoPorTexto(el, 'Redefinir PIN').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Redefinir o PIN de Ana?');
    expect(texto(el)).toContain('O PIN antigo deixa de valer e o associado precisará trocar no próximo acesso.');
    expect(el.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true');

    const confirmar = Array.from(el.querySelectorAll<HTMLElement>('app-dialogo-redefinir-pin button')).find(
      (b) => b.textContent?.trim() === 'Redefinir PIN',
    )!;
    confirmar.click();
    const req = backend.expectOne(`${ADMIN}/7/pin`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({});
    req.flush({ pinGerado: '719305' });
    await estabilizar(fixture);
    expect(fluxo.pinGerado()).toEqual({ nome: 'Ana', pin: '719305', contexto: 'redefinicao' });
    expect(navegar).toHaveBeenCalledWith('/diretoria/associados/pin-gerado');
  });

  it('redefinir PIN digitado: 204 mostra aviso, sem tela de PIN', async () => {
    const { backend, fluxo } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend
      .expectOne(`${ADMIN}?page=0&size=20`)
      .flush({ content: [resumo(7, 'Ana')], page: 0, size: 20, totalElements: 1 });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Redefinir PIN').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('app-dialogo-redefinir-pin')!, 'Digitar PIN').click();
    await estabilizar(fixture);
    digitar(el, 'Novo PIN', '719305');
    Array.from(el.querySelectorAll<HTMLElement>('app-dialogo-redefinir-pin button'))
      .find((b) => b.textContent?.trim() === 'Redefinir PIN')!
      .click();
    const req = backend.expectOne(`${ADMIN}/7/pin`);
    expect(req.request.body).toEqual({ pinNovo: '719305' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    expect(fluxo.pinGerado()).toBeNull();
    expect(fluxo.aviso()).toBe('PIN de Ana redefinido.');
    expect(el.querySelector('app-dialogo-redefinir-pin')).toBeNull();
  });

  it('Cancelar e Esc fecham o diálogo sem chamar a API', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(ListaAssociados);
    await estabilizar(fixture);
    backend
      .expectOne(`${ADMIN}?page=0&size=20`)
      .flush({ content: [resumo(7, 'Ana')], page: 0, size: 20, totalElements: 1 });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    botaoPorTexto(el, 'Redefinir PIN').click();
    await estabilizar(fixture);
    botaoPorTexto(el.querySelector('app-dialogo-redefinir-pin')!, 'Cancelar').click();
    await estabilizar(fixture);
    expect(el.querySelector('app-dialogo-redefinir-pin')).toBeNull();

    botaoPorTexto(el, 'Redefinir PIN').click();
    await estabilizar(fixture);
    el.querySelector('app-dialogo-redefinir-pin app-dialogo-confirmacao')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await estabilizar(fixture);
    expect(el.querySelector('app-dialogo-redefinir-pin')).toBeNull();
    backend.expectNone(`${ADMIN}/7/pin`);
  });
});

describe('pinGeradoGuard (E01-REQ-02: o PIN gerado não volta depois de recarregar)', () => {
  function executar(): boolean | string {
    const r = TestBed.runInInjectionContext(() => pinGeradoGuard({} as never, {} as never));
    return r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : (r as boolean);
  }

  it('sem PIN na memória (página recarregada) leva à lista de associados', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    expect(executar()).toBe('/diretoria/associados');
  });

  it('com PIN na memória abre a tela, e depois de limpar o PIN não abre mais', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fluxo = TestBed.inject(FluxoAssociado);
    fluxo.pinGerado.set({ nome: 'Maria', pin: '483915', contexto: 'cadastro' });
    expect(executar()).toBe(true);
    fluxo.limparPin();
    expect(executar()).toBe('/diretoria/associados');
  });
});
