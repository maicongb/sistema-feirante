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
 * F2-S7, US-50 e US-51: resumo do mês e planilha com dados conhecidos. Regra do dono (19/12/2026, plano da cobrança
 * pós-paga, seção 11): o pago conta no mês em que o dinheiro entrou, com referência ao mês do serviço; o em aberto e o
 * cancelado contam no mês do vencimento. O mês do relatório é o mês passado: nele vence a mensalidade de dois meses
 * atrás (usa primeiro, paga depois), então toda cobrança em aberto dele já venceu.
 */
class ResumoDoMesIT extends CobrancaBase {

    private static final String RESUMO = ADMIN + "/resumo-do-mes";
    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /** O mês do relatório (o dinheiro entra nele). */
    private YearMonth mes;
    /** O mês do serviço cuja mensalidade vence no mês do relatório. */
    private YearMonth servico;
    private long ana;
    private long bruno;
    private long celia;
    private long alvaro;
    private long mensalidadeDaAna;
    private long mensalidadeDoBruno;
    private long mensalidadeDaCelia;
    private long atrasadaDaCelia;
    private long taxaDoAlvaro;

    @BeforeEach
    void dadosConhecidos() throws Exception {
        mes = YearMonth.now(FUSO).minusMonths(1);
        servico = mes.minusMonths(1);
        YearMonth anterior = servico.minusMonths(1);
        configurar("100.00", 10);
        ana = associadoComBoxes("Ana Lima", "11987650001", "A1");
        bruno = associadoComBoxes("Bruno Reis", "11987650002", "B1", "B2");
        celia = associadoComBoxes("Célia Prado", "11987650003", "C1");
        alvaro = cadastrar("Álvaro Souza", "11987650004", "483915");

        // O mês anterior ao serviço: Ana e Bruno pagam dentro do mês dele; a Célia paga atrasado, no mês do relatório.
        gerar(anterior.toString()).andExpect(status().isOk());
        baixar(mensalidadeDe(ana, anterior), servico.atDay(8).toString(), "PIX").andExpect(status().isOk());
        baixar(mensalidadeDe(bruno, anterior), servico.atDay(8).toString(), "PIX").andExpect(status().isOk());
        atrasadaDaCelia = mensalidadeDe(celia, anterior);
        baixar(atrasadaDaCelia, mes.atDay(3).toString(), "BOLETO").andExpect(status().isOk());

        gerar(servico.toString()).andExpect(status().isOk());
        mensalidadeDaAna = mensalidadeDe(ana, servico);
        mensalidadeDoBruno = mensalidadeDe(bruno, servico);
        mensalidadeDaCelia = mensalidadeDe(celia, servico);
        taxaDoAlvaro = avulsa(alvaro, "30.00", mes.atDay(15));
        // Fora do mês: taxa que vence daqui a dois meses (em aberto) e taxa do mês do serviço paga hoje.
        avulsa(ana, "25.50", mes.plusMonths(2).atDay(5));
        long taxaPagaHoje = avulsa(celia, "12.00", servico.atDay(20));
        baixar(taxaPagaHoje, hoje().toString(), "OUTRO").andExpect(status().isOk());

        baixar(mensalidadeDaAna, mes.atDay(5).toString(), "PIX").andExpect(status().isOk());
        baixar(taxaDoAlvaro, mes.atDay(15).toString(), "PIX").andExpect(status().isOk());
        baixar(mensalidadeDoBruno, mes.atDay(5).toString(), "DINHEIRO").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + mensalidadeDoBruno + "/estorno", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + mensalidadeDaCelia + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        mudarStatus(alvaro, "suspenso").andExpect(status().isOk());
    }

    private long mensalidadeDe(long associadoId, YearMonth competencia) {
        return jdbc.queryForObject("SELECT id FROM lancamento WHERE associado_id = ? AND competencia = ?",
                Long.class, associadoId, competencia.atDay(1));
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
                .andExpect(jsonPath("$.previsto.quantidade").value(4))
                .andExpect(jsonPath("$.previsto.total").value(430.00))
                .andExpect(jsonPath("$.recebido.quantidade").value(3))
                .andExpect(jsonPath("$.recebido.total").value(230.00))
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
                .andExpect(jsonPath("$.recebidoPorForma[2].quantidade").value(1))
                .andExpect(jsonPath("$.recebidoPorForma[2].total").value(100.00))
                .andExpect(jsonPath("$.recebidoPorForma[3].forma").value("OUTRO"))
                .andExpect(jsonPath("$.recebidoPorForma[3].quantidade").value(0));
    }

    /** O recebido no mês com o mês do serviço de cada um: o mais novo primeiro, a atrasada depois, as taxas no fim. */
    @Test
    void recebidoPorMesDeReferencia() throws Exception {
        resumo().andExpect(status().isOk())
                .andExpect(jsonPath("$.recebidoPorReferencia.length()").value(3))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].referencia").value(servico.toString()))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].quantidade").value(1))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].total").value(100.00))
                .andExpect(jsonPath("$.recebidoPorReferencia[1].referencia").value(servico.minusMonths(1).toString()))
                .andExpect(jsonPath("$.recebidoPorReferencia[1].quantidade").value(1))
                .andExpect(jsonPath("$.recebidoPorReferencia[1].total").value(100.00))
                .andExpect(jsonPath("$.recebidoPorReferencia[2].referencia").doesNotExist())
                .andExpect(jsonPath("$.recebidoPorReferencia[2].quantidade").value(1))
                .andExpect(jsonPath("$.recebidoPorReferencia[2].total").value(30.00));
    }

    /** O mês do serviço não mostra o que entrou depois; o pago dentro dele, sim. O mês de hoje tem a taxa paga hoje. */
    @Test
    void cadaPagamentoContaSoNoMesEmQueEntrou() throws Exception {
        buscar(RESUMO + "?competencia=" + servico, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.recebido.quantidade").value(2))
                .andExpect(jsonPath("$.recebido.total").value(300.00))
                .andExpect(jsonPath("$.recebidoPorReferencia.length()").value(1))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].referencia")
                        .value(servico.minusMonths(1).toString()))
                .andExpect(jsonPath("$.emAberto.quantidade").value(0))
                .andExpect(jsonPath("$.cancelado.quantidade").value(0));
        buscar(RESUMO + "?competencia=" + YearMonth.now(FUSO), tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.recebido.total").value(12.00))
                .andExpect(jsonPath("$.recebidoPorForma[3].total").value(12.00))
                .andExpect(jsonPath("$.emAberto.quantidade").value(0));
    }

    /** O estorno devolve o lançamento ao mês do vencimento; a baixa nova o leva ao mês da data do pagamento. */
    @Test
    void estornoVoltaParaOMesDoVencimentoEBaixaNovaVaiParaOMesDoPagamento() throws Exception {
        postar(ADMIN + "/lancamentos/" + atrasadaDaCelia + "/estorno", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        resumo().andExpect(jsonPath("$.recebido.total").value(130.00))
                .andExpect(jsonPath("$.previsto.total").value(330.00));
        buscar(RESUMO + "?competencia=" + servico, tokenDiretoria())
                .andExpect(jsonPath("$.emAberto.total").value(100.00))
                .andExpect(jsonPath("$.vencido.total").value(100.00));
        baixar(atrasadaDaCelia, hoje().toString(), "PIX").andExpect(status().isOk());
        buscar(RESUMO + "?competencia=" + servico, tokenDiretoria())
                .andExpect(jsonPath("$.emAberto.total").value(0.0));
        buscar(RESUMO + "?competencia=" + YearMonth.now(FUSO), tokenDiretoria())
                .andExpect(jsonPath("$.recebido.total").value(112.00));
    }

    @Test
    void novaBaixaDepoisDoEstornoPassaDoEmAbertoParaORecebido() throws Exception {
        baixar(mensalidadeDoBruno, mes.atDay(20).toString(), "BOLETO").andExpect(status().isOk());
        resumo().andExpect(jsonPath("$.previsto.total").value(430.00))
                .andExpect(jsonPath("$.recebido.quantidade").value(4))
                .andExpect(jsonPath("$.recebido.total").value(430.00))
                .andExpect(jsonPath("$.emAberto.quantidade").value(0))
                .andExpect(jsonPath("$.emAberto.total").value(0.0))
                .andExpect(jsonPath("$.vencido.total").value(0.0))
                .andExpect(jsonPath("$.recebidoPorForma[2].forma").value("BOLETO"))
                .andExpect(jsonPath("$.recebidoPorForma[2].total").value(300.00));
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
    void planilhaTemUmaLinhaPorLancamentoDoMesComOMesDeReferenciaSemTelefoneNemObservacao() throws Exception {
        String csv = planilha();
        String[] linhas = csv.split("\r\n");
        assertThat(linhas).hasSize(6);
        assertThat(linhas[0]).isEqualTo("\"Nome\";\"Box\";\"Tipo\";\"Descrição\";\"Referente a\";\"Vencimento\";"
                + "\"Valor\";\"Situação\";\"Data da baixa\";\"Forma da baixa\"");
        String referencia = String.format("%02d/%d", servico.getMonthValue(), servico.getYear());
        YearMonth anterior = servico.minusMonths(1);
        String referenciaAtrasada = String.format("%02d/%d", anterior.getMonthValue(), anterior.getYear());
        assertThat(linhas[1]).isEqualTo("\"Álvaro Souza\";\"\";\"Taxa\";\"Taxa de limpeza\";\"\";\""
                + mes.atDay(15).format(BR) + "\";\"30,00\";\"Pago\";\"" + mes.atDay(15).format(BR) + "\";\"Pix\"");
        assertThat(linhas[2]).isEqualTo("\"Ana Lima\";\"A1\";\"Mensalidade\";\"Mensalidade " + referencia + "\";\""
                + referencia + "\";\"" + mes.atDay(10).format(BR) + "\";\"100,00\";\"Pago\";\""
                + mes.atDay(5).format(BR) + "\";\"Pix\"");
        assertThat(linhas[3]).startsWith("\"Bruno Reis\";\"B1, B2\";\"Mensalidade\";")
                .endsWith("\"200,00\";\"Vencido\";\"\";\"\"");
        assertThat(linhas[4]).isEqualTo("\"Célia Prado\";\"C1\";\"Mensalidade\";\"Mensalidade "
                + referenciaAtrasada + "\";\"" + referenciaAtrasada + "\";\"" + servico.atDay(10).format(BR)
                + "\";\"100,00\";\"Pago\";\"" + mes.atDay(3).format(BR) + "\";\"Boleto\"");
        assertThat(linhas[5]).startsWith("\"Célia Prado\";\"C1\";").endsWith("\"100,00\";\"Cancelado\";\"\";\"\"");
        assertThat(csv).doesNotContain("98765000", "Recibo 12", "25,50", "12,00");
    }

    @Test
    void totaisDoResumoBatemComASomaDasLinhasDaPlanilha() throws Exception {
        String corpo = resumo().andReturn().getResponse().getContentAsString();
        Map<String, BigDecimal> porSituacao = new HashMap<>();
        List<String> linhas = Arrays.asList(planilha().split("\r\n")).subList(1, 6);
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
        assertThat((String) auditoria.get("detalhe")).contains("\"linhas\": 5", mes.toString());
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
                .andExpect(jsonPath("$.recebidoPorReferencia.length()").value(0))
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
