package br.org.associacaofeirantes.auth.domain;

import java.util.Optional;

/**
 * Senha da Diretoria (RN-ASS-10, AR-1): de 10 a 128 caracteres, contados como a pessoa os vê.
 * Sem regra de composição (P-3): uma frase curta é uma boa senha.
 */
public final class PoliticaDeSenha {

    public static final int MINIMO = 10;
    public static final int MAXIMO = 128;

    private PoliticaDeSenha() {
    }

    /** Vazio quando a senha serve; senão, a mensagem para a pessoa. */
    public static Optional<String> problema(String senha) {
        int tamanho = senha == null ? 0 : senha.codePointCount(0, senha.length());
        if (tamanho < MINIMO) {
            return Optional.of("A senha precisa ter pelo menos " + MINIMO + " caracteres.");
        }
        if (tamanho > MAXIMO) {
            return Optional.of("A senha pode ter no máximo " + MAXIMO + " caracteres.");
        }
        return Optional.empty();
    }
}
