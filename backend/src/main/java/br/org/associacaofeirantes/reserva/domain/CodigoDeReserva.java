package br.org.associacaofeirantes.reserva.domain;

import java.security.SecureRandom;

/** Código legível de 8 caracteres, sem os que se confundem ao ditar ou ler (0, O, 1, I, L). */
public final class CodigoDeReserva {

    static final String ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final SecureRandom SORTEIO = new SecureRandom();

    private CodigoDeReserva() {
    }

    public static String novo() {
        StringBuilder sb = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            sb.append(ALFABETO.charAt(SORTEIO.nextInt(ALFABETO.length())));
        }
        return sb.toString();
    }
}
