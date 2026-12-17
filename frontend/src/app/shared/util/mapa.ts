/**
 * FI-S1: link para abrir o endereço no mapa do celular. O endereço não é guardado como link: o link é montado
 * aqui, sempre para o mesmo site de mapa, e o texto vai codificado.
 */
export function linkDoMapa(endereco: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}

/** O box como o servidor manda: a posição só existe quando o feirante informou. */
export interface BoxNoMapa {
  latitude?: number | null;
  longitude?: number | null;
}

/** Link para o ponto exato no mapa (latitude e longitude do box). */
export function linkDoPontoNoMapa(latitude: number, longitude: number): string {
  return linkDoMapa(`${latitude},${longitude}`);
}

/** O link do box no mapa, ou nulo quando o box não tem posição (a tela cai no mapa do endereço do lugar). */
export function linkDoBoxNoMapa(box: BoxNoMapa): string | null {
  return box.latitude === null || box.latitude === undefined || box.longitude === null || box.longitude === undefined
    ? null
    : linkDoPontoNoMapa(box.latitude, box.longitude);
}
