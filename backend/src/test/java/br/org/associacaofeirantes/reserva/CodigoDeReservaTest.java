package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.reserva.domain.CodigoDeReserva;
import org.junit.jupiter.api.Test;

/** F2-S9: o código do link é aceito em minúsculas e com espaços nas pontas; o resto não chega ao banco. */
class CodigoDeReservaTest {

    @Test
    void aceitaMinusculasEEspacosNasPontas() {
        assertThat(CodigoDeReserva.normalizar("R7K2M9XP")).contains("R7K2M9XP");
        assertThat(CodigoDeReserva.normalizar("  r7k2m9xp ")).contains("R7K2M9XP");
    }

    @Test
    void recusaOQueNaoTemOFormatoDeUmCodigo() {
        for (String texto : new String[] {null, "", "R7K2M9X", "R7K2M9XPQ", "R7K2 M9X", "R7K2M9X0", "R7K2M9XO",
                "R7K2M9X1", "R7K2M9XI", "R7K2M9XL", "R7K2M9X-", "../../xx", "R7K2M9XÇ", "12345678ABC"}) {
            assertThat(CodigoDeReserva.normalizar(texto)).as(String.valueOf(texto)).isEmpty();
        }
    }

    @Test
    void codigoSorteadoSempreTemOFormato() {
        for (int i = 0; i < 2_000; i++) {
            String codigo = CodigoDeReserva.novo();
            assertThat(CodigoDeReserva.normalizar(codigo)).contains(codigo);
        }
    }
}
