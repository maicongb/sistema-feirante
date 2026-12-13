package br.org.associacaofeirantes.cobranca.domain;

import java.math.BigDecimal;
import java.util.Locale;

/**
 * Uma linha da conta detalhada da mensalidade (FI-S5). {@code valor} nulo é uma linha só de aviso, como a de feira
 * cancelada; negativo é desconto, como o arredondamento.
 */
public record ItemDaConta(String descricao, BigDecimal valor) {

    private static final Locale PT_BR = Locale.of("pt", "BR");

    /** "R$ 1.234,50", como nas mensagens de pagamento. */
    public static String dinheiro(BigDecimal valor) {
        return String.format(PT_BR, "R$ %,.2f", valor);
    }
}
