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

/** Hoje na data da feira ("2026-12-11"), não na do aparelho. */
export function hojeIso(agora: Date = new Date()): string {
  return agora.toLocaleDateString('sv-SE', { timeZone: FUSO });
}

/** "2026-12-15" → "2026-12-16": o dia seguinte, sem passar por fuso. */
export function diaSeguinte(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia + 1)).toISOString().slice(0, 10);
}

/** Mês de hoje na feira ("2026-12"). */
export function competenciaAtual(agora: Date = new Date()): string {
  return hojeIso(agora).slice(0, 7);
}

/** "2026-12" somado a n meses, sem passar por fuso. */
export function somarMeses(competencia: string, meses: number): string {
  const [ano, mes] = competencia.split('-').map(Number);
  const indice = ano * 12 + (mes - 1) + meses;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

const NOMES_DOS_MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/** "2026-12" → "Dezembro". */
export function nomeDoMes(competencia: string): string {
  return NOMES_DOS_MESES[Number(competencia.split('-')[1]) - 1] ?? '';
}

/** "2026-12" → "12/2026". */
export function formatarCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return `${mes}/${ano}`;
}

/** Instante → "11/12", o dia e o mês na data da feira. */
export function formatarDiaMes(instante: string): string {
  return formatarDataHora(instante).slice(0, 5);
}
