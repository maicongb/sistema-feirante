/** Datas e horas no fuso da associação (AR-5), no formato brasileiro. */

const FUSO = 'America/Sao_Paulo';

/** "2026-12-11" → "11/12/2026" (data de negócio, sem fuso). */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Instante → "11/12/2026 às 14:05", no fuso da associação. */
export function formatarDataHora(instante: string): string {
  const d = new Date(instante);
  const data = d.toLocaleDateString('pt-BR', { timeZone: FUSO });
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' });
  return `${data} às ${hora}`;
}

/** ISO: 1 = segunda ... 7 = domingo. */
export const NOMES_DOS_DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

export function nomeDoDia(diaSemana: number): string {
  return NOMES_DOS_DIAS[diaSemana - 1] ?? '';
}
