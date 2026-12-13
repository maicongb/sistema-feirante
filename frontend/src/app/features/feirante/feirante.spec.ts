import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SessaoService } from '../../core/auth/sessao.service';
import { ConexaoService } from '../../core/conexao.service';
import { ArmazenamentoLocal } from '../../core/offline/armazenamento-local';
import { FilaDeEnvio } from '../../core/offline/fila-de-envio';
import { botaoPorTexto, campoPorRotulo, digitar, enviar, estabilizar, texto } from '../../../testing/ajudas';
import { Carteirinha } from './carteirinha/carteirinha';
import { EntrarFeirante } from './entrar/entrar-feirante';
import { TrocarPin } from './trocar-pin/trocar-pin';

function preparar() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const router = TestBed.inject(Router);
  const navegar = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  return { backend: TestBed.inject(HttpTestingController), navegar, sessoes: TestBed.inject(SessaoService) };
}

const LOGIN = '/api/v1/auth/feirante/login';

describe('T-F1 entrar (feirante)', () => {
  it('REQ-11: login com troca pendente abre a tela de troca de PIN', async () => {
    const { backend, navegar, sessoes } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;

    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '483915');
    enviar(el);
    const req = backend.expectOne(LOGIN);
    expect(req.request.body).toEqual({ telefone: '(11) 98765-4321', pin: '483915' });
    req.flush({ accessToken: 't', expiraEm: new Date(Date.now() + 1e7).toISOString(), deveTrocarPin: true });
    await estabilizar(fixture);

    expect(navegar).toHaveBeenCalledWith('/trocar-pin');
    expect(sessoes.sessao()?.deveTrocarPin).toBe(true);
    backend.verify();
  });

  it('login sem troca pendente vai direto à carteirinha', async () => {
    const { backend, navegar } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '483915');
    enviar(el);
    backend
      .expectOne(LOGIN)
      .flush({ accessToken: 't', expiraEm: new Date(Date.now() + 1e7).toISOString(), deveTrocarPin: false });
    await estabilizar(fixture);
    expect(navegar).toHaveBeenCalledWith('/carteirinha');
  });

  it('o campo de PIN aceita só números e o telefone ganha máscara', async () => {
    preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(digitar(el, 'PIN', '4a8-3915999').value).toBe('483915');
    expect(digitar(el, 'Telefone', '11987654321').value).toBe('(11) 98765-4321');
  });

  it('valida antes de chamar a API e leva o foco ao primeiro erro', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    document.body.appendChild(fixture.nativeElement);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    enviar(el);
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    expect(texto(el)).toContain('Informe o telefone com DDD.');
    expect(texto(el)).toContain('O PIN tem 6 números.');
    expect(document.activeElement).toBe(campoPorRotulo(el, 'Telefone'));
    backend.expectNone(LOGIN);
    fixture.nativeElement.remove();
  });

  it('401 mostra a mensagem genérica abaixo do campo e limpa o PIN', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '999123');
    enviar(el);
    backend
      .expectOne(LOGIN)
      .flush({ detail: 'Telefone ou PIN inválidos', codigo: 'CREDENCIAIS_INVALIDAS' }, { status: 401, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Telefone ou PIN inválidos');
    expect(campoPorRotulo(el, 'PIN').value).toBe('');
  });

  it('423 mostra o bloqueio com o tempo restante', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '999123');
    enviar(el);
    backend
      .expectOne(LOGIN)
      .flush({ detail: 'Muitas tentativas. Tente de novo em 14 minutos.', codigo: 'CONTA_BLOQUEADA' }, { status: 423, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Muitas tentativas. Tente de novo em 14 minutos.');
  });

  it('429 mostra o aviso de limite', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '999123');
    enviar(el);
    backend.expectOne(LOGIN).flush({ codigo: 'LIMITE_DE_REQUISICOES' }, { status: 429, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('Muitas tentativas. Aguarde um pouco e tente de novo.');
  });

  it('REQ-22: sem conexão mostra "Sem conexão. Para entrar é preciso internet." e não chama a API', async () => {
    const { backend } = preparar();
    TestBed.inject(ConexaoService).online.set(false);
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Sem conexão. Para entrar é preciso internet.');
    expect(el.querySelector('[role="status"] app-icone, app-faixa-aviso app-icone')).not.toBeNull();

    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '483915');
    enviar(el);
    await estabilizar(fixture);
    backend.expectNone(LOGIN);
    expect(el.querySelector('form')).not.toBeNull(); // a tela não trava
  });

  it('REQ-22: falha de rede na chamada também mostra a mensagem de falta de conexão', async () => {
    const { backend } = preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    digitar(el, 'Telefone', '11987654321');
    digitar(el, 'PIN', '483915');
    enviar(el);
    backend.expectOne(LOGIN).error(new ProgressEvent('error'));
    await estabilizar(fixture);
    expect(texto(el)).toContain('Sem conexão. Para entrar é preciso internet.');
  });

  it('mostra o aviso de sessão expirada', async () => {
    const { sessoes } = preparar();
    sessoes.expirar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    expect(texto(fixture.nativeElement)).toContain('Sua sessão acabou. Entre de novo.');
  });

  it('o botão principal tem 56 px por classe de variante e o botão de PIN tem ícone e texto', async () => {
    preparar();
    const fixture = TestBed.createComponent(EntrarFeirante);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(botaoPorTexto(el, 'Entrar').className).toContain('botao--principal');
    const mostrar = botaoPorTexto(el, 'Mostrar');
    expect(mostrar.querySelector('svg')).not.toBeNull();
    mostrar.click();
    await estabilizar(fixture);
    expect(campoPorRotulo(el, 'PIN').type).toBe('text');
    expect(botaoPorTexto(el, 'Ocultar').getAttribute('aria-pressed')).toBe('true');
  });
});

describe('T-F2 trocar PIN', () => {
  function abrir() {
    const ctx = preparar();
    ctx.sessoes.telefoneDaEntrada = '(11) 98765-4321';
    ctx.sessoes.entrar({
      accessToken: 'velho',
      expiraEm: new Date(Date.now() + 1e7).toISOString(),
      perfil: 'FEIRANTE',
      deveTrocarPin: true,
    });
    const fixture = TestBed.createComponent(TrocarPin);
    return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('explica a regra em uma linha', async () => {
    const { fixture, el } = abrir();
    await estabilizar(fixture);
    expect(texto(el)).toContain('6 números. Não use 123456 nem números repetidos.');
  });

  it('REQ-12: troca com 204 e entra de novo, sem tela de login, com o PIN novo', async () => {
    const { fixture, el, backend, navegar, sessoes } = abrir();
    await estabilizar(fixture);
    digitar(el, 'PIN atual', '483915');
    digitar(el, 'Novo PIN', '719305');
    digitar(el, 'Repita o novo PIN', '719305');
    enviar(el);

    const troca = backend.expectOne('/api/v1/auth/pin');
    expect(troca.request.method).toBe('PUT');
    expect(troca.request.body).toEqual({ pinAtual: '483915', pinNovo: '719305' });
    troca.flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);

    const login = backend.expectOne(LOGIN);
    expect(login.request.body).toEqual({ telefone: '(11) 98765-4321', pin: '719305' });
    login.flush({ accessToken: 'novo', expiraEm: new Date(Date.now() + 1e7).toISOString(), deveTrocarPin: false });
    await estabilizar(fixture);

    expect(navegar).toHaveBeenCalledWith('/carteirinha');
    expect(navegar).not.toHaveBeenCalledWith('/entrar');
    expect(sessoes.sessao()?.accessToken).toBe('novo');
    expect(sessoes.sessao()?.deveTrocarPin).toBe(false);
    await estabilizar(fixture);
    expect(campoPorRotulo(el, 'Novo PIN').value).toBe('');
    backend.verify();
  });

  it('sem o telefone na memória (página recarregada) pede para entrar com o PIN novo', async () => {
    const { fixture, el, backend, navegar, sessoes } = abrir();
    sessoes.telefoneDaEntrada = null;
    await estabilizar(fixture);
    digitar(el, 'PIN atual', '483915');
    digitar(el, 'Novo PIN', '719305');
    digitar(el, 'Repita o novo PIN', '719305');
    enviar(el);
    backend.expectOne('/api/v1/auth/pin').flush(null, { status: 204, statusText: 'No Content' });
    await estabilizar(fixture);
    expect(navegar).toHaveBeenCalledWith('/entrar');
    expect(sessoes.aviso()).toBe('PIN trocado. Entre com o novo PIN.');
    backend.expectNone(LOGIN);
  });

  it('recusa PIN fraco e PINs diferentes sem chamar a API', async () => {
    const { fixture, el, backend } = abrir();
    await estabilizar(fixture);
    digitar(el, 'PIN atual', '483915');
    digitar(el, 'Novo PIN', '123456');
    digitar(el, 'Repita o novo PIN', '654321');
    enviar(el);
    await estabilizar(fixture);
    expect(texto(el)).toContain('PIN muito fácil');
    expect(texto(el)).toContain('Os dois PINs novos precisam ser iguais.');
    backend.expectNone('/api/v1/auth/pin');
  });

  it('401 mostra "PIN atual incorreto." e 422 mostra o erro no PIN novo', async () => {
    const { fixture, el, backend } = abrir();
    await estabilizar(fixture);
    digitar(el, 'PIN atual', '999123');
    digitar(el, 'Novo PIN', '719305');
    digitar(el, 'Repita o novo PIN', '719305');
    enviar(el);
    backend
      .expectOne('/api/v1/auth/pin')
      .flush({ codigo: 'CREDENCIAIS_INVALIDAS', detail: 'PIN atual incorreto.' }, { status: 401, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('PIN atual incorreto.');

    enviar(el);
    backend
      .expectOne('/api/v1/auth/pin')
      .flush({ codigo: 'PIN_FRACO', detail: 'PIN muito fácil do servidor.' }, { status: 422, statusText: 'x' });
    await estabilizar(fixture);
    expect(texto(el)).toContain('PIN muito fácil do servidor.');
  });
});

describe('T-F3 carteirinha', () => {
  async function abrir(
    status: 'ativo' | 'inadimplente' | 'suspenso',
    boxes: { numero: string; setor: string; local?: string }[] = [],
    extra: Record<string, unknown> = {},
  ) {
    const ctx = preparar();
    const fixture = TestBed.createComponent(Carteirinha);
    await estabilizar(fixture);
    ctx.backend.expectOne('/api/v1/feirante/carteirinha').flush({
      nome: 'Maria Feirante',
      telefone: '+5511987654321',
      status,
      boxes,
      atualizadoEm: new Date().toISOString(),
      ...extra,
    });
    await estabilizar(fixture);
    return { ...ctx, fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('REQ-17: mostra nome, telefone e badge ATIVO com ícone e texto', async () => {
    const { el } = await abrir('ativo');
    expect(texto(el)).toContain('Maria Feirante');
    expect(texto(el)).toContain('(11) 98765-4321');
    const badge = el.querySelector('app-badge-status')!;
    expect(badge.textContent?.trim()).toBe('ATIVO');
    expect(badge.querySelector('svg')).not.toBeNull();
    expect(texto(el)).toContain('Boxes: nenhum box vinculado');
  });

  it('S2 (US-09): mostra cada box vinculado com o setor, em letra grande', async () => {
    const { el } = await abrir('ativo', [
      { numero: '12', setor: 'Hortifrúti' },
      { numero: '13', setor: 'Hortifrúti' },
    ]);
    const itens = Array.from(el.querySelectorAll('.boxes li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(itens).toEqual(['Box 12 · Hortifrúti', 'Box 13 · Hortifrúti']);
    expect(texto(el)).not.toContain('nenhum box vinculado');
    expect(el.querySelectorAll('main > *').length).toBeLessThanOrEqual(3);
  });

  it('FI-S2: com box em dois lugares, cada box diz o seu lugar', async () => {
    const { el } = await abrir('ativo', [
      { numero: '12', setor: 'Setor B', local: 'Samambaia' },
      { numero: '3', setor: 'Setor A', local: 'Estádio' },
    ]);
    const itens = Array.from(el.querySelectorAll('.boxes li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(itens).toEqual(['Box 12 · Setor B · Samambaia', 'Box 3 · Setor A · Estádio']);
  });

  it('FI-S3: mostra os dias na feira com o lugar e as próximas datas em que não vai', async () => {
    const { el } = await abrir('ativo', [{ numero: '12', setor: 'Setor B' }], {
      dias: [
        { diaSemana: 4, local: 'Estacionamento de Samambaia' },
        { diaSemana: 1, local: 'Estádio', desde: '2027-04-19' },
        { diaSemana: 3, local: 'Praça do Riacho Fundo', ate: '2027-04-28' },
      ],
      ausencias: ['2027-04-22', '2027-05-06'],
    });
    const lista = el.querySelector('ul[aria-label="Seus dias na feira"]')!;
    const itens = Array.from(lista.querySelectorAll('li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(itens).toEqual([
      'Quinta · Estacionamento de Samambaia',
      'Segunda · Estádio, a partir de 19/04/2027',
      'Quarta · Praça do Riacho Fundo, até 28/04/2027',
    ]);
    expect(texto(el)).toContain('Não vai em: 22/04/2027, 06/05/2027');
  });

  it('FI-S3: sem dias marcados (ou carteirinha guardada antes), não mostra dias nem datas', async () => {
    const { el } = await abrir('ativo', [], { dias: [], ausencias: [] });
    expect(el.querySelector('ul[aria-label="Seus dias na feira"]')).toBeNull();
    expect(texto(el)).not.toContain('Não vai em');
  });

  it('FI-S2: com todos os boxes no mesmo lugar, o lugar não aparece (a carteirinha cabe na tela)', async () => {
    const { el } = await abrir('ativo', [
      { numero: '12', setor: 'Setor B', local: 'Samambaia' },
      { numero: '13', setor: 'Setor B', local: 'Samambaia' },
    ]);
    const itens = Array.from(el.querySelectorAll('.boxes li')).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(itens).toEqual(['Box 12 · Setor B', 'Box 13 · Setor B']);
  });

  it.each([
    ['inadimplente', 'INADIMPLENTE'],
    ['suspenso', 'SUSPENSO'],
  ] as const)('REQ-10: status %s aparece como %s', async (status, rotulo) => {
    const { el } = await abrir(status);
    expect(el.querySelector('app-badge-status')!.textContent?.trim()).toBe(rotulo);
  });

  it('REQ-17: cabe em 360 × 640 sem rolagem (estrutura: uma coluna, sem altura fixa maior que a tela)', async () => {
    const { el } = await abrir('ativo');
    // Sem layout real no jsdom: confere que a tela não força rolagem (nenhuma altura fixa, tudo em uma coluna).
    expect(el.querySelector('main')!.classList.contains('tela')).toBe(true);
    expect(el.querySelectorAll('main > *').length).toBeLessThanOrEqual(3);
    expect(el.querySelector('table, ul, ol')).toBeNull();
  });

  it('sem conexão mostra "Sem conexão. Tente novamente." e tenta de novo', async () => {
    const ctx = preparar();
    const fixture = TestBed.createComponent(Carteirinha);
    await estabilizar(fixture);
    ctx.backend.expectOne('/api/v1/feirante/carteirinha').error(new ProgressEvent('error'));
    await new Promise((r) => setTimeout(r, 20));
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    botaoPorTexto(el, 'Tentar de novo').click();
    ctx.backend.expectOne('/api/v1/feirante/carteirinha');
  });

  describe('S9 (US-37): carteirinha sem rede', () => {
    const dados = { nome: 'Maria Feirante', telefone: '+5511987654321', status: 'ativo', boxes: [{ numero: '12', setor: 'Hortifrúti' }], atualizadoEm: new Date().toISOString() };
    const tokenDe = (associadoId: number) =>
      `c.${btoa(JSON.stringify({ sub: '1', perfil: 'FEIRANTE', associadoId })).replace(/=+$/, '')}.a`;

    function entrarComo(ctx: ReturnType<typeof preparar>, associadoId: number) {
      ctx.sessoes.entrar({
        accessToken: tokenDe(associadoId),
        expiraEm: new Date(Date.now() + 1e7).toISOString(),
        perfil: 'FEIRANTE',
        deveTrocarPin: false,
      });
    }

    it('guarda a carteirinha e, sem rede, mostra a guardada com "Atualizado em"', async () => {
      const ctx = preparar();
      entrarComo(ctx, 7);
      let fixture = TestBed.createComponent(Carteirinha);
      await estabilizar(fixture);
      ctx.backend.expectOne('/api/v1/feirante/carteirinha').flush(dados);
      await estabilizar(fixture);
      await new Promise((r) => setTimeout(r));
      expect(texto(fixture.nativeElement)).not.toContain('Atualizado em');

      fixture = TestBed.createComponent(Carteirinha);
      await estabilizar(fixture);
      ctx.backend.expectOne('/api/v1/feirante/carteirinha').error(new ProgressEvent('error'));
      await new Promise((r) => setTimeout(r, 20));
      await estabilizar(fixture);
      const el = fixture.nativeElement as HTMLElement;
      expect(texto(el)).toContain('Maria Feirante');
      expect(texto(el)).toContain('Box 12 · Hortifrúti');
      expect(texto(el)).toContain('Atualizado em');
      expect(texto(el)).not.toContain('Sem conexão. Tente novamente.');
    });

    it('não mostra a carteirinha guardada de outro feirante', async () => {
      const ctx = preparar();
      entrarComo(ctx, 7);
      let fixture = TestBed.createComponent(Carteirinha);
      await estabilizar(fixture);
      ctx.backend.expectOne('/api/v1/feirante/carteirinha').flush(dados);
      await new Promise((r) => setTimeout(r));
      entrarComo(ctx, 8);
      fixture = TestBed.createComponent(Carteirinha);
      await estabilizar(fixture);
      ctx.backend.expectOne('/api/v1/feirante/carteirinha').error(new ProgressEvent('error'));
      await new Promise((r) => setTimeout(r, 20));
      await estabilizar(fixture);
      expect(texto(fixture.nativeElement)).toContain('Sem conexão. Tente novamente.');
      expect(texto(fixture.nativeElement)).not.toContain('Maria Feirante');
    });

    describe('F2-S5 (US-07): foto na carteirinha', () => {
      const FOTO = '/api/v1/feirante/carteirinha/foto';
      const comFoto = (fotoId: string) => ({ ...dados, fotoId });
      const foto = (el: HTMLElement) => el.querySelector<HTMLImageElement>('img[alt="Foto de Maria Feirante"]');

      async function folga(fixture: ComponentFixture<unknown>): Promise<void> {
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r));
        }
        await estabilizar(fixture);
      }

      async function abrirCom(ctx: ReturnType<typeof preparar>, resposta: object | 'sem-rede') {
        const fixture = TestBed.createComponent(Carteirinha);
        await estabilizar(fixture);
        const pedido = ctx.backend.expectOne('/api/v1/feirante/carteirinha');
        if (resposta === 'sem-rede') {
          pedido.error(new ProgressEvent('error'));
        } else {
          pedido.flush(resposta);
        }
        await folga(fixture);
        return { fixture, el: fixture.nativeElement as HTMLElement };
      }

      it('mostra a foto ao lado do nome, guarda no aparelho e, sem rede, mostra a guardada', async () => {
        const ctx = preparar();
        entrarComo(ctx, 7);
        let { fixture, el } = await abrirCom(ctx, comFoto('f-1'));
        ctx.backend.expectOne(FOTO).flush(new Blob(['foto'], { type: 'image/jpeg' }));
        await folga(fixture);
        expect(foto(el)?.src).toMatch(/^data:image\/jpeg;base64,/);
        expect(foto(el)?.closest('.identidade')?.textContent).toContain('Maria Feirante');
        expect(el.querySelectorAll('main > *').length).toBeLessThanOrEqual(3);

        // Com rede e a mesma foto: usa a guardada, sem baixar de novo.
        ({ fixture, el } = await abrirCom(ctx, comFoto('f-1')));
        ctx.backend.expectNone(FOTO);
        expect(foto(el)).not.toBeNull();

        ({ fixture, el } = await abrirCom(ctx, 'sem-rede'));
        expect(texto(el)).toContain('Atualizado em');
        expect(foto(el)?.src).toMatch(/^data:image\/jpeg;base64,/);
      });

      it('foto trocada é baixada de novo; sem foto, a guardada sai do aparelho', async () => {
        const ctx = preparar();
        entrarComo(ctx, 7);
        const armazenamento = TestBed.inject(ArmazenamentoLocal);
        let { fixture, el } = await abrirCom(ctx, comFoto('f-1'));
        ctx.backend.expectOne(FOTO).flush(new Blob(['primeira'], { type: 'image/jpeg' }));
        await folga(fixture);

        ({ fixture, el } = await abrirCom(ctx, comFoto('f-2')));
        ctx.backend.expectOne(FOTO).flush(new Blob(['segunda'], { type: 'image/jpeg' }));
        await folga(fixture);
        expect(foto(el)).not.toBeNull();
        expect((await armazenamento.lerDado<{ fotoId: string }>('carteirinha-foto'))?.valor.fotoId).toBe('f-2');

        ({ fixture, el } = await abrirCom(ctx, dados));
        ctx.backend.expectNone(FOTO);
        expect(foto(el)).toBeNull();
        expect(await armazenamento.lerDado('carteirinha-foto')).toBeNull();
        expect(texto(el)).toContain('Maria Feirante');
      });

      it('se a foto não vem, a carteirinha aparece sem ela (C-8)', async () => {
        const ctx = preparar();
        entrarComo(ctx, 7);
        const { fixture, el } = await abrirCom(ctx, comFoto('f-1'));
        ctx.backend.expectOne(FOTO).error(new ProgressEvent('error'));
        await folga(fixture);
        expect(foto(el)).toBeNull();
        expect(texto(el)).toContain('Maria Feirante');
        expect(texto(el)).toContain('Box 12 · Hortifrúti');
      });

      it('não mostra, sem rede, a foto guardada de outro feirante', async () => {
        const ctx = preparar();
        entrarComo(ctx, 7);
        const { fixture } = await abrirCom(ctx, comFoto('f-1'));
        ctx.backend.expectOne(FOTO).flush(new Blob(['foto'], { type: 'image/jpeg' }));
        await folga(fixture);
        const armazenamento = TestBed.inject(ArmazenamentoLocal);
        const guardada = await armazenamento.lerDado('carteirinha');
        await armazenamento.gravarDado('carteirinha', { ...guardada!, associadoId: 8 });
        entrarComo(ctx, 8);
        const { el } = await abrirCom(ctx, 'sem-rede');
        expect(texto(el)).toContain('Maria Feirante');
        expect(foto(el)).toBeNull();
      });
    });

    it('o logout apaga a carteirinha guardada', async () => {
      const ctx = preparar();
      entrarComo(ctx, 7);
      const fixture = TestBed.createComponent(Carteirinha);
      await estabilizar(fixture);
      ctx.backend.expectOne('/api/v1/feirante/carteirinha').flush(dados);
      await new Promise((r) => setTimeout(r));
      const armazenamento = TestBed.inject(ArmazenamentoLocal);
      await armazenamento.gravarDado('carteirinha-foto', { associadoId: 7, valor: { fotoId: 'f-1', dataUrl: 'data:,' }, gravadoEm: 1 });
      expect(await armazenamento.lerDado('carteirinha')).not.toBeNull();
      await TestBed.inject(FilaDeEnvio).limpar();
      expect(await armazenamento.lerDado('carteirinha')).toBeNull();
      expect(await armazenamento.lerDado('carteirinha-foto')).toBeNull();
    });
  });

  it('Sair limpa a sessão e volta à entrada', async () => {
    const { el, sessoes, navegar, fixture } = await abrir('ativo');
    sessoes.entrar({ accessToken: 'x', expiraEm: new Date(Date.now() + 1e7).toISOString(), perfil: 'FEIRANTE', deveTrocarPin: false });
    botaoPorTexto(el, 'Sair').click();
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    expect(sessoes.sessao()).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/entrar');
  });

  it('S3: com ação pendente, Sair pergunta antes; "Sair mesmo assim" apaga a fila e sai', async () => {
    const { el, sessoes, navegar, fixture } = await abrir('ativo');
    const fila = TestBed.inject(FilaDeEnvio);
    fila.acoes.set([
      {
        id: 1,
        tipo: 'disponibilidade',
        metodo: 'PUT',
        rota: '/api/v1/feirante/produtos/3/disponibilidade',
        corpo: { disponivel: false },
        produtoId: 3,
        estado: 'pendente',
        tentativas: 0,
        proximaTentativa: Date.now(),
        associadoId: 7,
      },
    ]);
    sessoes.entrar({ accessToken: 'x', expiraEm: new Date(Date.now() + 1e7).toISOString(), perfil: 'FEIRANTE', deveTrocarPin: false });
    botaoPorTexto(el, 'Sair').click();
    await estabilizar(fixture);
    expect(texto(el)).toContain('Você tem 1 alteração pendente de envio. Se sair agora, ela será descartada.');
    expect(navegar).not.toHaveBeenCalledWith('/entrar');

    botaoPorTexto(el, 'Ficar').click();
    await estabilizar(fixture);
    expect(el.querySelector('app-dialogo-confirmacao')).toBeNull();
    expect(sessoes.sessao()).not.toBeNull();

    botaoPorTexto(el, 'Sair').click();
    await estabilizar(fixture);
    botaoPorTexto(el, 'Sair mesmo assim').click();
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    expect(sessoes.sessao()).toBeNull();
    expect(fila.acoes()).toEqual([]);
    expect(navegar).toHaveBeenCalledWith('/entrar');
  });
});
