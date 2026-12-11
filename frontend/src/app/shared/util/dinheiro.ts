/** Dinheiro em reais, no formato brasileiro. A API trafega número com 2 casas; o app só exibe e envia (P-7). */

/** 1234.5 → "R$ 1.234,50" (espaço comum, sem espaço rígido, para o texto ser fácil de conferir e testar). */
export function formatarDinheiro(valor: number): string {
  return `R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** 1234.5 → "1234,50": o valor de um campo de edição. */
export function valorParaCampo(valor: number): string {
  return valor.toFixed(2).replace('.', ',');
}

/**
 * Lê o que a pessoa digitou: "1234,5", "1.234,50", "R$ 15" e "15.5". Devolve `null` se não for um valor
 * de até 2 casas decimais. Vírgula é sempre decimal; ponto só é milhar quando separa grupos de 3 dígitos.
 */
export function lerDinheiro(texto: string): number | null {
  const limpo = texto.replace(/^R\$/i, '').replace(/\s+/g, '');
  if (!limpo) {
    return null;
  }
  let normal: string;
  if (limpo.includes(',')) {
    if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(limpo)) {
      return null;
    }
    normal = limpo.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
    normal = limpo.replace(/\./g, '');
  } else if (/^\d+(\.\d{1,2})?$/.test(limpo)) {
    normal = limpo;
  } else {
    return null;
  }
  const valor = Number(normal);
  return Number.isFinite(valor) ? valor : null;
}
