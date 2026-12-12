package br.org.associacaofeirantes.shared;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.shared.util.ChavePix;
import br.org.associacaofeirantes.shared.util.ChavePix.Reconhecida;
import br.org.associacaofeirantes.shared.util.ChavePix.Tipo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** F2-S8 (C-6, critério 3): a chave entra no código só no formato do padrão. */
class ChavePixTest {

    @ParameterizedTest
    @CsvSource(delimiter = '|', value = {
            "123e4567-e12b-12d1-a456-426655440000 | ALEATORIA | 123e4567-e12b-12d1-a456-426655440000",
            "  123E4567-E12B-12D1-A456-426655440000 | ALEATORIA | 123e4567-e12b-12d1-a456-426655440000",
            "Feira@Associacao.org | EMAIL | feira@associacao.org",
            "tesouraria.feira+pix@exemplo.com.br | EMAIL | tesouraria.feira+pix@exemplo.com.br",
            "+5561987654321 | TELEFONE | +5561987654321",
            "+55 (61) 98765-4321 | TELEFONE | +5561987654321",
            "123.456.789-09 | CPF | 12345678909",
            "12345678909 | CPF | 12345678909",
            "11.222.333/0001-81 | CNPJ | 11222333000181",
            "11222333000181 | CNPJ | 11222333000181"})
    void reconheceEEscreveComoOPadrao(String entrada, Tipo tipo, String valor) {
        assertThat(ChavePix.reconhecer(entrada)).contains(new Reconhecida(tipo, valor));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "abc", "feira@", "@associacao.org", "feira @associacao.org",
            "feira@associacao", "(61) 98765-4321", "61987654321", "+5561345678901", "+55 61 3456-7890",
            "+1 202 555 0100", "123.456.789-00", "111.111.111-11", "11.222.333/0001-80", "00000000000000",
            "12ABC34501DE35", "chave qualquer 123"})
    void naoReconheceOQueOPadraoNaoAceita(String entrada) {
        assertThat(ChavePix.reconhecer(entrada)).isEmpty();
    }

    @Test
    void nuloNaoEChave() {
        assertThat(ChavePix.reconhecer(null)).isEmpty();
    }

    @Test
    void emailMaiorQue77NaoEChave() {
        String longo = "a".repeat(70) + "@exemplo.org";
        assertThat(ChavePix.reconhecer(longo)).isEmpty();
    }
}
