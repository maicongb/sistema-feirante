import { arredondarCoordenada, lerCoordenada, textoDaCoordenada } from './coordenada';
import { linkDoBoxNoMapa, linkDoPontoNoMapa } from './mapa';

describe('coordenada', () => {
  it('aceita vírgula ou ponto e espaços soltos', () => {
    expect(lerCoordenada('-15,8765', 'latitude')).toEqual({ valor: -15.8765 });
    expect(lerCoordenada(' -48.098700 ', 'longitude')).toEqual({ valor: -48.0987 });
    expect(lerCoordenada('0', 'latitude')).toEqual({ valor: 0 });
    expect(lerCoordenada('-15, 8765', 'latitude')).toEqual({ valor: -15.8765 });
  });

  it('recusa vazio, texto, mais de 6 casas e fora da faixa, com a frase para a tela', () => {
    expect(lerCoordenada('', 'latitude')).toEqual({ erro: 'Informe a latitude.' });
    expect(lerCoordenada('   ', 'longitude')).toEqual({ erro: 'Informe a longitude.' });
    expect(lerCoordenada('abc', 'latitude')).toMatchObject({ erro: expect.stringContaining('Use só números') });
    expect(lerCoordenada('-15,1234567', 'latitude')).toEqual({ erro: 'Use no máximo 6 casas depois da vírgula.' });
    expect(lerCoordenada('90,5', 'latitude')).toEqual({ erro: 'A latitude vai de -90 a 90.' });
    expect(lerCoordenada('-181', 'longitude')).toEqual({ erro: 'A longitude vai de -180 a 180.' });
    expect(lerCoordenada('180', 'longitude')).toEqual({ valor: 180 });
  });

  it('mostra com vírgula e sem zeros de sobra, e arredonda o GPS em 6 casas', () => {
    expect(textoDaCoordenada(-15.8765)).toBe('-15,8765');
    expect(textoDaCoordenada(-48)).toBe('-48');
    expect(textoDaCoordenada(undefined)).toBe('');
    expect(arredondarCoordenada(-15.87654321)).toBe(-15.876543);
  });

  it('o link do box usa o ponto; sem posição não há link (a tela cai no endereço do lugar)', () => {
    expect(linkDoPontoNoMapa(-15.8765, -48.0987)).toBe(
      'https://www.google.com/maps/search/?api=1&query=-15.8765%2C-48.0987',
    );
    expect(linkDoBoxNoMapa({ latitude: -15.8765, longitude: -48.0987 })).toContain('query=-15.8765%2C-48.0987');
    expect(linkDoBoxNoMapa({})).toBeNull();
    expect(linkDoBoxNoMapa({ latitude: -15.8 })).toBeNull();
  });
});
