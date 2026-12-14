package br.org.associacaofeirantes.shared.util;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * F2-S8 (US-48, critérios 1 e 2): código Pix Copia e Cola estático. Os vetores são o "123456789" do CRC16-CCITT-FALSE
 * e o exemplo de Pix estático do Manual do BR Code do Banco Central.
 */
class PixCopiaEColaTest {

    /** Exemplo do manual: chave aleatória, "Fulano de Tal", BRASILIA, sem valor e identificador "***". */
    private static final String EXEMPLO_DO_MANUAL = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000"
            + "5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D";

    @Test
    void crcDoVetorPadrao() {
        assertThat(PixCopiaECola.crc16("123456789")).isEqualTo("29B1");
    }

    @Test
    void reproduzOExemploDoManualDoBancoCentral() {
        assertThat(PixCopiaECola.montar("123e4567-e12b-12d1-a456-426655440000", "Fulano de Tal", "BRASILIA", null,
                "***")).isEqualTo(EXEMPLO_DO_MANUAL);
        assertThat(PixCopiaECola.crc16(EXEMPLO_DO_MANUAL.substring(0, EXEMPLO_DO_MANUAL.length() - 4)))
                .isEqualTo("1D3D");
    }

    @Test
    void codigoComValorIdentificadorNomeECidadeSemAcento() {
        String codigo = PixCopiaECola.gerar("feira@associacao.org", "Associação dos Feirantes", "São Paulo",
                new BigDecimal("150.00"), "LANC42");
        assertThat(codigo).isEqualTo("00020126420014br.gov.bcb.pix0120feira@associacao.org"
                + "5204000053039865406150.005802BR5924Associacao dos Feirantes6009Sao Paulo62100506LANC426304C1A2");
        conferirCrc(codigo);

        Map<String, String> campos = campos(codigo);
        assertThat(campos.keySet()).containsExactly("00", "26", "52", "53", "54", "58", "59", "60", "62", "63");
        assertThat(campos(campos.get("26"))).containsEntry("00", "br.gov.bcb.pix")
                .containsEntry("01", "feira@associacao.org");
        assertThat(campos.get("54")).isEqualTo("150.00");
        assertThat(campos(campos.get("62"))).containsEntry("05", "LANC42");
    }

    @Test
    void valorSempreComDuasCasasEPonto() {
        assertThat(campos(PixCopiaECola.gerar("12345678909", "Feira", "Brasilia", new BigDecimal("40"), "LANC1")).get("54"))
                .isEqualTo("40.00");
        assertThat(campos(PixCopiaECola.gerar("12345678909", "Feira", "Brasilia", new BigDecimal("1234.5"), "LANC1"))
                .get("54")).isEqualTo("1234.50");
    }

    @Test
    void nomeECidadeCortadosNoTamanhoDoPadrao() {
        String codigo = PixCopiaECola.gerar("12345678909", "Associação dos Feirantes do Lago Sul",
                "Santo Antônio do Descoberto", new BigDecimal("10.00"), "LANC7");
        Map<String, String> campos = campos(codigo);
        assertThat(campos.get("59")).isEqualTo("Associacao dos Feirantes");
        assertThat(campos.get("60")).isEqualTo("Santo Antonio d");
        conferirCrc(codigo);
    }

    @Test
    void chaveDe77CaracteresCabeNoCampo26() {
        String chave = "a".repeat(64) + "@exemplo.org";
        assertThat(chave).hasSize(76);
        String codigo = PixCopiaECola.gerar(chave + "x", "Feira", "Brasilia", new BigDecimal("10.00"), "LANC1");
        assertThat(codigo).contains("2699");
        conferirCrc(codigo);
    }

    @Test
    void recusaValorZeroOuSemNome() {
        assertThatThrownBy(() -> PixCopiaECola.gerar("12345678909", "Feira", "Brasilia", BigDecimal.ZERO, "LANC1"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PixCopiaECola.gerar("12345678909", "  ", "Brasilia", BigDecimal.TEN, "LANC1"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> PixCopiaECola.gerar("12345678909", "Feira", null, BigDecimal.TEN, "LANC1"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    /** Confere o CRC de novo, de fora: tudo até "6304" e os 4 dígitos do fim. */
    static void conferirCrc(String codigo) {
        assertThat(codigo).matches(".*6304[0-9A-F]{4}$");
        assertThat(PixCopiaECola.crc16(codigo.substring(0, codigo.length() - 4)))
                .isEqualTo(codigo.substring(codigo.length() - 4));
    }

    /** Lê os campos ID-tamanho-valor de um nível do código. */
    static Map<String, String> campos(String texto) {
        Map<String, String> campos = new LinkedHashMap<>();
        int i = 0;
        while (i < texto.length()) {
            String id = texto.substring(i, i + 2);
            int tamanho = Integer.parseInt(texto.substring(i + 2, i + 4));
            campos.put(id, texto.substring(i + 4, i + 4 + tamanho));
            i += 4 + tamanho;
        }
        return campos;
    }
}
