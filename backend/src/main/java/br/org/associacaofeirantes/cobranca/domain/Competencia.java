package br.org.associacaofeirantes.cobranca.domain;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;

/** Mês de referência da mensalidade, no formato AAAA-MM. Vai de 12 meses atrás até 1 mês à frente (Q-5). */
public final class Competencia {

    public static final int MESES_PARA_TRAS = 12;
    public static final int MESES_PARA_FRENTE = 1;

    private Competencia() {
    }

    public static YearMonth ler(String texto, LocalDate hoje) {
        YearMonth atual = YearMonth.from(hoje);
        YearMonth menor = atual.minusMonths(MESES_PARA_TRAS);
        YearMonth maior = atual.plusMonths(MESES_PARA_FRENTE);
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

    public static String rotulo(YearMonth mes) {
        return String.format("%02d/%d", mes.getMonthValue(), mes.getYear());
    }
}
