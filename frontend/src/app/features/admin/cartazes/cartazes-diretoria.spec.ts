import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { botaoPorTexto, campoPorRotulo, estabilizar, texto } from '../../../../testing/ajudas';
import { CartazDaBanca } from '../../../core/http/api.service';
import {
  AVISO_FORA_DA_VITRINE_DIRETORIA,
  CartazesDiretoria,
  SEM_BANCA_DO_ASSOCIADO,
  SEM_BANCAS,
  SEM_LUGAR,
} from './cartazes-diretoria';

/** F2-S2, critérios 11 a 13 (T-A14): cartazes de todas as bancas ou de um associado, um por folha. */

const CARTAZES = '/api/v1/admin/cartazes';

const cartaz = (bancaId: number, nome: string, visivelNaVitrine = true): CartazDaBanca => ({
  bancaId,
  nome,
  boxes: [{ numero: `A-${bancaId}`, setor: 'Verduras' }],
  folhas: [{ dias: [], boxes: [{ numero: `A-${bancaId}`, setor: 'Verduras' }] }],
  visivelNaVitrine,
});

const ESTADIO = 'Estacionamento do Estádio';
const SAMAMBAIA = 'Estacionamento de Samambaia';

/** Banca com uma folha em cada lugar dado, um box por lugar. */
const emLugares = (bancaId: number, nome: string, ...lugares: string[]): CartazDaBanca => {
  const folhas = lugares.map((local, i) => ({
    local,
    dias: [{ diaSemana: i + 1 }],
    boxes: [{ numero: `${bancaId}-${i}`, setor: 'Setor A', local }],
  }));
  return { bancaId, nome, boxes: folhas.flatMap((f) => f.boxes), folhas, visivelNaVitrine: true };
};

const semLugar = (bancaId: number, nome: string): CartazDaBanca => ({
  bancaId,
  nome,
  boxes: [],
  folhas: [{ dias: [], boxes: [] }],
  visivelNaVitrine: true,
});

const TRES_BANCAS = () => [
  emLugares(1, 'Banca da Ana', SAMAMBAIA),
  emLugares(2, 'Horta da Maria', ESTADIO, SAMAMBAIA),
  semLugar(3, 'Banca do Beto'),
];

const rotulos = (el: HTMLElement) =>
  Array.from(el.querySelectorAll<HTMLElement>('section.folha')).map((f) => f.getAttribute('aria-label'));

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

  it('em "Todos os lugares", agrupa por lugar em ordem alfabética, com as bancas sem lugar no fim', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZES).flush(TRES_BANCAS());
    await estabilizar(fixture);
    const grupos = Array.from(el.querySelectorAll('h2.grupo')).map((h) => h.textContent);
    expect(grupos).toEqual([SAMAMBAIA, ESTADIO, SEM_LUGAR]);
    expect(rotulos(el)).toEqual([
      `Cartaz de Banca da Ana, ${SAMAMBAIA}`,
      `Cartaz de Horta da Maria, ${SAMAMBAIA}`,
      `Cartaz de Horta da Maria, ${ESTADIO}`,
      'Cartaz de Banca do Beto',
    ]);
    expect(texto(el)).toContain('3 cartazes em 4 folhas, uma por lugar');
  });

  it('escolhendo um lugar, sai só a folha de lá de cada banca que vai lá, com o box de lá', async () => {
    const { fixture, el, backend } = await abrir();
    backend.expectOne(CARTAZES).flush(TRES_BANCAS());
    await estabilizar(fixture);
    const lugar = campoPorRotulo(el, 'Lugar') as unknown as HTMLSelectElement;
    const opcoes = Array.from(lugar.options).map((o) => o.textContent?.trim());
    expect(opcoes).toEqual(['Todos os lugares', SAMAMBAIA, ESTADIO]);
    lugar.value = SAMAMBAIA;
    lugar.dispatchEvent(new Event('change'));
    await estabilizar(fixture);
    expect(rotulos(el)).toEqual([
      `Cartaz de Banca da Ana, ${SAMAMBAIA}`,
      `Cartaz de Horta da Maria, ${SAMAMBAIA}`,
    ]);
    expect(texto(el)).toContain('2 cartazes, um por folha');
    expect(texto(el)).toContain('Box 2-1 · Setor A');
    expect(texto(el)).not.toContain('Box 2-0 ·');
  });

  it('com associado em dois lugares, as folhas dele na ordem da semana, sem título de grupo', async () => {
    const { fixture, el, backend } = await abrir('9');
    backend.expectOne(`${CARTAZES}?associadoId=9`).flush([emLugares(2, 'Horta da Maria', SAMAMBAIA, ESTADIO)]);
    await estabilizar(fixture);
    expect(el.querySelector('h2.grupo')).toBeNull();
    expect(rotulos(el)).toEqual([
      `Cartaz de Horta da Maria, ${SAMAMBAIA}`,
      `Cartaz de Horta da Maria, ${ESTADIO}`,
    ]);
    expect(texto(el)).toContain('1 cartaz em 2 folhas, uma por lugar');
    const lugar = campoPorRotulo(el, 'Lugar') as unknown as HTMLSelectElement;
    const opcoes = Array.from(lugar.options).map((o) => o.textContent?.trim());
    expect(opcoes).toEqual(['Todos os lugares', SAMAMBAIA, ESTADIO]);
  });
});
