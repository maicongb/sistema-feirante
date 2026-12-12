import {
  BYTES_MAXIMOS_DA_FOTO,
  LADO_MAXIMO_DA_FOTO,
  QUALIDADES_DA_FOTO,
  codificarNoLimite,
  medidasReduzidas,
} from './reduzir-foto';

/** A redução de verdade (canvas) roda no E2E; aqui ficam as contas e a escolha da qualidade. */
describe('redução da foto no aparelho (F2-S3)', () => {
  it('lado maior fica em até 1280 px, mantendo a proporção', () => {
    expect(medidasReduzidas(4000, 3000)).toEqual({ largura: 1280, altura: 960 });
    expect(medidasReduzidas(3000, 4000)).toEqual({ largura: 960, altura: 1280 });
    expect(medidasReduzidas(4032, 1816)).toEqual({ largura: 1280, altura: 577 });
    expect(Math.max(...Object.values(medidasReduzidas(9000, 9000)))).toBe(LADO_MAXIMO_DA_FOTO);
  });

  it('foto pequena não é aumentada', () => {
    expect(medidasReduzidas(640, 480)).toEqual({ largura: 640, altura: 480 });
    expect(medidasReduzidas(1280, 720)).toEqual({ largura: 1280, altura: 720 });
  });

  it('faixa muito fina não some (pelo menos 1 px)', () => {
    expect(medidasReduzidas(20000, 3)).toEqual({ largura: 1280, altura: 1 });
  });

  it('baixa a qualidade aos poucos até caber em 300 KB', async () => {
    const tentadas: number[] = [];
    const tamanhoPorQualidade = (q: number) => Math.round(q * 500 * 1024);
    const foto = await codificarNoLimite(async (q) => {
      tentadas.push(q);
      return new Blob([new Uint8Array(tamanhoPorQualidade(q))], { type: 'image/jpeg' });
    });
    expect(foto!.size).toBeLessThanOrEqual(BYTES_MAXIMOS_DA_FOTO);
    expect(tentadas).toEqual([0.85, 0.75, 0.65, 0.55]);
  });

  it('para na primeira qualidade que já cabe', async () => {
    const tentadas: number[] = [];
    const foto = await codificarNoLimite(async (q) => {
      tentadas.push(q);
      return new Blob([new Uint8Array(100 * 1024)], { type: 'image/jpeg' });
    });
    expect(foto!.size).toBe(100 * 1024);
    expect(tentadas).toEqual([QUALIDADES_DA_FOTO[0]]);
  });

  it('se nenhuma qualidade couber, devolve a menor (o servidor aceita até 1 MB)', async () => {
    const foto = await codificarNoLimite(async (q) => new Blob([new Uint8Array(Math.round(400 * 1024 + q * 1000))]));
    expect(foto!.size).toBe(Math.round(400 * 1024 + QUALIDADES_DA_FOTO.at(-1)! * 1000));
  });

  it('devolve null quando o navegador não codifica nada', async () => {
    expect(await codificarNoLimite(async () => null)).toBeNull();
  });
});
