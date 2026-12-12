package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.cobranca.domain.FormaPagamento;
import br.org.associacaofeirantes.cobranca.domain.PlanilhaCsv;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** F2-S7, US-51: formato da planilha do contador (critério 8). */
class PlanilhaCsvTest {

    private static final LocalDate COMPETENCIA = LocalDate.of(2026, 11, 1);

    private static PlanilhaCsv.Linha mensalidade(long id, String nome, String valor, EstadoLancamento estado,
            boolean vencido, LocalDate pagoEm, FormaPagamento forma, String... boxes) {
        return new PlanilhaCsv.Linha(id, nome, List.of(boxes), "MENSALIDADE", "Mensalidade 11/2026", COMPETENCIA,
                LocalDate.of(2026, 11, 10), new BigDecimal(valor), estado, vencido, pagoEm, forma);
    }

    private static String texto(byte[] arquivo) {
        return new String(arquivo, 3, arquivo.length - 3, StandardCharsets.UTF_8);
    }

    @Test
    void comecaComBomTemCabecalhoESeparadorPontoEVirgulaComCrlf() {
        byte[] arquivo = PlanilhaCsv.gerar(List.of());
        assertThat(Arrays.copyOf(arquivo, 3)).containsExactly(0xEF, 0xBB, 0xBF);
        assertThat(texto(arquivo)).isEqualTo("\"Nome\";\"Box\";\"Tipo\";\"Descrição\";\"Competência\";\"Vencimento\";"
                + "\"Valor\";\"Situação\";\"Data da baixa\";\"Forma da baixa\"\r\n");
    }

    @Test
    void linhaPagaComValorEmVirgulaDatasBrasileirasEFormaPorExtenso() {
        String csv = texto(PlanilhaCsv.gerar(List.of(mensalidade(1, "Maria da Conceição", "1234.5",
                EstadoLancamento.PAGO, false, LocalDate.of(2026, 11, 5), FormaPagamento.PIX, "A-12", "A-13"))));
        assertThat(csv.split("\r\n")[1]).isEqualTo("\"Maria da Conceição\";\"A-12, A-13\";\"Mensalidade\";"
                + "\"Mensalidade 11/2026\";\"11/2026\";\"10/11/2026\";\"1234,50\";\"Pago\";\"05/11/2026\";\"Pix\"");
    }

    @Test
    void situacoesETaxaSemCompetenciaNemBaixa() {
        PlanilhaCsv.Linha taxa = new PlanilhaCsv.Linha(4, "Dora", List.of(), "TAXA", "Taxa de limpeza", null,
                LocalDate.of(2026, 11, 20), new BigDecimal("12.00"), EstadoLancamento.EM_ABERTO, false, null, null);
        String[] linhas = texto(PlanilhaCsv.gerar(List.of(
                mensalidade(1, "Ana", "100.00", EstadoLancamento.EM_ABERTO, true, null, null),
                mensalidade(2, "Bia", "100.00", EstadoLancamento.CANCELADO, false, null, null),
                mensalidade(3, "Caio", "100.00", EstadoLancamento.PAGO, false, LocalDate.of(2026, 11, 1),
                        FormaPagamento.DINHEIRO),
                taxa))).split("\r\n");
        assertThat(linhas).hasSize(5);
        assertThat(linhas[1]).contains("\"Vencido\";\"\";\"\"");
        assertThat(linhas[2]).contains("\"Cancelado\";\"\";\"\"");
        assertThat(linhas[3]).endsWith("\"Pago\";\"01/11/2026\";\"Dinheiro\"");
        assertThat(linhas[4]).isEqualTo("\"Dora\";\"\";\"Taxa\";\"Taxa de limpeza\";\"\";\"20/11/2026\";\"12,00\";"
                + "\"Em aberto\";\"\";\"\"");
    }

    @Test
    void ordenaPorNomeComAcentoDepoisVencimentoEId() {
        PlanilhaCsv.Linha tardia = new PlanilhaCsv.Linha(9, "Bruno", List.of(), "TAXA", "Taxa", null,
                LocalDate.of(2026, 11, 25), BigDecimal.TEN, EstadoLancamento.EM_ABERTO, false, null, null);
        String[] linhas = texto(PlanilhaCsv.gerar(List.of(tardia,
                mensalidade(8, "Bruno", "1", EstadoLancamento.EM_ABERTO, false, null, null),
                mensalidade(7, "Álvaro", "1", EstadoLancamento.EM_ABERTO, false, null, null),
                mensalidade(6, "Ana", "1", EstadoLancamento.EM_ABERTO, false, null, null)))).split("\r\n");
        assertThat(linhas[1]).startsWith("\"Álvaro\"");
        assertThat(linhas[2]).startsWith("\"Ana\"");
        assertThat(linhas[3]).startsWith("\"Bruno\"").contains("10/11/2026");
        assertThat(linhas[4]).startsWith("\"Bruno\"").contains("25/11/2026");
    }

    @Test
    void aspasSaoDobradasEQuebraDeLinhaViraEspaco() {
        PlanilhaCsv.Linha l = new PlanilhaCsv.Linha(1, "Zé \"da Banca\"", List.of(), "TAXA", "Taxa\r\nextra", null,
                LocalDate.of(2026, 11, 2), BigDecimal.ONE, EstadoLancamento.EM_ABERTO, false, null, null);
        String linha = texto(PlanilhaCsv.gerar(List.of(l))).split("\r\n")[1];
        assertThat(linha).startsWith("\"Zé \"\"da Banca\"\"\";\"\";\"Taxa\";\"Taxa extra\";");
    }

    @Test
    void textoQueComecaComoFormulaGanhaApostrofo() {
        for (String perigoso : new String[] {"=SOMA(A1:A9)", "+5511", "-2", "@cmd", "\tx"}) {
            PlanilhaCsv.Linha l = new PlanilhaCsv.Linha(1, perigoso, List.of("=B1"), "TAXA", "=HYPERLINK(\"x\")",
                    null, LocalDate.of(2026, 11, 2), BigDecimal.ONE, EstadoLancamento.EM_ABERTO, false, null, null);
            String linha = texto(PlanilhaCsv.gerar(List.of(l))).split("\r\n")[1];
            assertThat(linha).startsWith("\"'").contains("\"'=B1\"").contains("\"'=HYPERLINK(\"\"x\"\")\"");
        }
        // Nome comum com hífen no meio não muda.
        PlanilhaCsv.Linha comum = new PlanilhaCsv.Linha(1, "Ana-Maria", List.of(), "TAXA", "Taxa", null,
                LocalDate.of(2026, 11, 2), BigDecimal.ONE, EstadoLancamento.EM_ABERTO, false, null, null);
        assertThat(texto(PlanilhaCsv.gerar(List.of(comum))).split("\r\n")[1]).startsWith("\"Ana-Maria\"");
    }

    @Test
    void nomeDoArquivoTemOMes() {
        assertThat(PlanilhaCsv.nomeDoArquivo(YearMonth.of(2026, 3))).isEqualTo("cobranca-2026-03.csv");
    }
}
