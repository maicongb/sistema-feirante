import {
  lerQuantidade,
  precoPorUnidade,
  quantidadeComUnidade,
  subtotal,
  textoDoPreco,
} from './unidade';

describe('unidade (etapa 2 do Pix da banca)', () => {
  it('escreve o preço por unidade', () => {
    expect(precoPorUnidade(8.5, 'KG')).toBe('R$ 8,50 o kg');
    expect(precoPorUnidade(10, 'DUZIA')).toBe('R$ 10,00 a dúzia');
    expect(precoPorUnidade(3, 'MACO')).toBe('R$ 3,00 o maço');
  });

  it('junta o preço em número e o texto livre', () => {
    expect(textoDoPreco({ preco: 8.5, unidade: 'KG', precoInfo: '3 kg por R$ 24' })).toBe(
      'R$ 8,50 o kg · 3 kg por R$ 24',
    );
    expect(textoDoPreco({ precoInfo: 'Preço na banca' })).toBe('Preço na banca');
    expect(textoDoPreco({ preco: 2, unidade: 'UNIDADE' })).toBe('R$ 2,00 a unidade');
    expect(textoDoPreco({})).toBeNull();
  });

  it('escreve a quantidade como o servidor', () => {
    expect(quantidadeComUnidade(1.5, 'KG')).toBe('1,5 kg');
    expect(quantidadeComUnidade(1, 'MACO')).toBe('1 maço');
    expect(quantidadeComUnidade(2, 'MACO')).toBe('2 maços');
    expect(quantidadeComUnidade(2.5, 'LITRO')).toBe('2,5 litros');
  });

  it('lê a quantidade pela unidade', () => {
    expect(lerQuantidade('', 'KG')).toBeNull();
    expect(lerQuantidade('1,5', 'KG')).toEqual({ valor: 1.5 });
    expect(lerQuantidade('0.25', 'KG')).toEqual({ valor: 0.25 });
    expect(lerQuantidade('2', 'MACO')).toEqual({ valor: 2 });
    expect(lerQuantidade('2,0', 'MACO')).toEqual({ valor: 2 });
    expect(lerQuantidade('1,5', 'MACO')).toEqual({ erro: 'Use um número inteiro de maços.' });
    expect(lerQuantidade('0', 'KG')).toEqual({ erro: 'Informe uma quantidade maior que zero.' });
    expect(lerQuantidade('1500', 'KG')).toEqual({ erro: 'Quantidade alta demais. Confira a vírgula.' });
    expect(lerQuantidade('0,2505', 'KG')).toEqual({ erro: 'Use no máximo 3 casas depois da vírgula.' });
    expect(lerQuantidade('2 kg', 'KG')).toEqual({ erro: 'Use só números. Ex.: 1,5.' });
  });

  it('arredonda o subtotal no centavo como o servidor', () => {
    expect(subtotal(8.5, 0.25)).toBe(2.13);
    expect(subtotal(8.5, 1.5)).toBe(12.75);
    expect(subtotal(3.33, 0.333)).toBe(1.11);
    expect(subtotal(0.1, 3)).toBe(0.3);
  });
});
