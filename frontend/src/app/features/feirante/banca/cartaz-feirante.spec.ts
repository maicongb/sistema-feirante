import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { CartazDaBanca } from '../../../core/http/api.service';
import { AVISO_FORA_DA_VITRINE_FEIRANTE, CartazFeirante } from './cartaz-feirante';

/** F2-S2, critérios 8 a 10 (T-F13): cartaz da própria banca, aviso fora da vitrine e impressão. */

const CARTAZ = '/api/v1/feirante/banca/cartaz';

const cartaz = (extra: Partial<CartazDaBanca> = {}): CartazDaBanca => ({
  bancaId: 3,
  nome: 'Banca de Maria',
  boxes: [{ numero: 'A-3', setor: 'Verduras' }],
  visivelNaVitrine: true,
  ...extra,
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
});
