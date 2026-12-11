package br.org.associacaofeirantes.cobranca.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/** Texto sugerido para o feirante avisar a associação do pagamento pelo WhatsApp (US-19). Montado no servidor. */
public final class MensagemDePagamento {

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private MensagemDePagamento() {
    }

    public static String para(String nome, List<String> boxes, String descricao, LocalDate vencimento,
            BigDecimal valor) {
        String onde = boxes.isEmpty() ? "" : boxes.size() == 1 ? " (box " + boxes.get(0) + ")"
                : " (boxes " + String.join(", ", boxes) + ")";
        return "Olá! Sou " + nome + onde + ". Estou informando o pagamento de \"" + descricao + "\", vencimento "
                + DATA.format(vencimento) + ", no valor de " + dinheiro(valor) + ". Aguardo a conferência.";
    }

    static String dinheiro(BigDecimal valor) {
        return String.format(PT_BR, "R$ %,.2f", valor);
    }
}
