package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.cobranca.service.RotinaDeInadimplencia;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Cobrança "usa primeiro, paga depois" (docs/plano-cobranca-pos-paga.md): a mensalidade de dezembro vence no dia
 * configurado de janeiro, e a inadimplência e a banca oculta só contam a partir dali. As datas são fixas (dezembro de
 * 2031 a janeiro de 2032) para conferir a virada do ano sem depender do dia em que o teste roda.
 */
class CobrancaPosPagaIT extends InadimplenciaBase {

    private static final String PREVIA = ADMIN + "/mensalidades/previa?competencia=";

    @Autowired
    private RotinaDeInadimplencia rotina;

    @Test
    void dezembroVenceEmJaneiroEaInadimplenciaSoContaDepoisDoVencimento() throws Exception {
        irPara(LocalDate.of(2032, 1, 5), LocalTime.of(9, 0));
        configurar("162.50", 10);
        long maria = associadoComBoxes("Maria", TEL, "A1");

        buscar(PREVIA + "2031-12", tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.vencimento").value("2032-01-10"))
                .andExpect(jsonPath("$.vencimentoJaPassou").value(false))
                .andExpect(jsonPath("$.mesAindaNaoTerminou").value(false));
        gerar("2031-12").andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(jdbc.queryForObject("SELECT vencimento FROM lancamento WHERE associado_id = ?", LocalDate.class,
                maria)).isEqualTo(LocalDate.of(2032, 1, 10));
        assertThat(jdbc.queryForObject("SELECT descricao FROM lancamento WHERE associado_id = ?", String.class,
                maria)).isEqualTo("Mensalidade 12/2031");
        assertThat(statusDe(maria)).isEqualTo("ativo");

        // No dia do vencimento ainda não venceu.
        irPara(LocalDate.of(2032, 1, 10), LocalTime.of(23, 59));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("ativo");

        // No dia seguinte fica inadimplente, com a banca ainda visível.
        irPara(LocalDate.of(2032, 1, 11), LocalTime.of(0, 10));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(desdeDe(maria)).isEqualTo(LocalDate.of(2032, 1, 10));
        assertThat(visivelDe(maria)).isTrue();

        // Tolerância de 15 dias: o último dia visível é 25/01; em 26/01 a banca some.
        irPara(LocalDate.of(2032, 1, 25), LocalTime.of(0, 10));
        rotina.executar();
        assertThat(visivelDe(maria)).isTrue();
        irPara(LocalDate.of(2032, 1, 26), LocalTime.of(0, 10));
        rotina.executar();
        assertThat(visivelDe(maria)).isFalse();

        // A baixa traz a banca de volta na hora.
        baixar(lancamentoDe(maria), "2032-01-26", "PIX").andExpect(status().isOk());
        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(visivelDe(maria)).isTrue();
    }

    @Test
    void geradaNoProprioMesNinguemFicaInadimplenteAntesDoVencimentoNoMesSeguinte() throws Exception {
        irPara(LocalDate.of(2031, 12, 1), LocalTime.of(9, 0));
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", TEL, "A1");

        buscar(PREVIA + "2031-12", tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.vencimento").value("2032-01-10"))
                .andExpect(jsonPath("$.mesAindaNaoTerminou").value(true))
                .andExpect(jsonPath("$.vencimentoJaPassou").value(false));
        gerar("2031-12").andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));

        // Hoje, com o vencimento no mesmo mês, todos ficariam inadimplentes em 11/12.
        irPara(LocalDate.of(2031, 12, 11), LocalTime.of(0, 10));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("ativo");
        irPara(LocalDate.of(2031, 12, 26), LocalTime.of(0, 10));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(visivelDe(maria)).isTrue();
    }

    @Test
    void novembroVenceEmDezembroDoMesmoAno() throws Exception {
        irPara(LocalDate.of(2031, 12, 3), LocalTime.of(9, 0));
        configurar("100.00", 28);
        long maria = associadoComBoxes("Maria", TEL, "A1");
        gerar("2031-11").andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(jdbc.queryForObject("SELECT vencimento FROM lancamento WHERE associado_id = ?", LocalDate.class,
                maria)).isEqualTo(LocalDate.of(2031, 12, 28));
        assertThat(jdbc.queryForObject("SELECT competencia FROM lancamento WHERE associado_id = ?", LocalDate.class,
                maria)).isEqualTo(LocalDate.of(2031, 11, 1));
    }

    /** PP-2: o mês que vem ainda não foi usado; o mês atual continua aceito. */
    @Test
    void geracaoRecusaOMesQueVemEAceitaOMesAtual() throws Exception {
        irPara(LocalDate.of(2031, 12, 15), LocalTime.of(9, 0));
        configurar("100.00", 10);
        associadoComBoxes("Maria", TEL, "A1");
        gerar("2032-01").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.competencia").value("Escolha um mês entre 12/2030 e 12/2031."));
        buscar(PREVIA + "2032-01", tokenDiretoria()).andExpect(status().isBadRequest());
        gerar("2031-12").andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));
    }

    /** Gerar dezembro depois do vencimento em janeiro: nasce vencido e a reavaliação acontece na hora. */
    @Test
    void geradaDepoisDoVencimentoNasceVencidaEMarcaNaHora() throws Exception {
        irPara(LocalDate.of(2032, 1, 15), LocalTime.of(9, 0));
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", TEL, "A1");
        buscar(PREVIA + "2031-12", tokenDiretoria())
                .andExpect(jsonPath("$.vencimentoJaPassou").value(true))
                .andExpect(jsonPath("$.mesAindaNaoTerminou").value(false));
        gerar("2031-12").andExpect(status().isOk());
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(desdeDe(maria)).isEqualTo(LocalDate.of(2032, 1, 10));
    }

    /**
     * Seção 11 do plano (decisão do dono em 19/12/2026): o que entra em janeiro pela mensalidade de dezembro conta no
     * relatório de janeiro, com referência a dezembro. Dezembro fica sem essas mensalidades.
     */
    @Test
    void relatorioDeJaneiroContaOQueEntrouEmJaneiroComReferenciaADezembro() throws Exception {
        irPara(LocalDate.of(2032, 1, 4), LocalTime.of(9, 0));
        configurar("162.50", 10);
        long ana = associadoComBoxes("Ana", "11987650001", "A1");
        long bruno = associadoComBoxes("Bruno", "11987650002", "B1");
        associadoComBoxes("Célia", "11987650003", "C1");
        gerar("2031-12").andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(3));
        String resumoDeDezembro = ADMIN + "/resumo-do-mes?competencia=2031-12";
        String resumoDeJaneiro = ADMIN + "/resumo-do-mes?competencia=2032-01";
        buscar(resumoDeJaneiro, tokenDiretoria())
                .andExpect(jsonPath("$.previsto.total").value(487.50))
                .andExpect(jsonPath("$.recebido.total").value(0.0))
                .andExpect(jsonPath("$.emAberto.total").value(487.50))
                .andExpect(jsonPath("$.vencido.total").value(0.0));

        irPara(LocalDate.of(2032, 1, 8), LocalTime.of(9, 0));
        baixar(lancamentoDe(ana), "2032-01-08", "PIX").andExpect(status().isOk());
        baixar(lancamentoDe(bruno), "2032-01-08", "PIX").andExpect(status().isOk());

        irPara(LocalDate.of(2032, 1, 15), LocalTime.of(9, 0));
        buscar(resumoDeJaneiro, tokenDiretoria())
                .andExpect(jsonPath("$.previsto.total").value(487.50))
                .andExpect(jsonPath("$.recebido.total").value(325.00))
                .andExpect(jsonPath("$.recebidoPorReferencia.length()").value(1))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].referencia").value("2031-12"))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].total").value(325.00))
                .andExpect(jsonPath("$.emAberto.total").value(162.50))
                .andExpect(jsonPath("$.vencido.total").value(162.50));
        buscar(resumoDeDezembro, tokenDiretoria())
                .andExpect(jsonPath("$.previsto.quantidade").value(0))
                .andExpect(jsonPath("$.cancelado.quantidade").value(0));

        // A Célia paga em fevereiro: o dinheiro conta em fevereiro, ainda com referência a dezembro.
        irPara(LocalDate.of(2032, 2, 3), LocalTime.of(9, 0));
        baixar(jdbc.queryForObject("SELECT id FROM lancamento WHERE estado = 'EM_ABERTO'", Long.class),
                "2032-02-03", "DINHEIRO").andExpect(status().isOk());
        buscar(resumoDeJaneiro, tokenDiretoria())
                .andExpect(jsonPath("$.previsto.total").value(325.00))
                .andExpect(jsonPath("$.emAberto.total").value(0.0));
        buscar(ADMIN + "/resumo-do-mes?competencia=2032-02", tokenDiretoria())
                .andExpect(jsonPath("$.recebido.total").value(162.50))
                .andExpect(jsonPath("$.recebidoPorReferencia[0].referencia").value("2031-12"));
    }

    private void irPara(LocalDate dia, LocalTime hora) {
        Instant alvo = dia.atTime(hora).atZone(FUSO).toInstant();
        relogio.zerar();
        relogio.avancar(Duration.between(Instant.now(), alvo));
    }
}
