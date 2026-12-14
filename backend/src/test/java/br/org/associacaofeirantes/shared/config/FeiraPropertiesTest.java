package br.org.associacaofeirantes.shared.config;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;

/** SEG-10: o pepper tem ao menos 32 bytes e é diferente do segredo do JWT. */
class FeiraPropertiesTest {

    private static final String JWT = "a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8";
    private static final String PEPPER = "f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1";

    private static FeiraProperties.Seguranca seguranca(String jwt, String pepper) {
        return new FeiraProperties.Seguranca(jwt, pepper, 30, 8, List.of(), false);
    }

    @Test
    void aceitaSegredosLongosEDiferentes() {
        assertThatCode(() -> seguranca(JWT, PEPPER)).doesNotThrowAnyException();
    }

    @Test
    void recusaPepperCurto() {
        assertThatThrownBy(() -> seguranca(JWT, "pepper-curto")).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void recusaPepperIgualAoSegredoDoJwt() {
        assertThatThrownBy(() -> seguranca(JWT, JWT)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("diferente");
    }
}
