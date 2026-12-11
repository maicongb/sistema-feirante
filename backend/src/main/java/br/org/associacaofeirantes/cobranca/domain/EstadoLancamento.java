package br.org.associacaofeirantes.cobranca.domain;

/** Estados gravados. "Vencido" não é estado: é calculado pela data (RN-MEN-05). */
public enum EstadoLancamento {
    EM_ABERTO, PAGO, CANCELADO
}
