/** FI-S4 (DI-2): aviso quando a data da reserva deixou de ter feira para a banca. */
export const AVISO_DA_RESERVA: Record<'FEIRA_CANCELADA' | 'NAO_VAI', string> = {
  FEIRA_CANCELADA: 'A feira deste dia foi cancelada. Avise o cliente.',
  NAO_VAI: 'Você não vai nesta data. Avise o cliente.',
};
