package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;
import java.util.List;

/** O que a cobrança precisa saber de cada associado e dos boxes que ele ocupa hoje (RN-MEN-02). */
public interface BoxesParaCobranca {

    /** Todos os associados, com os boxes ativos de vínculo aberto. Quem não tem box vem com lista vazia. */
    List<AssociadoParaCobranca> todos();

    record AssociadoParaCobranca(long id, boolean suspenso, List<BoxCobravel> boxes) {
    }

    /** {@code valorIndividual} nulo significa "usar o valor padrão". Zero é isenção. */
    record BoxCobravel(String numero, BigDecimal valorIndividual) {
    }
}
