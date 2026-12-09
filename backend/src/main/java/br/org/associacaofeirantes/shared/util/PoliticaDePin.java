package br.org.associacaofeirantes.shared.util;

import java.security.SecureRandom;

/** Política do PIN (6 dígitos, sem padrão fraco) e geração segura. */
public final class PoliticaDePin {

    private static final SecureRandom ALEATORIO = new SecureRandom();

    private PoliticaDePin() {
    }

    public static boolean formatoValido(String pin) {
        return pin != null && pin.matches("\\d{6}");
    }

    /** Fraco: dígitos iguais, sequência crescente ou decrescente, ou bloco de 2 ou 3 dígitos repetido. */
    public static boolean fraco(String pin) {
        if (!formatoValido(pin)) {
            return true;
        }
        return sequencia(pin, 1) || sequencia(pin, -1) || repeticao(pin, 1) || repeticao(pin, 2)
                || repeticao(pin, 3);
    }

    public static String gerar() {
        String pin;
        do {
            pin = String.format("%06d", ALEATORIO.nextInt(1_000_000));
        } while (fraco(pin));
        return pin;
    }

    private static boolean sequencia(String pin, int passo) {
        for (int i = 1; i < pin.length(); i++) {
            if (pin.charAt(i) - pin.charAt(i - 1) != passo) {
                return false;
            }
        }
        return true;
    }

    private static boolean repeticao(String pin, int tamanho) {
        String bloco = pin.substring(0, tamanho);
        return bloco.repeat(pin.length() / tamanho).equals(pin);
    }
}
