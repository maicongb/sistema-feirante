import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, estabilizar, texto } from '../../../../testing/ajudas';
import { CartazDaBanca } from '../../../core/http/api.service';
import { AVISO_FORA_DA_VITRINE_FEIRANTE, CartazFeirante } from './cartaz-feirante';

/** F2-S2, critérios 8 a 10 (T-F13): cartaz da própria banca, aviso fora da vitrine e impressão. */

const CARTAZ = '/api/v1/feirante/banca/cartaz';

const cartaz = (extra: Partial<CartazDaBanca> = {}): CartazDaBanca => ({
  bancaId: 3,
  nome: 'Banca de Maria',
  boxes: [{ numero: 'A-3', setor: 'Verduras' }],
  folhas: [{ dias: [], boxes: [{ numero: 'A-3', setor: 'Verduras' }] }],
  visivelNaVitrine: true,
  ...extra,
});

/** Segundas no Estádio e quintas em Samambaia: duas folhas. */
const emDoisLugares = (): CartazDaBanca =>
  cartaz({
    boxes: [
      { numero: '3', setor: 'Setor Central', local: 'Estacionamento do Estádio' },
      { numero: '12', setor: 'Setor B', local: 'Estacionamento de Samambaia' },
    ],
    folhas: [
      {
        local: 'Estacionamento do Estádio',
        dias: [{ diaSemana: 1 }],
        boxes: [{ numero: '3', setor: 'Setor Central', local: 'Estacionamento do Estádio' }],
      },
      {
        local: 'Estacionamento de Samambaia',
        dias: [{ diaSemana: 4 }],
        boxes: [{ numero: '12', setor: 'Setor B', local: 'Estacionamento de Samambaia' }],
      },
    ],
  });

async function abrir() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(CartazFeirante);
  await estabilizar(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement, backend: TestBed.inject(HttpTestingController) };
}

describe('T-F13 cartaz da banca do feirante', () => {
  it('mostra o cartaz com nome, box e QR, sem aviso quando a banca está na vitrine', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).flush(cartaz());
    await estabilizar(fixture);
    expect(el.querySelector('h1')?.textContent).toBe('Cartaz da banca');
    expect(texto(el)).toContain('Banca de Maria');
    expect(texto(el)).toContain('Box A-3 · Verduras');
    expect(el.querySelector('svg[role="img"]')).not.toBeNull();
    expect(texto(el)).toContain('/bancas/3');
    expect(texto(el)).not.toContain(AVISO_FORA_DA_VITRINE_FEIRANTE);
    expect(botaoPorTexto(el, 'Voltar para Minha banca').getAttribute('href')).toBe('/minha-banca');
  });

  it('avisa na tela quando a banca está fora da vitrine, e o aviso não sai na impressão', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).flush(cartaz({ visivelNaVitrine: false }));
    await estabilizar(fixture);
    const aviso = el.querySelector('app-faixa-aviso')!;
    expect(aviso.textContent).toContain(AVISO_FORA_DA_VITRINE_FEIRANTE);
    // Botões e avisos ficam no bloco que a impressão esconde; o cartaz fica fora dele.
    expect(aviso.closest('.controles')).not.toBeNull();
    expect(el.querySelector('app-cartaz')!.closest('.controles')).toBeNull();
  });

  it('"Imprimir" abre a impressão do navegador', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).flush(cartaz());
    await estabilizar(fixture);
    const imprimir = vi.spyOn(TestBed.inject(DOCUMENT).defaultView!, 'print').mockImplementation(() => undefined);
    botaoPorTexto(el, 'Imprimir').click();
    expect(imprimir).toHaveBeenCalledTimes(1);
  });

  it('sem conexão: diz que precisa de internet e deixa tentar de novo', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).error(new ProgressEvent('error'), { status: 0 } as never);
    await estabilizar(fixture);
    expect(texto(el)).toContain('Sem conexão. Tente novamente.');
    expect(el.querySelector('app-cartaz')).toBeNull();
    botaoPorTexto(el, 'Tentar de novo').click();
    await estabilizar(fixture);
    backend.expectOne(CARTAZ).flush(cartaz());
    await estabilizar(fixture);
    expect(texto(el)).toContain('Banca de Maria');
  });

  it('com um lugar só, uma folha e sem escolha de lugar', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).flush(cartaz());
    await estabilizar(fixture);
    expect(el.querySelectorAll('app-cartaz').length).toBe(1);
    expect(el.querySelector('select')).toBeNull();
  });

  it('em dois lugares: uma folha por lugar em "Todos os lugares", e só a do lugar escolhido', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZ).flush(emDoisLugares());
    await estabilizar(fixture);
    const folhas = () =>
      Array.from(el.querySelectorAll('app-cartaz article')).map((a) => a.getAttribute('aria-label'));
    expect(folhas()).toEqual([
      'Cartaz da banca Banca de Maria, Estacionamento do Estádio',
      'Cartaz da banca Banca de Maria, Estacionamento de Samambaia',
    ]);
    const lugar = campoPorRotulo(el, 'Lugar') as unknown as HTMLSelectElement;
    expect(Array.from(lugar.options).map((o) => o.textContent?.trim())).toEqual([
      'Todos os lugares',
      'Estacionamento do Estádio',
      'Estacionamento de Samambaia',
    ]);
    // A escolha fica no bloco que a impressão esconde.
    expect(lugar.closest('.controles')).not.toBeNull();

    lugar.value = 'Estacionamento de Samambaia';
    lugar.dispatchEvent(new Event('change'));
    await estabilizar(fixture);
    expect(folhas()).toEqual(['Cartaz da banca Banca de Maria, Estacionamento de Samambaia']);
    expect(texto(el)).toContain('Box 12 · Setor B');
    expect(texto(el)).not.toContain('Box 3 ·');

    lugar.value = '';
    lugar.dispatchEvent(new Event('change'));
    await estabilizar(fixture);
    expect(folhas().length).toBe(2);
  });
});
