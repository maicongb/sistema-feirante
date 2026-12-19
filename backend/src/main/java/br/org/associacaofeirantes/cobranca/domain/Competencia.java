package br.org.associacaofeirantes.cobranca.domain;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

/**
 * Mês de referência da mensalidade, no formato AAAA-MM. O relatório aceita de 12 meses atrás até 1 mês à frente (Q-5,
 * C-10). A geração aceita de 12 meses atrás até o mês atual, porque a mensalidade cobra o uso de um mês que já
 * começou (plano-cobranca-pos-paga, PP-2).
 */
public final class Competencia {

    public static final int MESES_PARA_TRAS = 12;
    public static final int MESES_PARA_FRENTE = 1;

    private Competencia() {
    }

    /** Faixa do relatório do mês (C-10): de 12 meses atrás até 1 mês à frente. */
    public static YearMonth ler(String texto, LocalDate hoje) {
        return ler(texto, hoje, MESES_PARA_FRENTE);
    }

    /** Faixa da geração (PP-2): de 12 meses atrás até o mês atual. O mês que vem ainda não foi usado. */
    public static YearMonth lerParaGerar(String texto, LocalDate hoje) {
        return ler(texto, hoje, 0);
    }

    /**
     * Usa primeiro, paga depois (PP-1): a mensalidade do mês X vence no dia escolhido do mês X+1. Dezembro de 2026,
     * com o dia 10, vence em 10/01/2027.
     */
    public static LocalDate vencimento(YearMonth mes, int diaVencimento) {
        return mes.plusMonths(1).atDay(diaVencimento);
    }

    public static String rotulo(YearMonth mes) {
        return String.format("%02d/%d", mes.getMonthValue(), mes.getYear());
    }

    private static YearMonth ler(String texto, LocalDate hoje, int mesesParaFrente) {
        YearMonth atual = YearMonth.from(hoje);
        YearMonth menor = atual.minusMonths(MESES_PARA_TRAS);
        YearMonth maior = atual.plusMonths(mesesParaFrente);
        YearMonth mes;
        try {
            mes = YearMonth.parse(texto == null ? "" : texto.trim());
        } catch (DateTimeParseException e) {
            throw NegocioException.campoInvalido("competencia", "Escolha o mês no formato AAAA-MM.");
        }
        if (mes.isBefore(menor) || mes.isAfter(maior)) {
            throw NegocioException.campoInvalido("competencia",
                    "Escolha um mês entre " + rotulo(menor) + " e " + rotulo(maior) + ".");
        }
        return mes;
    }
}
