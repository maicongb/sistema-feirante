/** Latitude e longitude do box no mapa: como a pessoa digita ou cola, e como mostramos de volta. */

export type Eixo = 'latitude' | 'longitude';

const LIMITE: Record<Eixo, number> = { latitude: 90, longitude: 180 };

/**
 * Lê o que a pessoa digitou ou colou. Aceita vírgula ou ponto como separador ("-15,8765" ou "-15.8765") e espaços
 * soltos. No máximo 6 casas, como o servidor guarda (cerca de 10 cm). Devolve o número ou a mensagem para a tela.
 */
export function lerCoordenada(texto: string, eixo: Eixo): { valor: number } | { erro: string } {
  const nome = eixo === 'latitude' ? 'a latitude' : 'a longitude';
  const limpo = texto.trim().replace(/\s+/g, '').replace(',', '.');
  if (!limpo) {
    return { erro: `Informe ${nome}.` };
  }
  if (!/^-?\d{1,3}(\.\d{1,6})?$/.test(limpo)) {
    return {
      erro: /\.\d{7,}$/.test(limpo)
        ? 'Use no máximo 6 casas depois da vírgula.'
        : `Use só números e uma vírgula. Ex.: ${eixo === 'latitude' ? '-15,876500' : '-48,098700'}.`,
    };
  }
  const valor = Number(limpo);
  if (Math.abs(valor) > LIMITE[eixo]) {
    return {
      erro: `${eixo === 'latitude' ? 'A latitude' : 'A longitude'} vai de -${LIMITE[eixo]} a ${LIMITE[eixo]}.`,
    };
  }
  return { valor };
}

/** Mostra com vírgula, sem zeros de sobra: -15.8765 vira "-15,8765". */
export function textoDaCoordenada(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) {
    return '';
  }
  return String(Number(valor.toFixed(6))).replace('.', ',');
}

/** Posição guardada pelo aparelho (GPS) arredondada para as 6 casas que o servidor aceita. */
export function arredondarCoordenada(valor: number): number {
  return Number(valor.toFixed(6));
}
