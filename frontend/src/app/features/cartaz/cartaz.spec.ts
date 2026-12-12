import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { estabilizar, texto } from '../../../testing/ajudas';
import { Cartaz, MARGEM_QR, desenharQr, enderecoCurto, enderecoDaBanca } from './cartaz';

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
    fixture.componentRef.setInput('cartaz', {
      bancaId: 12,
      nome: 'Banca de Maria',
      boxes: [
        { numero: 'A-3', setor: 'Verduras' },
        { numero: 'B-7', setor: 'Frutas' },
      ],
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
});
