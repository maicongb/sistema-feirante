package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.shared.util.PixCopiaECola;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** F2-S8 (US-48), critérios 8 a 11: o Pix Copia e Cola com valor que o feirante vê em cada cobrança em aberto. */
class PixCopiaEColaIT extends InadimplenciaBase {

    private static final String LANCAMENTOS = "/api/v1/feirante/lancamentos";

    private void configurarPix(String chave, String nome, String cidade) throws Exception {
        StringBuilder corpo = new StringBuilder("{\"senhaAtual\":\"" + SENHA_DIRETORIA
                + "\",\"valorPadraoBox\":100,\"diaVencimento\":10");
        if (chave != null) {
            corpo.append(",\"chavePix\":\"").append(chave).append('"');
        }
        if (nome != null) {
            corpo.append(",\"pixNomeRecebedor\":\"").append(nome).append('"');
        }
        if (cidade != null) {
            corpo.append(",\"pixCidade\":\"").append(cidade).append('"');
        }
        colocar(ADMIN + "/configuracao", tokenDiretoria(), corpo.append('}').toString()).andExpect(status().isOk());
    }

    private Map<String, Object> lancamento(String token, long id) throws Exception {
        String json = buscar(LANCAMENTOS, token).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        List<Map<String, Object>> lista = JsonPath.read(json, "$[?(@.id == " + id + ")]");
        assertThat(lista).hasSize(1);
        return lista.get(0);
    }

    /** CRC16-CCITT-FALSE, conferido à parte do código de produção. */
    private static String crc16(String texto) {
        int crc = 0xFFFF;
        for (byte b : texto.getBytes(java.nio.charset.StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                crc = (crc & 0x8000) != 0 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }

    @Test
    void cobrancaEmAbertoTrazOCodigoComOValorEOIdentificador() throws Exception {
        configurarPix("Feira@Associacao.org", "Associação dos Feirantes", "São Paulo");
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = avulsa(maria, "150", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");

        String codigo = (String) lancamento(token, id).get("pixCopiaECola");
        assertThat(codigo).isEqualTo(PixCopiaECola.gerar("feira@associacao.org", "Associação dos Feirantes",
                "São Paulo", new BigDecimal("150.00"), "LANC" + id));
        assertThat(codigo).contains("0014br.gov.bcb.pix", "5406150.00", "5924Associacao dos Feirantes",
                "6009Sao Paulo", "LANC" + id);
        assertThat(codigo.substring(codigo.length() - 4)).isEqualTo(crc16(codigo.substring(0, codigo.length() - 4)));
    }

    @Test
    void cadaCobrancaTemOProprioValorEVencidaContinuaComOValorOriginal() throws Exception {
        configurarPix("12345678909", "Associacao", "Brasilia");
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long vencida = avulsa(maria, "40", hoje().minusDays(5));
        long futura = avulsa(maria, "1234.5", hoje().plusDays(5));
        String token = tokenFeirante(TEL, "483915");

        assertThat((String) lancamento(token, vencida).get("pixCopiaECola")).contains("540540.00", "LANC" + vencida);
        assertThat((String) lancamento(token, futura).get("pixCopiaECola")).contains("54071234.50",
                "LANC" + futura);
    }

    @Test
    void pagoOuCanceladoNaoTrazCodigo() throws Exception {
        configurarPix("feira@associacao.org", "Associacao", "Brasilia");
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long paga = avulsa(maria, "50", hoje().plusDays(3));
        long cancelada = avulsa(maria, "60", hoje().plusDays(3));
        baixar(paga, hoje().toString(), "PIX").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + cancelada + "/cancelamento", tokenDiretoria(), "{\"motivo\":\"Erro\"}")
                .andExpect(status().isOk());
        String token = tokenFeirante(TEL, "483915");

        assertThat(lancamento(token, paga)).doesNotContainKey("pixCopiaECola");
        assertThat(lancamento(token, cancelada)).doesNotContainKey("pixCopiaECola");
    }

    /** Pronto 2: sem nome, sem cidade ou com chave que o padrão não reconhece, nada de código; a chave segue. */
    @Test
    void semConfiguracaoCompletaNaoHaCodigoEAChaveContinua() throws Exception {
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = avulsa(maria, "70", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");

        configurarPix("feira@associacao.org", null, "Brasilia");
        assertThat(lancamento(token, id)).doesNotContainKey("pixCopiaECola");
        configurarPix("feira@associacao.org", "Associacao", null);
        assertThat(lancamento(token, id)).doesNotContainKey("pixCopiaECola");
        configurarPix("chave qualquer", "Associacao", "Brasilia");
        assertThat(lancamento(token, id)).doesNotContainKey("pixCopiaECola");
        buscar("/api/v1/feirante/pagamento", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.chavePix").value("chave qualquer"));

        configurarPix("feira@associacao.org", "Associacao", "Brasilia");
        assertThat(lancamento(token, id)).containsKey("pixCopiaECola");
    }

    /** Pronto 3: ver o código não informa pagamento nem dá baixa. */
    @Test
    void lerOCodigoNaoMudaOLancamento() throws Exception {
        configurarPix("feira@associacao.org", "Associacao", "Brasilia");
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = avulsa(maria, "80", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");

        lancamento(token, id);
        lancamento(token, id);

        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("EM_ABERTO");
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NULL AND pago_em IS NULL"
                + " FROM lancamento WHERE id = ?", Boolean.class, id)).isTrue();
    }
}
