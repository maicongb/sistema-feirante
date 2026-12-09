package br.org.associacaofeirantes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.shared.util.Telefone;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class TelefoneTest {

    @ParameterizedTest
    @ValueSource(strings = {"(11) 98765-4321", "11987654321", "+55 11 98765-4321", "5511987654321",
            "  11 9 8765 4321 "})
    void normalizaCelularComOuSemMascara(String entrada) {
        assertThat(Telefone.normalizar(entrada)).contains("+5511987654321");
    }

    @Test
    void normalizaFixo() {
        assertThat(Telefone.normalizar("(11) 3456-7890")).contains("+551134567890");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "abc", "123", "1198765432", "11887654321", "00987654321", "1187654321x1x",
            "119876543210", "(11) 1456-7890"})
    void recusaInvalidos(String entrada) {
        assertThat(Telefone.normalizar(entrada)).isEmpty();
    }

    @Test
    void recusaNulo() {
        assertThat(Telefone.normalizar(null)).isEmpty();
    }

    @Test
    void mascaraNaoMostraONumeroInteiro() {
        String mascarado = Telefone.mascarar("+5511987655678");
        assertThat(mascarado).isEqualTo("+55 11 *****-5678").doesNotContain("98765");
    }
}
