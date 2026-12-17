import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { botaoPorTexto, campoPorRotulo, digitar, estabilizar, texto } from '../../../../testing/ajudas';
import { PosicaoDosBoxes } from './posicao-dos-boxes';

const BOXES = '/api/v1/feirante/boxes';
const box = (id: number, numero: string, local: string, extra: object = {}) => ({
  id,
  numero,
  setor: 'Hortifrúti',
  local,
  ...extra,
});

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

async function abrir(lista: unknown[]) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(PosicaoDosBoxes);
  const el = fixture.nativeElement as HTMLElement;
  const assentar = async () => {
    await estabilizar(fixture);
    await folga();
    await estabilizar(fixture);
  };
  await assentar();
  const backend = TestBed.inject(HttpTestingController);
  (await pedido(backend, BOXES)).flush(lista);
  await assentar();
  return { el, assentar, backend };
}

function geolocalizacao(resposta: 'ok' | 'negada' | 'demorou' | 'ruim' | 'ausente', precisao = 8) {
  if (resposta === 'ausente') {
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    return;
  }
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: {
      getCurrentPosition: (ok: PositionCallback, erro: PositionErrorCallback) => {
        if (resposta === 'ok') {
          ok({ coords: { latitude: -15.87654321, longitude: -48.09871234, accuracy: precisao } } as GeolocationPosition);
        } else {
          erro({ code: resposta === 'negada' ? 1 : resposta === 'demorou' ? 3 : 2 } as GeolocationPositionError);
        }
      },
    },
  });
}

describe('Posição dos meus boxes', () => {
  afterEach(() => Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }));

  it('lista um cartão por box, com o lugar, e mostra a posição que já existe com o link do mapa', async () => {
    const { el } = await abrir([
      box(1, '2', 'Samambaia', { latitude: -15.8765, longitude: -48.0987 }),
      box(2, '20', 'Taguatinga'),
    ]);
    expect(texto(el)).toContain('Box 2');
    expect(texto(el)).toContain('Samambaia · Hortifrúti');
    expect(texto(el)).toContain('Posição marcada: -15,8765, -48,0987.');
    expect(el.querySelector('a[href*="google.com/maps"]')?.getAttribute('href')).toContain('query=-15.8765%2C-48.0987');
    expect(texto(el)).toContain('Box 20');
    expect(texto(el)).toContain('Ainda sem posição.');
    expect(campoPorRotulo(el.querySelectorAll<HTMLElement>('section')[0], 'Latitude').value).toBe('-15,8765');
  });

  it('sem box vinculado, orienta a falar com a Diretoria', async () => {
    const { el } = await abrir([]);
    expect(texto(el)).toContain('Você ainda não tem box vinculado.');
  });

  it('"Usar minha localização" preenche os campos (6 casas) e só salva quando ele toca em Salvar', async () => {
    geolocalizacao('ok');
    const { el, assentar, backend } = await abrir([box(1, '2', 'Samambaia')]);
    botaoPorTexto(el, 'Usar minha localização agora').click();
    await assentar();
    expect(campoPorRotulo(el, 'Latitude').value).toBe('-15,876543');
    expect(campoPorRotulo(el, 'Longitude').value).toBe('-48,098712');
    expect(texto(el)).toContain('Localização pegou. Toque em Salvar posição.');
    backend.expectNone(`${BOXES}/1/posicao`);

    botaoPorTexto(el, 'Salvar posição').click();
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    const req = await pedido(backend, `${BOXES}/1/posicao`, 'PUT');
    expect(req.request.body).toEqual({ latitude: -15.876543, longitude: -48.098712 });
    req.flush(box(1, '2', 'Samambaia', { latitude: -15.876543, longitude: -48.098712 }));
    await assentar();
    expect(texto(el)).toContain('Posição salva.');
    expect(texto(el)).toContain('Posição marcada: -15,876543, -48,098712.');
  });

  it('GPS com erro grande avisa para ir a um lugar aberto', async () => {
    geolocalizacao('ok', 120);
    const { el, assentar } = await abrir([box(1, '2', 'Samambaia')]);
    botaoPorTexto(el, 'Usar minha localização agora').click();
    await assentar();
    expect(texto(el)).toContain('erro de uns 120 metros');
  });

  it.each([
    ['negada', 'Sem permissão para usar a localização.'],
    ['demorou', 'Não consegui a localização a tempo.'],
    ['ruim', 'Não consegui a localização agora.'],
    ['ausente', 'Este aparelho não informa a localização.'],
  ] as const)('localização %s: frase clara, campos intactos', async (caso, frase) => {
    geolocalizacao(caso);
    const { el, assentar } = await abrir([box(1, '2', 'Samambaia')]);
    digitar(el, 'Latitude', '-15,8');
    botaoPorTexto(el, 'Usar minha localização agora').click();
    await assentar();
    expect(texto(el)).toContain(frase);
    expect(campoPorRotulo(el, 'Latitude').value).toBe('-15,8');
  });

  it('digita com vírgula, troca a posição e depois apaga', async () => {
    const { el, assentar, backend } = await abrir([
      box(1, '2', 'Samambaia', { latitude: -15.8765, longitude: -48.0987 }),
    ]);
    digitar(el, 'Latitude', '-15,9');
    digitar(el, 'Longitude', '-48,1');
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    let req = await pedido(backend, `${BOXES}/1/posicao`, 'PUT');
    expect(req.request.body).toEqual({ latitude: -15.9, longitude: -48.1 });
    req.flush(box(1, '2', 'Samambaia', { latitude: -15.9, longitude: -48.1 }));
    await assentar();
    expect(texto(el)).toContain('Posição marcada: -15,9, -48,1.');

    botaoPorTexto(el, 'Apagar posição').click();
    req = await pedido(backend, `${BOXES}/1/posicao`, 'DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
    await assentar();
    expect(texto(el)).toContain('Posição apagada.');
    expect(texto(el)).toContain('Ainda sem posição.');
    expect(campoPorRotulo(el, 'Latitude').value).toBe('');
  });

  it('valor inválido não chama a API e mostra o erro no campo', async () => {
    const { el, assentar, backend } = await abrir([box(1, '2', 'Samambaia')]);
    digitar(el, 'Latitude', '95');
    digitar(el, 'Longitude', 'abc');
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await assentar();
    expect(texto(el)).toContain('A latitude vai de -90 a 90.');
    expect(texto(el)).toContain('Use só números');
    backend.expectNone(`${BOXES}/1/posicao`);
  });

  it('sem conexão ao salvar: avisa, e o que ele digitou fica', async () => {
    const { el, assentar, backend } = await abrir([box(1, '2', 'Samambaia')]);
    digitar(el, 'Latitude', '-15,9');
    digitar(el, 'Longitude', '-48,1');
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    (await pedido(backend, `${BOXES}/1/posicao`, 'PUT')).error(new ProgressEvent('error'));
    await assentar();
    expect(texto(el)).toContain('Sem conexão.');
    expect(campoPorRotulo(el, 'Latitude').value).toBe('-15,9');
  });
});
