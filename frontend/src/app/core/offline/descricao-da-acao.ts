import { AcaoNaFila } from './armazenamento-local';

/** Nomes que o aparelho já conhece (caches de leitura) para escrever a descrição de uma ação. */
export interface NomesConhecidos {
  produtos: ReadonlyMap<number, string>;
  reservas: ReadonlyMap<number, string>;
  competencias: ReadonlyMap<number, string>;
  comunicados: ReadonlyMap<number, string>;
}

export const SEM_NOMES: NomesConhecidos = {
  produtos: new Map(),
  reservas: new Map(),
  competencias: new Map(),
  comunicados: new Map(),
};

const VERBO_RESERVA = { confirmacao: 'Confirmar', recusa: 'Recusar', conclusao: 'Marcar como retirada' } as const;

/**
 * Descrição em português simples do que a ação faz (S9, seção 6.1.1). Nunca leva nome nem telefone de cliente.
 * Sem o nome no cache do aparelho, usa uma frase genérica.
 */
export function descreverAcao(acao: AcaoNaFila, nomes: NomesConhecidos = SEM_NOMES): string {
  switch (acao.tipo) {
    case 'disponibilidade': {
      const nome = nomes.produtos.get(acao.produtoId);
      const estado = acao.corpo.disponivel ? 'disponível' : 'indisponível';
      return nome ? `Marcar “${nome}” como ${estado}` : `Marcar um produto como ${estado}`;
    }
    case 'reserva': {
      const codigo = nomes.reservas.get(acao.reservaId);
      const verbo = VERBO_RESERVA[acao.acaoReserva];
      return codigo ? `${verbo} a reserva ${codigo}` : `${verbo} uma reserva`;
    }
    case 'pagamento': {
      const competencia = nomes.competencias.get(acao.lancamentoId);
      return competencia ? `Avisar o pagamento da mensalidade de ${competencia}` : 'Avisar o pagamento de uma cobrança';
    }
    case 'leitura': {
      const titulo = nomes.comunicados.get(acao.comunicadoId);
      return titulo ? `Marcar o comunicado “${titulo}” como lido` : 'Marcar um comunicado como lido';
    }
  }
}

/** O que acontece se a pessoa descartar a ação (confirmação do diálogo). */
export function consequenciaDoDescarte(acao: AcaoNaFila): string {
  switch (acao.tipo) {
    case 'disponibilidade':
      return 'O produto continua como está no servidor.';
    case 'reserva':
      return 'A reserva continua como estava e o cliente não é avisado por aqui.';
    case 'pagamento':
      return 'A Diretoria não fica sabendo por aqui. Se já pagou, avise pelo WhatsApp.';
    case 'leitura':
      return 'O comunicado continua como não lido.';
  }
}

/** "04/2026" a partir de "2026-04". */
export function competenciaCurta(competencia: string): string {
  const [ano, mes] = competencia.split('-');
  return ano && mes ? `${mes}/${ano}` : competencia;
}
