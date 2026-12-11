package br.org.associacaofeirantes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import org.junit.jupiter.api.Test;

class TextoDeBuscaTest {

    @Test
    void tiraAcentoMaiusculaEEspacosRepetidos() {
        assertThat(TextoDeBusca.normalizar("  Maçã   VERDE ")).isEqualTo("maca verde");
        assertThat(TextoDeBusca.normalizar("Hortifrúti")).isEqualTo("hortifruti");
        assertThat(TextoDeBusca.normalizar("PÃO de AÇÚCAR")).isEqualTo("pao de acucar");
    }

    @Test
    void padraoTrataCuringasDoUsuarioComoTexto() {
        assertThat(TextoDeBusca.padraoContem("100%")).isEqualTo("%100\\%%");
        assertThat(TextoDeBusca.padraoContem("a_b")).isEqualTo("%a\\_b%");
    }
}
