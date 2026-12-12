package br.org.associacaofeirantes.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.auth.domain.PoliticaDeSenha;
import java.util.HashSet;
import java.util.Set;
import org.junit.jupiter.api.Test;

class GeradorDeSenhaTest {

    @Test
    void geraTresGruposDeQuatroSemCaracteresAmbiguos() {
        for (int i = 0; i < 200; i++) {
            String senha = GeradorDeSenha.gerar();
            assertThat(senha).matches("[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}");
            assertThat(senha.replace("-", "")).hasSize(12).doesNotContainPattern("[01ilo]");
            assertThat(PoliticaDeSenha.problema(senha)).isEmpty();
        }
    }

    @Test
    void milGeracoesSemRepetir() {
        Set<String> vistas = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            assertThat(vistas.add(GeradorDeSenha.gerar())).isTrue();
        }
    }
}
