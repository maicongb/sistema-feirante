import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, digitar, enviar, estabilizar, texto } from '../../../../testing/ajudas';
import { PixDaBanca } from './pix-da-banca';

const BANCA = '/api/v1/feirante/banca';
const banca = (extra: object = {}) => ({
  id: 3,
  nome: 'Banca da Maria',
  visivelNaVitrine: true,
  primeiraAbertura: false,
  ...extra,
});
const PIX = { chave: '52998224725', tipo: 'CPF', titular: 'Maria da Silva', cidade: 'Brasilia' };

async function folga(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r));
  }
}

async function pedido(backend: HttpTestingController, url: string, metodo = 'GET'): Promise<TestRequest> {
  for (let i = 0; i < 50; i++) {
    const achados = backend.match((r) => r.urlWithParams === url && r.method === metodo);
    if (achados.length) {
      return achados[0];
    }
    await new Promise((r) => setTimeout(r));
  }
  throw new Error(`Nenhum pedido ${metodo} ${url}`);
}

async function abrir() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(PixDaBanca);
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  return { el, assentar, backend: TestBed.inject(HttpTestingController) };
}

describe('Pix da banca', () => {
  it('cadastra a chave com titular, cidade e PIN, e avisa da privacidade', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, BANCA)).flush(banca());
    await assentar();
    expect(texto(el)).toContain('CPF e celular aparecem inteiros para o cliente.');
    expect(texto(el)).not.toContain('Tirar chave Pix');

    enviar(el);
    await assentar();
    expect(texto(el)).toContain('Informe a chave Pix.');
    expect(texto(el)).toContain('Digite seu PIN para confirmar.');
    backend.expectNone(`${BANCA}/pix`);

    digitar(el, 'Chave Pix', '529.982.247-25');
    digitar(el, 'Nome do titular', 'Maria da Silva');
    digitar(el, 'Cidade da conta', 'Brasilia');
    digitar(el, 'Seu PIN', '483915');
    enviar(el);
    const req = await pedido(backend, `${BANCA}/pix`, 'PUT');
    expect(req.request.body).toEqual({ chave: '529.982.247-25', titular: 'Maria da Silva', cidade: 'Brasilia', pin: '483915' });
    req.flush(banca({ pix: PIX, pixAlteradoEm: '2026-12-14T02:00:00Z' }));
    await assentar();
    expect(texto(el)).toContain('Chave Pix salva.');
    expect(campoPorRotulo(el, 'Chave Pix').value).toBe('52998224725');
    expect(campoPorRotulo(el, 'Seu PIN').value).toBe('');
    expect(texto(el)).toContain('Tirar chave Pix');
  });

  it('PIN errado aparece no campo do PIN e o erro de campo do servidor no campo certo', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, BANCA)).flush(banca({ pix: PIX }));
    await assentar();
    digitar(el, 'Seu PIN', '111222');
    enviar(el);
    (await pedido(backend, `${BANCA}/pix`, 'PUT')).flush(
      { detail: 'PIN incorreto.', codigo: 'CREDENCIAIS_INVALIDAS' },
      { status: 401, statusText: 'Unauthorized' },
    );
    await assentar();
    expect(texto(el)).toContain('PIN incorreto.');
    expect(campoPorRotulo(el, 'Seu PIN').value).toBe('');

    digitar(el, 'Cidade da conta', 'Santo Antonio do Descoberto');
    digitar(el, 'Seu PIN', '483915');
    enviar(el);
    (await pedido(backend, `${BANCA}/pix`, 'PUT')).flush(
      { detail: 'Dados inválidos.', campos: { cidade: 'Use até 15 letras. Ex.: Brasilia ou Ceilandia.' } },
      { status: 400, statusText: 'Bad Request' },
    );
    await assentar();
    expect(texto(el)).toContain('Use até 15 letras. Ex.: Brasilia ou Ceilandia.');
  });

  it('tirar a chave pede confirmação com o PIN', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, BANCA)).flush(banca({ pix: PIX }));
    await assentar();
    botaoPorTexto(el, 'Tirar chave Pix').click();
    await assentar();
    const dialogo = el.querySelector<HTMLElement>('app-dialogo-confirmacao')!;
    expect(texto(dialogo)).toContain('O cliente deixa de ver o Pix na página da reserva.');
    botaoPorTexto(dialogo, 'Tirar chave Pix').click();
    await assentar();
    expect(texto(el)).toContain('Digite seu PIN para confirmar.');
    backend.expectNone(`${BANCA}/pix/remocao`);

    digitar(dialogo, 'Seu PIN', '483915');
    botaoPorTexto(dialogo, 'Tirar chave Pix').click();
    const req = await pedido(backend, `${BANCA}/pix/remocao`, 'POST');
    expect(req.request.body).toEqual({ pin: '483915' });
    req.flush(banca({ pixAlteradoEm: '2026-12-14T02:00:00Z' }));
    await assentar();
    expect(texto(el)).toContain('Chave Pix tirada.');
    expect(el.querySelector('app-dialogo-confirmacao')).toBeNull();
    expect(campoPorRotulo(el, 'Chave Pix').value).toBe('');
  });

  it('sem conexão não abre o formulário', async () => {
    const { el, assentar, backend } = await abrir();
    (await pedido(backend, BANCA)).error(new ProgressEvent('error'), { status: 0, statusText: '' });
    await assentar();
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    expect(el.querySelector('form')).toBeNull();
  });
});
