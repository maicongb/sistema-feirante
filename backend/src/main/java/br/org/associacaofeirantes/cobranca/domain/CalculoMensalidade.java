package br.org.associacaofeirantes.cobranca.domain;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/** Mensalidade do associado: soma dos valores dos seus boxes (RN-MEN-02). Função pura, sem banco. */
public final class CalculoMensalidade {

    private CalculoMensalidade() {
    }

    /** {@code valor} vem preenchido quando há mensalidade a gerar; senão {@code motivo} diz por quê. */
    public record Calculo(BigDecimal valor, Optional<MotivoIgnorada> motivo) {
        public boolean gera() {
            return motivo.isEmpty();
        }
    }

    /**
     * @param valoresIndividuais um item por box cobrável; nulo significa "usar o valor padrão", zero é isenção
     * @param valorPadrao        valor padrão por box (precisa existir quando algum box o usa)
     */
    public static Calculo calcular(List<BigDecimal> valoresIndividuais, BigDecimal valorPadrao) {
        if (valoresIndividuais.isEmpty()) {
            return new Calculo(BigDecimal.ZERO.setScale(2), Optional.of(MotivoIgnorada.SEM_BOX));
        }
        BigDecimal soma = BigDecimal.ZERO.setScale(2);
        for (BigDecimal v : valoresIndividuais) {
            soma = soma.add(v != null ? v : valorPadrao);
        }
        if (soma.signum() <= 0) {
            return new Calculo(soma, Optional.of(MotivoIgnorada.ISENTO));
        }
        return new Calculo(soma, Optional.empty());
    }
}
