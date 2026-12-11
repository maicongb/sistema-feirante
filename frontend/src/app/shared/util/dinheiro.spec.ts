import { formatarDinheiro, lerDinheiro, valorParaCampo } from './dinheiro';

describe('dinheiro (S6)', () => {
  it('formata em reais com vírgula e ponto de milhar', () => {
    expect(formatarDinheiro(0)).toBe('R$ 0,00');
    expect(formatarDinheiro(15.5)).toBe('R$ 15,50');
    expect(formatarDinheiro(1234.5)).toBe('R$ 1.234,50');
    expect(formatarDinheiro(1000000)).toBe('R$ 1.000.000,00');
  });

  it('valor para o campo de edição usa vírgula e 2 casas', () => {
    expect(valorParaCampo(120)).toBe('120,00');
    expect(valorParaCampo(0.5)).toBe('0,50');
  });

  it('lê vírgula, ponto de milhar, prefixo R$ e ponto decimal', () => {
    expect(lerDinheiro('1234,5')).toBe(1234.5);
    expect(lerDinheiro('1.234,50')).toBe(1234.5);
    expect(lerDinheiro('R$ 15')).toBe(15);
    expect(lerDinheiro('R$15,90')).toBe(15.9);
    expect(lerDinheiro('15.5')).toBe(15.5);
    expect(lerDinheiro('1.234')).toBe(1234);
    expect(lerDinheiro('12.345,6')).toBe(12345.6);
    expect(lerDinheiro('0')).toBe(0);
    expect(lerDinheiro(' 10 ')).toBe(10);
  });

  it('recusa vazio, texto, mais de 2 casas e formato quebrado', () => {
    for (const ruim of ['', '   ', 'abc', '10,123', '1,2,3', '1.23.4', '-5', '10,', ',5', 'R$']) {
      expect(lerDinheiro(ruim), ruim).toBeNull();
    }
  });
});
