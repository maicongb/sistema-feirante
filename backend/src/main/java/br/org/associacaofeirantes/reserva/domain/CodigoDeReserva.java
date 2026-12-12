package br.org.associacaofeirantes.reserva.domain;

import java.security.SecureRandom;
import java.util.Locale;
import java.util.Optional;

/**
 * Código legível de 8 caracteres, sem os que se confundem ao ditar ou ler (0, O, 1, I, L). Sorteado, nunca
 * sequencial: 31^8 códigos, perto de 40 bits, o que basta para servir de link de acompanhamento (F2-S9, C-1).
 */
public final class CodigoDeReserva {

    static final String ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    static final int TAMANHO = 8;
    private static final SecureRandom SORTEIO = new SecureRandom();

    private CodigoDeReserva() {
    }

    public static String novo() {
        StringBuilder sb = new StringBuilder(TAMANHO);
        for (int i = 0; i < TAMANHO; i++) {
            sb.append(ALFABETO.charAt(SORTEIO.nextInt(ALFABETO.length())));
        }
        return sb.toString();
    }

    /**
     * O código como o cliente o digitou ou abriu no link: tira os espaços das pontas e passa para maiúsculas.
     * Vazio quando o texto não tem o formato de um código (tamanho ou caractere fora do alfabeto).
     */
    public static Optional<String> normalizar(String texto) {
        if (texto == null) {
            return Optional.empty();
        }
        String codigo = texto.trim().toUpperCase(Locale.ROOT);
        if (codigo.length() != TAMANHO) {
            return Optional.empty();
        }
        for (int i = 0; i < codigo.length(); i++) {
            if (ALFABETO.indexOf(codigo.charAt(i)) < 0) {
                return Optional.empty();
            }
        }
        return Optional.of(codigo);
    }
}
