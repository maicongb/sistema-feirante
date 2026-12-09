package br.org.associacaofeirantes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.shared.util.PoliticaDePin;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PoliticaDePinTest {

    @ParameterizedTest
    @ValueSource(strings = {"123456", "654321", "111111", "000000", "121212", "123123", "112112", "234567",
            "987654", "12345", "1234567", "12a456", ""})
    void recusaPinFraco(String pin) {
        assertThat(PoliticaDePin.fraco(pin)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"483915", "135790", "102938", "908172"})
    void aceitaPinForte(String pin) {
        assertThat(PoliticaDePin.fraco(pin)).isFalse();
    }

    @Test
    void pinNuloEFraco() {
        assertThat(PoliticaDePin.fraco(null)).isTrue();
    }

    @Test
    void geraSempreSeisDigitosQuePassamNaPolitica() {
        for (int i = 0; i < 2000; i++) {
            String pin = PoliticaDePin.gerar();
            assertThat(pin).matches("\\d{6}");
            assertThat(PoliticaDePin.fraco(pin)).isFalse();
        }
    }
}
