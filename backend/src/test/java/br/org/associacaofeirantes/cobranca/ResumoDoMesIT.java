package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * F2-S7, US-50 e US-51: resumo do mês e planilha com dados conhecidos. O mês é o de dois meses atrás: a mensalidade
 * dele venceu no mês passado (usa primeiro, paga depois), então toda cobrança em aberto dele já venceu.
 */
class ResumoDoMesIT extends CobrancaBase {

    private static final String RESUMO = ADMIN + "/resumo-do-mes";
    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private YearMonth mes;
    private long ana;
    private long bruno;
    private long celia;
    private long alvaro;
    private long mensalidadeDaAna;
    private long mensalidadeDoBruno;
    private long mensalidadeDaCelia;
    private long taxaDoAlvaro;

    @BeforeEach
    void dadosConhecidos() throws Exception {
        mes = YearMonth.now(FUSO).minusMonths(2);
        configurar("100.00", 10);
        ana = associadoComBoxes("Ana Lima", "11987650001", "A1");
        bruno = associadoComBoxes("Bruno Reis", "11987650002", "B1", "B2");
        celia = associadoComBoxes("Célia Prado", "11987650003", "C1");
        alvaro = cadastrar("Álvaro Souza", "11987650004", "483915");
        gerar(mes.toString()).andExpect(status().isOk());
        mensalidadeDaAna = lancamentoDe(ana);
        mensalidadeDoBruno = lancamentoDe(bruno);
        mensalidadeDaCelia = lancamentoDe(celia);
        taxaDoAlvaro = avulsa(alvaro, "30.00", mes.atDay(15));
        // Fora do mês: taxa que vence no mês que vem (ainda não vencida) e taxa paga que venceu no mês anterior.
        avulsa(ana, "25.50", mes.plusMonths(3).atDay(5));
        long taxaDeOutroMes = avulsa(celia, "12.00", mes.minusMonths(1).atDay(20));
        baixar(taxaDeOutroMes, hoje().toString(), "OUTRO").andExpect(status().isOk());

        baixar(mensalidadeDaAna, hoje().toString(), "PIX").andExpect(status().isOk());
        baixar(taxaDoAlvaro, hoje().toString(), "PIX").andExpect(status().isOk());
        baixar(mensalidadeDoBruno, hoje().toString(), "DINHEIRO").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + mensalidadeDoBruno + "/estorno", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + mensalidadeDaCelia + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        mudarStatus(alvaro, "suspenso").andExpect(status().isOk());
    }

    private ResultActions resumo() throws Exception {
        return buscar(RESUMO + "?competencia=" + mes, tokenDiretoria());
    }

    private String planilha() throws Exception {
        byte[] arquivo = buscar(RESUMO + "/planilha?competencia=" + mes, tokenDiretoria())
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        assertThat(Arrays.copyOf(arquivo, 3)).containsExactly(0xEF, 0xBB, 0xBF);
        return new String(arquivo, 3, arquivo.length - 3, StandardCharsets.UTF_8);
    }

    @Test
    void totaisComBaixasEstornoCancelamentoEForaDoMes() throws Exception {
        resumo().andExpect(status().isOk())
                .andExpect(jsonPath("$.competencia").value(mes.toString()))
                .andExpect(jsonPath("$.previsto.quantidade").value(3))
                .andExpect(jsonPath("$.previsto.total").value(330.00))
                .andExpect(jsonPath("$.recebido.quantidade").value(2))
                .andExpect(jsonPath("$.recebido.total").value(130.00))
                .andExpect(jsonPath("$.emAberto.quantidade").value(1))
                .andExpect(jsonPath("$.emAberto.total").value(200.00))
                .andExpect(jsonPath("$.vencido.quantidade").value(1))
                .andExpect(jsonPath("$.vencido.total").value(200.00))
                .andExpect(jsonPath("$.cancelado.quantidade").value(1))
                .andExpect(jsonPath("$.cancelado.total").value(100.00))
                .andExpect(jsonPath("$.recebidoPorForma.length()").value(4))
                .andExpect(jsonPath("$.recebidoPorForma[0].forma").value("PIX"))
                .andExpect(jsonPath("$.recebidoPorForma[0].quantidade").value(2))
                .andExpect(jsonPath("$.recebidoPorForma[0].total").value(130.00))
                .andExpect(jsonPath("$.recebidoPorForma[1].forma").value("DINHEIRO"))
                .andExpect(jsonPath("$.recebidoPorForma[1].quantidade").value(0))
                .andExpect(jsonPath("$.recebidoPorForma[1].total").value(0.0))
                .andExpect(jsonPath("$.recebidoPorForma[2].forma").value("BOLETO"))
                .andExpect(jsonPath("$.recebidoPorForma[3].forma").value("OUTRO"));
    }

    @Test
    void novaBaixaDepoisDoEstornoPassaDoEmAbertoParaORecebido() throws Exception {
        baixar(mensalidadeDoBruno, hoje().toString(), "BOLETO").andExpect(status().isOk());
        resumo().andExpect(jsonPath("$.previsto.total").value(330.00))
                .andExpect(jsonPath("$.recebido.quantidade").value(3))
                .andExpect(jsonPath("$.recebido.total").value(330.00))
                .andExpect(jsonPath("$.emAberto.quantidade").value(0))
                .andExpect(jsonPath("$.emAberto.total").value(0.0))
                .andExpect(jsonPath("$.vencido.total").value(0.0))
                .andExpect(jsonPath("$.recebidoPorForma[2].forma").value("BOLETO"))
                .andExpect(jsonPath("$.recebidoPorForma[2].total").value(200.00));
    }

    @Test
    void inadimplentesESuspensosDeHojePorNomeSemTelefone() throws Exception {
        String corpo = resumo().andExpect(status().isOk())
                .andExpect(jsonPath("$.inadimplentesESuspensos.length()").value(2))
                .andExpect(jsonPath("$.inadimplentesESuspensos[0].id").value(alvaro))
                .andExpect(jsonPath("$.inadimplentesESuspensos[0].nome").value("Álvaro Souza"))
                .andExpect(jsonPath("$.inadimplentesESuspensos[0].status").value("suspenso"))
                .andExpect(jsonPath("$.inadimplentesESuspensos[0].emAberto").value(0.0))
                .andExpect(jsonPath("$.inadimplentesESuspensos[1].id").value(bruno))
                .andExpect(jsonPath("$.inadimplentesESuspensos[1].status").value("inadimplente"))
                .andExpect(jsonPath("$.inadimplentesESuspensos[1].inadimplenteDesde").exists())
                .andExpect(jsonPath("$.inadimplentesESuspensos[1].emAberto").value(200.00))
                .andReturn().getResponse().getContentAsString();
        assertThat(corpo).doesNotContain("98765000", "telefone");
    }

    @Test
    void planilhaTemUmaLinhaPorLancamentoDoMesSemTelefoneNemObservacao() throws Exception {
        String csv = planilha();
        String[] linhas = csv.split("\r\n");
        assertThat(linhas).hasSize(5);
        assertThat(linhas[0]).isEqualTo("\"Nome\";\"Box\";\"Tipo\";\"Descrição\";\"Competência\";\"Vencimento\";"
                + "\"Valor\";\"Situação\";\"Data da baixa\";\"Forma da baixa\"");
        String competencia = String.format("%02d/%d", mes.getMonthValue(), mes.getYear());
        String hojeBr = hoje().format(BR);
        assertThat(linhas[1]).isEqualTo("\"Álvaro Souza\";\"\";\"Taxa\";\"Taxa de limpeza\";\"\";\""
                + mes.atDay(15).format(BR) + "\";\"30,00\";\"Pago\";\"" + hojeBr + "\";\"Pix\"");
        assertThat(linhas[2]).isEqualTo("\"Ana Lima\";\"A1\";\"Mensalidade\";\"Mensalidade " + competencia + "\";\""
                + competencia + "\";\"" + mes.plusMonths(1).atDay(10).format(BR) + "\";\"100,00\";\"Pago\";\"" + hojeBr
                + "\";\"Pix\"");
        assertThat(linhas[3]).startsWith("\"Bruno Reis\";\"B1, B2\";\"Mensalidade\";")
                .endsWith("\"200,00\";\"Vencido\";\"\";\"\"");
        assertThat(linhas[4]).startsWith("\"Célia Prado\";\"C1\";").endsWith("\"100,00\";\"Cancelado\";\"\";\"\"");
        assertThat(csv).doesNotContain("98765000", "Recibo 12", "25,50", "12,00");
    }

    @Test
    void totaisDoResumoBatemComASomaDasLinhasDaPlanilha() throws Exception {
        String corpo = resumo().andReturn().getResponse().getContentAsString();
        Map<String, BigDecimal> porSituacao = new HashMap<>();
        List<String> linhas = Arrays.asList(planilha().split("\r\n")).subList(1, 5);
        for (String linha : linhas) {
            String[] campos = linha.substring(1, linha.length() - 1).split("\";\"", -1);
            porSituacao.merge(campos[7], new BigDecimal(campos[6].replace(',', '.')), BigDecimal::add);
        }
        BigDecimal pago = porSituacao.getOrDefault("Pago", BigDecimal.ZERO);
        BigDecimal aberto = porSituacao.getOrDefault("Em aberto", BigDecimal.ZERO)
                .add(porSituacao.getOrDefault("Vencido", BigDecimal.ZERO));
        assertThat(new BigDecimal(lerCampo(resumo(), "$.recebido.total"))).isEqualByComparingTo(pago);
        assertThat(new BigDecimal(lerCampo(resumo(), "$.emAberto.total"))).isEqualByComparingTo(aberto);
        assertThat(new BigDecimal(lerCampo(resumo(), "$.previsto.total"))).isEqualByComparingTo(pago.add(aberto));
        assertThat(new BigDecimal(lerCampo(resumo(), "$.cancelado.total")))
                .isEqualByComparingTo(porSituacao.get("Cancelado"));
        assertThat(corpo).contains("\"competencia\"");
    }

    @Test
    void planilhaChegaComoDownloadSemCacheERegistraNaAuditoria() throws Exception {
        buscar(RESUMO + "/planilha?competencia=" + mes, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(header().string("Content-Type",
                        allOf(containsString("text/csv"), containsString("UTF-8"))))
                .andExpect(header().string("Content-Disposition",
                        "attachment; filename=\"cobranca-" + mes + ".csv\""))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        var auditoria = jdbc.queryForMap("SELECT entidade, entidade_id, usuario_id, detalhe::text AS detalhe "
                + "FROM auditoria WHERE acao = 'PLANILHA_BAIXADA'");
        assertThat(auditoria.get("entidade")).isEqualTo("planilha_cobranca");
        assertThat(auditoria.get("entidade_id")).isEqualTo(mes.getYear() * 100L + mes.getMonthValue());
        assertThat(auditoria.get("usuario_id")).isNotNull();
        assertThat((String) auditoria.get("detalhe")).contains("\"linhas\": 4", mes.toString());
        // Ver o resumo não registra nada.
        resumo().andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'PLANILHA_BAIXADA'",
                Long.class)).isEqualTo(1);
    }

    @Test
    void mesSemLancamentoDaZeroEPlanilhaSoComCabecalho() throws Exception {
        String vazio = YearMonth.now(FUSO).minusMonths(6).toString();
        buscar(RESUMO + "?competencia=" + vazio, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.previsto.quantidade").value(0))
                .andExpect(jsonPath("$.previsto.total").value(0.0))
                .andExpect(jsonPath("$.recebidoPorForma.length()").value(4))
                .andExpect(jsonPath("$.inadimplentesESuspensos.length()").value(2));
        byte[] arquivo = buscar(RESUMO + "/planilha?competencia=" + vazio, tokenDiretoria())
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(arquivo, StandardCharsets.UTF_8).split("\r\n")).hasSize(1);
    }

    @Test
    void competenciaInvalidaOuForaDaFaixaDa400() throws Exception {
        String token = tokenDiretoria();
        for (String c : new String[] {"", "2026-13", "dezembro", YearMonth.now(FUSO).minusMonths(13).toString(),
                YearMonth.now(FUSO).plusMonths(2).toString()}) {
            buscar(RESUMO + "?competencia=" + c, token).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.campos.competencia").exists());
            buscar(RESUMO + "/planilha?competencia=" + c, token).andExpect(status().isBadRequest());
        }
        buscar(RESUMO, token).andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'PLANILHA_BAIXADA'",
                Long.class)).isZero();
    }

    @Test
    void soADiretoriaAlcanca() throws Exception {
        String feirante = tokenFeirante("11987650001", "483915");
        buscar(RESUMO + "?competencia=" + mes, feirante).andExpect(status().isForbidden());
        buscar(RESUMO + "/planilha?competencia=" + mes, feirante).andExpect(status().isForbidden());
        buscar(RESUMO + "?competencia=" + mes, null).andExpect(status().isUnauthorized());
        buscar(RESUMO + "/planilha?competencia=" + mes, null).andExpect(status().isUnauthorized());
    }
}
