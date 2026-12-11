package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.Map;
import java.util.Set;

/**
 * Situação financeira de cada associado, para a lista e a ficha da Diretoria. A associação define a interface e a
 * cobrança a implementa: assim a associação não depende da cobrança (AR-10).
 */
public interface ResumoFinanceiroDoAssociado {

    /** Associados sem lançamento em aberto não aparecem no mapa. */
    Map<Long, Resumo> resumos(Collection<Long> associadoIds);

    /** Associados com algum lançamento em aberto já vencido. */
    Set<Long> idsEmAtraso();

    record Resumo(BigDecimal emAberto, BigDecimal vencido) {
        public static final Resumo ZERO = new Resumo(BigDecimal.ZERO.setScale(2), BigDecimal.ZERO.setScale(2));

        public boolean emAtraso() {
            return vencido.signum() > 0;
        }
    }
}
