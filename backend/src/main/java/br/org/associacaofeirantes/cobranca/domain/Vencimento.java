package br.org.associacaofeirantes.cobranca.domain;

import java.time.LocalDate;

/** "Vencido" é calculado: em aberto e com o vencimento antes de hoje, na data da feira. Vence no dia seguinte. */
public final class Vencimento {

    private Vencimento() {
    }

    public static boolean vencido(EstadoLancamento estado, LocalDate vencimento, LocalDate hoje) {
        return estado == EstadoLancamento.EM_ABERTO && vencimento.isBefore(hoje);
    }
}
