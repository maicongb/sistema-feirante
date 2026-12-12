import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, estabilizar, texto } from '../../../../testing/ajudas';
import { CartazDaBanca } from '../../../core/http/api.service';
import {
  AVISO_FORA_DA_VITRINE_DIRETORIA,
  CartazesDiretoria,
  SEM_BANCA_DO_ASSOCIADO,
  SEM_BANCAS,
} from './cartazes-diretoria';

/** F2-S2, critérios 11 a 13 (T-A14): cartazes de todas as bancas ou de um associado, um por folha. */

const CARTAZES = '/api/v1/admin/cartazes';

const cartaz = (bancaId: number, nome: string, visivelNaVitrine = true): CartazDaBanca => ({
  bancaId,
  nome,
  boxes: [{ numero: `A-${bancaId}`, setor: 'Verduras' }],
  visivelNaVitrine,
});

async function abrir(associado?: string) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(CartazesDiretoria);
  if (associado !== undefined) {
    fixture.componentRef.setInput('associado', associado);
  }
  await estabilizar(fixture);
  return { fixture, el: fixture.nativeElement as HTMLElement, backend: TestBed.inject(HttpTestingController) };
}

describe('T-A14 cartazes das bancas (Diretoria)', () => {
  it('lista um cartaz por banca, com a contagem e o aviso só na banca fora da vitrine', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZES).flush([cartaz(1, 'Banca da Ana'), cartaz(2, 'Banca do Beto', false)]);
    await estabilizar(fixture);
    expect(el.querySelector('h1')?.textContent).toBe('Cartazes das bancas');
    expect(texto(el)).toContain('2 cartazes, um por folha');
    const folhas = Array.from(el.querySelectorAll<HTMLElement>('section.folha'));
    expect(folhas.map((f) => f.getAttribute('aria-label'))).toEqual(['Cartaz de Banca da Ana', 'Cartaz de Banca do Beto']);
    expect(texto(folhas[0])).not.toContain(AVISO_FORA_DA_VITRINE_DIRETORIA);
    expect(texto(folhas[1])).toContain(AVISO_FORA_DA_VITRINE_DIRETORIA);
    expect(folhas[1].querySelector('app-faixa-aviso')!.classList).toContain('aviso');
    expect(botaoPorTexto(el, 'Voltar para Associados').getAttribute('href')).toBe('/diretoria/associados');
  });

  it('com associado, pede só a banca dele e volta para a ficha', async () => {
    const { fixture, el, backend } = await abrir('9');
    backend.expectOne(`${CARTAZES}?associadoId=9`).flush([cartaz(4, 'Banca da Cida')]);
    await estabilizar(fixture);
    expect(el.querySelector('h1')?.textContent).toBe('Cartaz da banca');
    expect(texto(el)).toContain('1 cartaz, numa folha');
    expect(botaoPorTexto(el, 'Voltar para o associado').getAttribute('href')).toBe('/diretoria/associados/9');
  });

  it('associado sem banca: explica que o cartaz aparece depois de abrir "Minha banca"', async () => {
    const { fixture, el, backend } = await abrir('9');
    backend.expectOne(`${CARTAZES}?associadoId=9`).flush([]);
    await estabilizar(fixture);
    expect(texto(el)).toContain(SEM_BANCA_DO_ASSOCIADO);
    expect(el.querySelector('app-cartaz')).toBeNull();
    expect(() => botaoPorTexto(el, 'Imprimir')).toThrow();
  });

  it('nenhuma banca ainda: explica o motivo', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZES).flush([]);
    await estabilizar(fixture);
    expect(texto(el)).toContain(SEM_BANCAS);
  });

  it('"Imprimir" abre a impressão do navegador', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZES).flush([cartaz(1, 'Banca da Ana')]);
    await estabilizar(fixture);
    const imprimir = vi.spyOn(TestBed.inject(DOCUMENT).defaultView!, 'print').mockImplementation(() => undefined);
    botaoPorTexto(el, 'Imprimir').click();
    expect(imprimir).toHaveBeenCalledTimes(1);
  });
});
