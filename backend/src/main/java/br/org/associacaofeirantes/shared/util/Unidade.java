package br.org.associacaofeirantes.shared.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;
import java.util.Optional;

/**
 * Unidade do preço do produto (etapa 2 do Pix da banca, docs/pix-da-banca.md seção 11). O cliente pede a quantidade
 * nessa unidade e o sistema soma preço vezes quantidade. Quilo e litro aceitam fração (1,5 kg); as outras, só
 * número inteiro.
 */
public enum Unidade {
    KG("kg", "kg", "o kg", true),
    UNIDADE("unidade", "unidades", "a unidade", false),
    MACO("maço", "maços", "o maço", false),
    DUZIA("dúzia", "dúzias", "a dúzia", false),
    BANDEJA("bandeja", "bandejas", "a bandeja", false),
    PACOTE("pacote", "pacotes", "o pacote", false),
    LITRO("litro", "litros", "o litro", true);

    /** Maior quantidade de um item: um engano de vírgula (150 em vez de 1,50) para aqui. */
    public static final BigDecimal QUANTIDADE_MAXIMA = new BigDecimal("999");

    /** Casas depois da vírgula na quantidade de quem aceita fração (gramas no quilo, mililitros no litro). */
    public static final int CASAS_DA_FRACAO = 3;

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    private final String singular;
    private final String plural;
    private final String porUnidade;
    private final boolean fracionaria;

    Unidade(String singular, String plural, String porUnidade, boolean fracionaria) {
        this.singular = singular;
        this.plural = plural;
        this.porUnidade = porUnidade;
        this.fracionaria = fracionaria;
    }

    public boolean fracionaria() {
        return fracionaria;
    }

    /** "o kg", "a dúzia": para escrever "R$ 8,50 o kg". */
    public String porUnidade() {
        return porUnidade;
    }

    public static Optional<Unidade> de(String texto) {
        if (texto == null || texto.isBlank()) {
            return Optional.empty();
        }
        try {
            return Optional.of(valueOf(texto.trim().toUpperCase(Locale.ROOT)));
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    /** Nulo quando a quantidade serve; senão, a mensagem para o cliente. */
    public String problemaNaQuantidade(BigDecimal quantidade) {
        if (quantidade == null || quantidade.signum() <= 0) {
            return "Informe uma quantidade maior que zero.";
        }
        if (quantidade.compareTo(QUANTIDADE_MAXIMA) > 0) {
            return "Quantidade alta demais. Confira a vírgula.";
        }
        BigDecimal limpa = quantidade.stripTrailingZeros();
        if (!fracionaria && limpa.scale() > 0) {
            return "Use um número inteiro de " + plural + ".";
        }
        if (fracionaria && limpa.scale() > CASAS_DA_FRACAO) {
            return "Use no máximo " + CASAS_DA_FRACAO + " casas depois da vírgula.";
        }
        return null;
    }

    /** "1,5 kg", "2 maços", "1 dúzia". Abaixo de 2 fica no singular, como se fala na feira. */
    public String quantidade(BigDecimal quantidade) {
        DecimalFormat formato = new DecimalFormat("0.###", DecimalFormatSymbols.getInstance(PT_BR));
        String numero = formato.format(quantidade);
        return numero + " " + (quantidade.compareTo(BigDecimal.TWO) < 0 ? singular : plural);
    }

    /** Preço vezes quantidade, em centavos arredondados para o mais próximo. */
    public static BigDecimal subtotal(BigDecimal preco, BigDecimal quantidade) {
        return preco.multiply(quantidade).setScale(2, RoundingMode.HALF_UP);
    }
}
