import { formatarDinheiro } from './dinheiro';

/**
 * Unidade do preço do produto (etapa 2 do Pix da banca). Igual à do servidor (shared.util.Unidade): quilo e litro
 * aceitam fração; as outras, só número inteiro. O servidor confere de novo e guarda o preço da hora do pedido.
 */
export type Unidade = 'KG' | 'UNIDADE' | 'MACO' | 'DUZIA' | 'BANDEJA' | 'PACOTE' | 'LITRO';

interface DadosDaUnidade {
  valor: Unidade;
  /** Para a lista do formulário do produto. */
  rotulo: string;
  singular: string;
  plural: string;
  /** "o kg", "a dúzia": para escrever "R$ 8,50 o kg". */
  porUnidade: string;
  fracionaria: boolean;
}

export const UNIDADES: readonly DadosDaUnidade[] = [
  { valor: 'KG', rotulo: 'Quilo (kg)', singular: 'kg', plural: 'kg', porUnidade: 'o kg', fracionaria: true },
  { valor: 'UNIDADE', rotulo: 'Unidade', singular: 'unidade', plural: 'unidades', porUnidade: 'a unidade', fracionaria: false },
  { valor: 'MACO', rotulo: 'Maço', singular: 'maço', plural: 'maços', porUnidade: 'o maço', fracionaria: false },
  { valor: 'DUZIA', rotulo: 'Dúzia', singular: 'dúzia', plural: 'dúzias', porUnidade: 'a dúzia', fracionaria: false },
  { valor: 'BANDEJA', rotulo: 'Bandeja', singular: 'bandeja', plural: 'bandejas', porUnidade: 'a bandeja', fracionaria: false },
  { valor: 'PACOTE', rotulo: 'Pacote', singular: 'pacote', plural: 'pacotes', porUnidade: 'o pacote', fracionaria: false },
  { valor: 'LITRO', rotulo: 'Litro', singular: 'litro', plural: 'litros', porUnidade: 'o litro', fracionaria: true },
];

export const QUANTIDADE_MAXIMA = 999;

export function dadosDaUnidade(unidade: string | null | undefined): DadosDaUnidade | null {
  return UNIDADES.find((u) => u.valor === unidade) ?? null;
}

/** "R$ 8,50 o kg". */
export function precoPorUnidade(preco: number, unidade: string): string {
  const u = dadosDaUnidade(unidade);
  return u ? `${formatarDinheiro(preco)} ${u.porUnidade}` : formatarDinheiro(preco);
}

/** O que aparece ao lado do produto: o preço em número primeiro, depois o texto livre, se houver. */
export function textoDoPreco(p: { preco?: number | null; unidade?: string | null; precoInfo?: string | null }):
  | string
  | null {
  const partes: string[] = [];
  if (p.preco != null && p.unidade) {
    partes.push(precoPorUnidade(p.preco, p.unidade));
  }
  if (p.precoInfo) {
    partes.push(p.precoInfo);
  }
  return partes.length ? partes.join(' · ') : null;
}

/** "1,5 kg", "2 maços". Abaixo de 2 fica no singular, como no servidor. */
export function quantidadeComUnidade(quantidade: number, unidade: string): string {
  const u = dadosDaUnidade(unidade);
  const numero = quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
  if (!u) {
    return numero;
  }
  return `${numero} ${quantidade < 2 ? u.singular : u.plural}`;
}

export type LeituraDaQuantidade = { valor: number } | { erro: string };

/**
 * Lê a quantidade digitada na unidade do produto: "1,5", "1.5", "2". Vazio dá `null` (o cliente não quer o
 * produto). As regras e as mensagens são as do servidor.
 */
export function lerQuantidade(texto: string, unidade: string): LeituraDaQuantidade | null {
  const limpo = texto.trim().replace(',', '.');
  if (!limpo) {
    return null;
  }
  const u = dadosDaUnidade(unidade);
  if (!/^\d+(\.\d+)?$/.test(limpo)) {
    return { erro: 'Use só números. Ex.: ' + (u?.fracionaria ? '1,5' : '2') + '.' };
  }
  const valor = Number(limpo);
  const casas = limpo.includes('.') ? limpo.split('.')[1].replace(/0+$/, '').length : 0;
  if (!(valor > 0)) {
    return { erro: 'Informe uma quantidade maior que zero.' };
  }
  if (valor > QUANTIDADE_MAXIMA) {
    return { erro: 'Quantidade alta demais. Confira a vírgula.' };
  }
  if (u && !u.fracionaria && casas > 0) {
    return { erro: `Use um número inteiro de ${u.plural}.` };
  }
  if (casas > 3) {
    return { erro: 'Use no máximo 3 casas depois da vírgula.' };
  }
  return { valor };
}

/** Preço vezes quantidade, em centavos arredondados para o mais próximo (meio centavo sobe), como no servidor. */
export function subtotal(preco: number, quantidade: number): number {
  const centavos = Math.round(preco * 100) * quantidade;
  return Math.round(centavos + 1e-9) / 100;
}
