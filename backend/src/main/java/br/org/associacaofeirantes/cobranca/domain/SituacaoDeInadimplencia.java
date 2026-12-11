package br.org.associacaofeirantes.cobranca.domain;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Regra pura de inadimplência (RN-STA-01 e RN-STA-02): dado o vencimento mais antigo ainda em aberto, a tolerância
 * e "hoje" na data da feira, diz se há inadimplência, desde quando e se a banca continua na vitrine.
 * A conta é inclusiva: o último dia visível é o vencimento mais a tolerância.
 */
public record SituacaoDeInadimplencia(LocalDate inadimplenteDesde, boolean visivelNaVitrine,
        Integer diasToleranciaRestantes) {

    /** @param vencidoMaisAntigo menor vencimento entre os lançamentos vencidos em aberto; nulo se não há */
    public static SituacaoDeInadimplencia calcular(LocalDate vencidoMaisAntigo, int toleranciaDias, LocalDate hoje) {
        if (vencidoMaisAntigo == null) {
            return new SituacaoDeInadimplencia(null, true, null);
        }
        long restantes = ChronoUnit.DAYS.between(hoje, vencidoMaisAntigo.plusDays(toleranciaDias));
        return new SituacaoDeInadimplencia(vencidoMaisAntigo, restantes >= 0, (int) Math.max(0, restantes));
    }

    public boolean inadimplente() {
        return inadimplenteDesde != null;
    }

    /** Dias que restam para quem já está gravado como inadimplente; nulo se não há data. */
    public static Integer diasRestantes(LocalDate inadimplenteDesde, int toleranciaDias, LocalDate hoje) {
        return inadimplenteDesde == null ? null
                : calcular(inadimplenteDesde, toleranciaDias, hoje).diasToleranciaRestantes();
    }
}
