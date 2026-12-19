package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import br.org.associacaofeirantes.cobranca.domain.CalculoMensalidade;
import br.org.associacaofeirantes.cobranca.domain.Competencia;
import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.cobranca.domain.MotivoIgnorada;
import br.org.associacaofeirantes.cobranca.domain.Vencimento;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Critérios 8, 14 e 19: regras puras de cálculo, competência e "vencido". */
class CalculoMensalidadeTest {

    private static final BigDecimal PADRAO = new BigDecimal("100.00");

    @Test
    void somaPadraoEAjustadoComDuasCasas() {
        var c = CalculoMensalidade.calcular(Arrays.asList(null, new BigDecimal("50.25")), PADRAO);
        assertThat(c.gera()).isTrue();
        assertThat(c.valor()).isEqualByComparingTo("150.25");
        assertThat(c.valor().scale()).isEqualTo(2);
    }

    @Test
    void semBoxNaoGera() {
        var c = CalculoMensalidade.calcular(List.of(), PADRAO);
        assertThat(c.motivo()).contains(MotivoIgnorada.SEM_BOX);
    }

    @Test
    void somaZeroEhIsento() {
        var c = CalculoMensalidade.calcular(List.of(BigDecimal.ZERO, new BigDecimal("0.00")), PADRAO);
        assertThat(c.motivo()).contains(MotivoIgnorada.ISENTO);
    }

    @Test
    void umBoxIsentoNaoZeraOsOutros() {
        var c = CalculoMensalidade.calcular(Arrays.asList(BigDecimal.ZERO, null), PADRAO);
        assertThat(c.gera()).isTrue();
        assertThat(c.valor()).isEqualByComparingTo("100.00");
    }

    @Test
    void competenciaAceitaDe12MesesAtrasAteUmAFrente() {
        LocalDate hoje = LocalDate.of(2026, 12, 11);
        assertThat(Competencia.ler("2026-12", hoje)).isEqualTo(YearMonth.of(2026, 12));
        assertThat(Competencia.ler("2027-01", hoje)).isEqualTo(YearMonth.of(2027, 1));
        assertThat(Competencia.ler("2025-12", hoje)).isEqualTo(YearMonth.of(2025, 12));
        for (String fora : new String[] {"2027-02", "2025-11", "2026-13", "dezembro", "", "2026-1"}) {
            assertThatThrownBy(() -> Competencia.ler(fora, hoje)).isInstanceOf(NegocioException.class);
        }
        assertThatThrownBy(() -> Competencia.ler(null, hoje)).isInstanceOf(NegocioException.class);
    }

    /** PP-2: a geração vai de 12 meses atrás até o mês atual; o mês que vem ainda não foi usado. */
    @Test
    void geracaoAceitaDe12MesesAtrasAteOMesAtual() {
        LocalDate hoje = LocalDate.of(2026, 12, 19);
        assertThat(Competencia.lerParaGerar("2026-12", hoje)).isEqualTo(YearMonth.of(2026, 12));
        assertThat(Competencia.lerParaGerar("2025-12", hoje)).isEqualTo(YearMonth.of(2025, 12));
        assertThatThrownBy(() -> Competencia.lerParaGerar("2027-01", hoje)).isInstanceOf(NegocioException.class);
        assertThatThrownBy(() -> Competencia.lerParaGerar("2025-11", hoje)).isInstanceOf(NegocioException.class);
    }

    /** PP-1: a mensalidade do mês vence no dia configurado do mês seguinte, inclusive na virada do ano. */
    @Test
    void vencimentoEhNoMesSeguinte() {
        assertThat(Competencia.vencimento(YearMonth.of(2026, 12), 10)).isEqualTo(LocalDate.of(2027, 1, 10));
        assertThat(Competencia.vencimento(YearMonth.of(2026, 11), 10)).isEqualTo(LocalDate.of(2026, 12, 10));
        assertThat(Competencia.vencimento(YearMonth.of(2027, 1), 28)).isEqualTo(LocalDate.of(2027, 2, 28));
        assertThat(Competencia.vencimento(YearMonth.of(2027, 1), 1)).isEqualTo(LocalDate.of(2027, 2, 1));
    }

    @Test
    void vencidoSoNoDiaSeguinteEsoSeEmAberto() {
        LocalDate venc = LocalDate.of(2026, 12, 10);
        assertThat(Vencimento.vencido(EstadoLancamento.EM_ABERTO, venc, LocalDate.of(2026, 12, 10))).isFalse();
        assertThat(Vencimento.vencido(EstadoLancamento.EM_ABERTO, venc, LocalDate.of(2026, 12, 11))).isTrue();
        assertThat(Vencimento.vencido(EstadoLancamento.PAGO, venc, LocalDate.of(2026, 12, 20))).isFalse();
        assertThat(Vencimento.vencido(EstadoLancamento.CANCELADO, venc, LocalDate.of(2026, 12, 20))).isFalse();
    }

    /** Brasília é UTC-3: às 02:59 UTC de 11/12 ainda é 10/12 na feira, e às 03:00 UTC já é 11/12. */
    @Test
    void viradaDoDiaNaFeiraUsaOFusoDeBrasilia() {
        ZoneId sp = ZoneId.of("America/Sao_Paulo");
        LocalDate venc = LocalDate.of(2026, 12, 10);
        LocalDate antes = LocalDate.now(Clock.fixed(Instant.parse("2026-12-11T02:59:00Z"), sp));
        LocalDate depois = LocalDate.now(Clock.fixed(Instant.parse("2026-12-11T03:00:00Z"), sp));
        assertThat(Vencimento.vencido(EstadoLancamento.EM_ABERTO, venc, antes)).isFalse();
        assertThat(Vencimento.vencido(EstadoLancamento.EM_ABERTO, venc, depois)).isTrue();
    }
}
