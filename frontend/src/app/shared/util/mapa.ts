/**
 * FI-S1: link para abrir o endereço no mapa do celular. O endereço não é guardado como link: o link é montado
 * aqui, sempre para o mesmo site de mapa, e o texto vai codificado.
 */
export function linkDoMapa(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}
