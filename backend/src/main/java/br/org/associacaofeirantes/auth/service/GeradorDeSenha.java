package br.org.associacaofeirantes.auth.service;

import java.security.SecureRandom;

/**
 * Senha inicial da Diretoria: 12 caracteres em 3 grupos de 4 ({@code kq7m-x4tz-9hwr}), sem os que se
 * confundem ao ler ou ditar (0/o, 1/l/i). Mostrada uma vez e nunca enviada (como o PIN da S1).
 */
public final class GeradorDeSenha {

    static final String ALFABETO = "abcdefghjkmnpqrstuvwxyz23456789";
    static final int GRUPOS = 3;
    static final int POR_GRUPO = 4;

    private static final SecureRandom ALEATORIO = new SecureRandom();

    private GeradorDeSenha() {
    }

    public static String gerar() {
        StringBuilder sb = new StringBuilder(GRUPOS * (POR_GRUPO + 1));
        for (int g = 0; g < GRUPOS; g++) {
            if (g > 0) {
                sb.append('-');
            }
            for (int i = 0; i < POR_GRUPO; i++) {
                sb.append(ALFABETO.charAt(ALEATORIO.nextInt(ALFABETO.length())));
            }
        }
        return sb.toString();
    }
}
