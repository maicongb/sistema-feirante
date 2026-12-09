package br.org.associacaofeirantes.shared.util;

import java.util.Optional;

/** Normalização de telefone brasileiro para E.164 e máscara para log. */
public final class Telefone {

    private Telefone() {
    }

    /** Aceita com ou sem máscara, com ou sem +55. Devolve {@code +55DDNNNNNNNNN} ou vazio se inválido. */
    public static Optional<String> normalizar(String entrada) {
        if (entrada == null) {
            return Optional.empty();
        }
        String digitos = entrada.replaceAll("\\D", "");
        if ((digitos.length() == 12 || digitos.length() == 13) && digitos.startsWith("55")) {
            digitos = digitos.substring(2);
        }
        if (digitos.length() != 10 && digitos.length() != 11) {
            return Optional.empty();
        }
        // DDD de 11 a 99
        if (digitos.charAt(0) == '0' || digitos.charAt(1) == '0') {
            return Optional.empty();
        }
        // Celular (11 dígitos) começa com 9. Fixo (10 dígitos) começa com 2 a 5.
        char primeiro = digitos.charAt(2);
        if (digitos.length() == 11 && primeiro != '9') {
            return Optional.empty();
        }
        if (digitos.length() == 10 && (primeiro < '2' || primeiro > '5')) {
            return Optional.empty();
        }
        return Optional.of("+55" + digitos);
    }

    /** Ex.: {@code +5511987655678} vira {@code +55 11 *****-5678}. Nunca registre o telefone inteiro. */
    public static String mascarar(String e164) {
        if (e164 == null || e164.length() < 8) {
            return "***";
        }
        String ddd = e164.length() >= 5 ? e164.substring(3, 5) : "**";
        return "+55 " + ddd + " *****-" + e164.substring(e164.length() - 4);
    }
}
