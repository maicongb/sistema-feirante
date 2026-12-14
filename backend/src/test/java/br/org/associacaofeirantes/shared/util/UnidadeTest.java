package br.org.associacaofeirantes.shared.util;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class UnidadeTest {

    private static BigDecimal n(String v) {
        return new BigDecimal(v);
    }

    @Test
    void escreveAQuantidadeComoSeFalaNaFeira() {
        assertThat(Unidade.KG.quantidade(n("1.5"))).isEqualTo("1,5 kg");
        assertThat(Unidade.KG.quantidade(n("0.250"))).isEqualTo("0,25 kg");
        assertThat(Unidade.KG.quantidade(n("3"))).isEqualTo("3 kg");
        assertThat(Unidade.MACO.quantidade(n("1"))).isEqualTo("1 maço");
        assertThat(Unidade.MACO.quantidade(n("2"))).isEqualTo("2 maços");
        assertThat(Unidade.DUZIA.quantidade(n("1"))).isEqualTo("1 dúzia");
        assertThat(Unidade.LITRO.quantidade(n("1.5"))).isEqualTo("1,5 litro");
        assertThat(Unidade.LITRO.quantidade(n("2.5"))).isEqualTo("2,5 litros");
        assertThat(Unidade.UNIDADE.quantidade(n("12"))).isEqualTo("12 unidades");
    }

    @Test
    void conferePelaUnidade() {
        assertThat(Unidade.KG.problemaNaQuantidade(n("0.125"))).isNull();
        assertThat(Unidade.KG.problemaNaQuantidade(n("0.1255"))).isEqualTo("Use no máximo 3 casas depois da vírgula.");
        assertThat(Unidade.MACO.problemaNaQuantidade(n("2.0"))).isNull();
        assertThat(Unidade.MACO.problemaNaQuantidade(n("1.5"))).isEqualTo("Use um número inteiro de maços.");
        assertThat(Unidade.BANDEJA.problemaNaQuantidade(n("0"))).isEqualTo("Informe uma quantidade maior que zero.");
        assertThat(Unidade.BANDEJA.problemaNaQuantidade(null)).isEqualTo("Informe uma quantidade maior que zero.");
        assertThat(Unidade.KG.problemaNaQuantidade(n("999"))).isNull();
        assertThat(Unidade.KG.problemaNaQuantidade(n("999.001"))).isEqualTo("Quantidade alta demais. Confira a vírgula.");
    }

    @Test
    void subtotalArredondaOCentavo() {
        assertThat(Unidade.subtotal(n("8.50"), n("0.25"))).isEqualByComparingTo("2.13");
        assertThat(Unidade.subtotal(n("8.50"), n("1.5"))).isEqualByComparingTo("12.75");
        assertThat(Unidade.subtotal(n("3.33"), n("0.333"))).isEqualByComparingTo("1.11");
        assertThat(Unidade.subtotal(n("9999.99"), n("999")).scale()).isEqualTo(2);
    }

    @Test
    void leONomeDaUnidade() {
        assertThat(Unidade.de("kg")).contains(Unidade.KG);
        assertThat(Unidade.de(" maco ")).contains(Unidade.MACO);
        assertThat(Unidade.de("caixa")).isEmpty();
        assertThat(Unidade.de(null)).isEmpty();
    }
}
