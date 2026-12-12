package br.org.associacaofeirantes.auth.domain;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PoliticaDeSenhaTest {

    @Test
    void aceitaDe10a128Caracteres() {
        assertThat(PoliticaDeSenha.problema("123456789")).contains("A senha precisa ter pelo menos 10 caracteres.");
        assertThat(PoliticaDeSenha.problema("1234567890")).isEmpty();
        assertThat(PoliticaDeSenha.problema("a".repeat(128))).isEmpty();
        assertThat(PoliticaDeSenha.problema("a".repeat(129))).contains("A senha pode ter no máximo 128 caracteres.");
        assertThat(PoliticaDeSenha.problema(null)).isPresent();
        assertThat(PoliticaDeSenha.problema("")).isPresent();
    }

    @Test
    void contaComoAPessoaVeAcentosEspacosESimbolos() {
        assertThat(PoliticaDeSenha.problema("maçã verde")).isEmpty();
        assertThat(PoliticaDeSenha.problema("açaí é bom")).isEmpty();
        assertThat(PoliticaDeSenha.problema("          ")).isEmpty();
        // 9 emojis são 18 unidades UTF-16, mas 9 caracteres para quem digita.
        assertThat(PoliticaDeSenha.problema("🍅".repeat(9))).isPresent();
        assertThat(PoliticaDeSenha.problema("🍅".repeat(10))).isEmpty();
    }
}
