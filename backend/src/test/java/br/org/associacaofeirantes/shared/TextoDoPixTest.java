package br.org.associacaofeirantes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.shared.util.TextoDoPix;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** F2-S8 (C-7, critério 4): nome do recebedor e cidade. */
class TextoDoPixTest {

    @Test
    void tiraAcentoECedilhaNoCodigo() {
        assertThat(TextoDoPix.paraOCodigo("Associação dos Feirantes", 25)).isEqualTo("Associacao dos Feirantes");
        assertThat(TextoDoPix.paraOCodigo("  São   Paulo ", 15)).isEqualTo("Sao Paulo");
        assertThat(TextoDoPix.paraOCodigo("Brasília", 15)).isEqualTo("Brasilia");
    }

    @Test
    void cortaNoTamanhoDoCampoSemEspacoNoFim() {
        assertThat(TextoDoPix.paraOCodigo("Associação dos Feirantes do Lago Sul", 25))
                .isEqualTo("Associacao dos Feirantes");
        assertThat(TextoDoPix.paraOCodigo("Santo Antônio do Descoberto", 15)).isEqualTo("Santo Antonio d");
    }

    @ParameterizedTest
    @ValueSource(strings = {"Associação dos Feirantes", "Feira Sto. Antônio", "Assoc. Feirantes - Ceilândia",
            "Feira 2", "Conceição"})
    void aceitaLetrasNumerosEspacoPontoEHifen(String texto) {
        assertThat(TextoDoPix.aceito(texto)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "Feira & Cia", "Feira <b>", "Feira/DF", "Feira, Lago", "Feira 😀",
            "Feira*"})
    void recusaSimbolos(String texto) {
        assertThat(TextoDoPix.aceito(texto)).isFalse();
    }

    @Test
    void limparJuntaEspacosEVazioViraVazio() {
        assertThat(TextoDoPix.limpar("  São   Paulo ")).contains("São Paulo");
        assertThat(TextoDoPix.limpar("   ")).isEmpty();
        assertThat(TextoDoPix.limpar(null)).isEmpty();
    }
}
