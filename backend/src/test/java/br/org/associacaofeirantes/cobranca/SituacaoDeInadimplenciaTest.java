package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.cobranca.domain.MensagemDePagamento;
import br.org.associacaofeirantes.cobranca.domain.SituacaoDeInadimplencia;
import br.org.associacaofeirantes.cobranca.service.RotinasDeCobranca;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;

/** Critérios 2 a 5 e 24 da S7: regra pura, sem Spring e sem banco. */
class SituacaoDeInadimplenciaTest {

    private static final LocalDate VENCIMENTO = LocalDate.of(2026, 12, 10);
    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    @Test
    void semVencidoMantemAtivoEVisivel() {
        var s = SituacaoDeInadimplencia.calcular(null, 15, VENCIMENTO);
        assertThat(s.inadimplente()).isFalse();
        assertThat(s.inadimplenteDesde()).isNull();
        assertThat(s.visivelNaVitrine()).isTrue();
        assertThat(s.diasToleranciaRestantes()).isNull();
    }

    @Test
    void comVencidoFicaInadimplenteDesdeOMaisAntigo() {
        var s = SituacaoDeInadimplencia.calcular(VENCIMENTO, 15, VENCIMENTO.plusDays(1));
        assertThat(s.inadimplente()).isTrue();
        assertThat(s.inadimplenteDesde()).isEqualTo(VENCIMENTO);
    }

    @Test
    void aToleranciaEInclusivaEOUltimoDiaVisivelEVencimentoMaisTolerancia() {
        assertThat(visivel(VENCIMENTO.plusDays(1), 15)).isTrue();
        assertThat(restantes(VENCIMENTO.plusDays(1), 15)).isEqualTo(14);
        assertThat(visivel(LocalDate.of(2026, 12, 25), 15)).isTrue();
        assertThat(restantes(LocalDate.of(2026, 12, 25), 15)).isZero();
        assertThat(visivel(LocalDate.of(2026, 12, 26), 15)).isFalse();
        assertThat(restantes(LocalDate.of(2026, 12, 26), 15)).isZero();
    }

    @Test
    void toleranciaZeroOcultaNoPrimeiroDiaVencido() {
        assertThat(visivel(VENCIMENTO.plusDays(1), 0)).isFalse();
    }

    @Test
    void diasRestantesDeQuemJaEstaGravadoComoInadimplente() {
        assertThat(SituacaoDeInadimplencia.diasRestantes(VENCIMENTO, 15, VENCIMENTO.plusDays(3))).isEqualTo(12);
        assertThat(SituacaoDeInadimplencia.diasRestantes(null, 15, VENCIMENTO)).isNull();
    }

    /** Critério 5: a data da feira é a de Brasília; 02:59 UTC ainda é o dia anterior e 03:00 UTC é o seguinte. */
    @Test
    void viradaDoDiaEmBrasilia() {
        Instant antes = Instant.parse("2026-12-11T02:59:00Z");
        Instant depois = Instant.parse("2026-12-11T03:00:00Z");
        LocalDate hojeAntes = LocalDate.ofInstant(antes, BRASILIA);
        LocalDate hojeDepois = LocalDate.ofInstant(depois, BRASILIA);
        assertThat(hojeAntes).isEqualTo(VENCIMENTO);
        assertThat(hojeDepois).isEqualTo(VENCIMENTO.plusDays(1));
        // Vencido é "antes de hoje": no dia do vencimento ainda não é; no dia seguinte é.
        assertThat(VENCIMENTO.isBefore(hojeAntes)).isFalse();
        assertThat(VENCIMENTO.isBefore(hojeDepois)).isTrue();
    }

    /** Critério 10: 00:10 todo dia, no fuso da feira. */
    @Test
    void rotinaRodaTodoDiaAs0010NoFusoConfigurado() throws Exception {
        Scheduled s = RotinasDeCobranca.class.getMethod("verificarInadimplencia").getAnnotation(Scheduled.class);
        assertThat(s.cron()).isEqualTo("0 10 0 * * *");
        assertThat(s.zone()).isEqualTo("${feira.fuso}");
        ZonedDateTime depois = ZonedDateTime.of(2026, 12, 11, 1, 0, 0, 0, BRASILIA);
        assertThat(CronExpression.parse(s.cron()).next(depois))
                .isEqualTo(ZonedDateTime.of(2026, 12, 12, 0, 10, 0, 0, BRASILIA));
    }

    /** Critério 24: a mensagem é determinística e traz o que a associação precisa para conferir. */
    @Test
    void mensagemTrazNomeBoxDescricaoVencimentoEValor() {
        String m = MensagemDePagamento.para("Maria Silva", List.of("12"), "Mensalidade 12/2026", VENCIMENTO,
                new BigDecimal("120.00"));
        assertThat(m).isEqualTo("Olá! Sou Maria Silva (box 12). Estou informando o pagamento de "
                + "\"Mensalidade 12/2026\", vencimento 10/12/2026, no valor de R$ 120,00. Aguardo a conferência.");
        assertThat(MensagemDePagamento.para("Maria Silva", List.of("12", "14"), "Taxa", VENCIMENTO,
                new BigDecimal("1200.5"))).contains("(boxes 12, 14)").contains("R$ 1.200,50");
        assertThat(MensagemDePagamento.para("Maria", List.of(), "Taxa", VENCIMENTO, BigDecimal.ONE))
                .doesNotContain("box");
    }

    private static boolean visivel(LocalDate hoje, int tolerancia) {
        return SituacaoDeInadimplencia.calcular(VENCIMENTO, tolerancia, hoje).visivelNaVitrine();
    }

    private static int restantes(LocalDate hoje, int tolerancia) {
        return SituacaoDeInadimplencia.calcular(VENCIMENTO, tolerancia, hoje).diasToleranciaRestantes();
    }
}
