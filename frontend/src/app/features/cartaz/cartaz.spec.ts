import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { estabilizar, texto } from '../../../testing/ajudas';
import { CartazDaBanca } from '../../core/http/api.service';
import {
  Cartaz,
  MARGEM_QR,
  desenharQr,
  enderecoCurto,
  enderecoDaBanca,
  folhasDe,
  lugaresDas,
  textoDosDias,
  textoTambem,
} from './cartaz';

/** Horta da Maria: segundas no Estádio, quintas em Samambaia (o exemplo do plano). */
const HORTA: CartazDaBanca = {
  bancaId: 7,
  nome: 'Horta da Maria',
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
      dias: [{ diaSemana: 4, desde: '2027-01-07' }],
      boxes: [{ numero: '12', setor: 'Setor B', local: 'Estacionamento de Samambaia' }],
    },
  ],
  visivelNaVitrine: true,
};

describe('cartaz da banca (F2-S2)', () => {
  it('monta o endereço público da banca a partir da origem, com ou sem barra no fim', () => {
    expect(enderecoDaBanca('https://feira.exemplo.org.br', 12)).toBe('https://feira.exemplo.org.br/bancas/12');
    expect(enderecoDaBanca('https://feira.exemplo.org.br/', 12)).toBe('https://feira.exemplo.org.br/bancas/12');
  });

  it('o endereço curto tira só o protocolo', () => {
    expect(enderecoCurto('https://feira.exemplo.org.br/bancas/12')).toBe('feira.exemplo.org.br/bancas/12');
    expect(enderecoCurto('http://localhost:4200/bancas/3')).toBe('localhost:4200/bancas/3');
  });

  it('desenha o QR com nível Q e margem de 4 módulos num único caminho', () => {
    const qr = desenharQr('https://feira.exemplo.org.br/bancas/12', MARGEM_QR);
    // 38 bytes no nível Q cabem na versão 4: 33 módulos + 2 × 4 de margem.
    expect(qr.tamanho).toBe(41);
    expect(qr.caminho).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
    // Nada desenhado dentro da margem.
    const pontos = [...qr.caminho.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => m.slice(1).map(Number));
    for (const [x, y, largura] of pontos) {
      expect(x).toBeGreaterThanOrEqual(MARGEM_QR);
      expect(y).toBeGreaterThanOrEqual(MARGEM_QR);
      expect(y).toBeLessThan(qr.tamanho - MARGEM_QR);
      expect(x + largura).toBeLessThanOrEqual(qr.tamanho - MARGEM_QR);
    }
  });

  it('mostra nome, boxes, QR com nome acessível e endereço curto da origem atual', async () => {
    TestBed.configureTestingModule({});
    const origem = TestBed.inject(DOCUMENT).location.origin;
    const fixture = TestBed.createComponent(Cartaz);
    const boxes = [
      { numero: 'A-3', setor: 'Verduras' },
      { numero: 'B-7', setor: 'Frutas' },
    ];
    fixture.componentRef.setInput('cartaz', {
      bancaId: 12,
      nome: 'Banca de Maria',
      boxes,
      folhas: [{ dias: [], boxes }],
      visivelNaVitrine: true,
    });
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.nome')?.textContent).toContain('Banca de Maria');
    expect(texto(el)).toContain('Box A-3 · Verduras');
    expect(texto(el)).toContain('Box B-7 · Frutas');
    expect(texto(el)).toContain(enderecoCurto(`${origem}/bancas/12`));
    const svg = el.querySelector('svg[role="img"]')!;
    expect(svg.getAttribute('aria-label')).toBe('QR Code da página da banca');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(desenharQr(`${origem}/bancas/12`, MARGEM_QR).caminho);
  });

  it('escreve os dias no plural, com "a partir de" e "até" como na página da banca', () => {
    expect(textoDosDias([])).toBe('');
    expect(textoDosDias([{ diaSemana: 4 }])).toBe('Quintas');
    expect(textoDosDias([{ diaSemana: 1 }, { diaSemana: 4 }])).toBe('Segundas e quintas');
    expect(textoDosDias([{ diaSemana: 1 }, { diaSemana: 3 }, { diaSemana: 5 }])).toBe('Segundas, quartas e sextas');
    expect(textoDosDias([{ diaSemana: 4, desde: '2027-01-07' }])).toBe('Quintas, a partir de 07/01/2027');
    expect(textoDosDias([{ diaSemana: 1 }, { diaSemana: 4, ate: '2027-01-28' }])).toBe(
      'Segundas; quintas, até 28/01/2027',
    );
    expect(textoDosDias([{ diaSemana: 6, desde: '2027-01-02', ate: '2027-01-30' }])).toBe(
      'Sábados, de 02/01/2027 até 30/01/2027',
    );
  });

  it('a linha "Também" lista os outros lugares com os dias de lá, e some com um lugar só', () => {
    expect(textoTambem(HORTA.folhas, HORTA.folhas[0])).toBe('Também: quintas, Estacionamento de Samambaia');
    expect(textoTambem(HORTA.folhas, HORTA.folhas[1])).toBe('Também: segundas, Estacionamento do Estádio');
    expect(textoTambem([HORTA.folhas[0]], HORTA.folhas[0])).toBe('');
    const soBox = { local: 'Feira do Guará', dias: [], boxes: [{ numero: '9', setor: 'A', local: 'Feira do Guará' }] };
    expect(textoTambem([HORTA.folhas[0], soBox], HORTA.folhas[0])).toBe('Também: Feira do Guará');
  });

  it('sem folhas na resposta, uma folha só com todos os boxes; os lugares saem sem repetir', () => {
    const antigo = { ...HORTA, folhas: undefined as never };
    expect(folhasDe(antigo)).toEqual([{ dias: [], boxes: HORTA.boxes }]);
    expect(lugaresDas([HORTA, HORTA])).toEqual(['Estacionamento do Estádio', 'Estacionamento de Samambaia']);
  });

  it('cada folha mostra só o dia, o lugar e o box dela, o mesmo QR e os outros lugares em letra pequena', async () => {
    TestBed.configureTestingModule({});
    const origem = TestBed.inject(DOCUMENT).location.origin;
    const fixture = TestBed.createComponent(Cartaz);
    fixture.componentRef.setInput('cartaz', HORTA);
    fixture.componentRef.setInput('folha', HORTA.folhas[1]);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('article')?.getAttribute('aria-label')).toBe(
      'Cartaz da banca Horta da Maria, Estacionamento de Samambaia',
    );
    expect(el.querySelector('.dias')?.textContent).toBe('Quintas, a partir de 07/01/2027');
    expect(el.querySelector('.local')?.textContent).toBe('Estacionamento de Samambaia');
    expect(texto(el)).toContain('Box 12 · Setor B');
    expect(texto(el)).not.toContain('Box 3');
    expect(el.querySelector('.tambem')?.textContent).toBe('Também: segundas, Estacionamento do Estádio');
    expect(el.querySelector('svg path')?.getAttribute('d')).toBe(desenharQr(`${origem}/bancas/7`, MARGEM_QR).caminho);
  });

  it('sem folha escolhida desenha a primeira; banca sem lugar não mostra dia, lugar nem "Também"', async () => {
    TestBed.configureTestingModule({});
    const fixture = TestBed.createComponent(Cartaz);
    fixture.componentRef.setInput('cartaz', HORTA);
    await estabilizar(fixture);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.dias')?.textContent).toBe('Segundas');
    expect(texto(el)).toContain('Box 3 · Setor Central');

    fixture.componentRef.setInput('cartaz', { ...HORTA, boxes: [], folhas: [{ dias: [], boxes: [] }] });
    await estabilizar(fixture);
    expect(el.querySelector('.dias')).toBeNull();
    expect(el.querySelector('.local')).toBeNull();
    expect(el.querySelector('.tambem')).toBeNull();
    expect(el.querySelector('article')?.getAttribute('aria-label')).toBe('Cartaz da banca Horta da Maria');
  });
});
