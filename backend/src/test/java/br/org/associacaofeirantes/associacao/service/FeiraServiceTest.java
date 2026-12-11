package br.org.associacaofeirantes.associacao.service;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Próxima feira (contrato GET /public/feira). 2026-12-12 é um sábado. */
class FeiraServiceTest {

    private static final FeiraDia QUARTA = FeiraDia.novo(3, LocalTime.of(16, 0), LocalTime.of(21, 0), true);
    private static final FeiraDia SABADO = FeiraDia.novo(6, LocalTime.of(7, 0), LocalTime.of(13, 0), true);

    @Test
    void hojeContaEnquantoAFeiraNaoFechou() {
        var proxima = FeiraService.proxima(List.of(QUARTA, SABADO), LocalDateTime.of(2026, 12, 12, 12, 59));
        assertThat(proxima).get().extracting(FeiraService.ProximaFeira::data).isEqualTo(LocalDate.of(2026, 12, 12));
    }

    @Test
    void depoisDoFechamentoPassaParaOProximoDiaAtivo() {
        var proxima = FeiraService.proxima(List.of(QUARTA, SABADO), LocalDateTime.of(2026, 12, 12, 13, 0));
        assertThat(proxima).get().satisfies(p -> {
            assertThat(p.data()).isEqualTo(LocalDate.of(2026, 12, 16));
            assertThat(p.dia().diaSemana()).isEqualTo(3);
        });
    }

    @Test
    void umSoDiaNaSemanaJaFechadoVoltaEmSeteDias() {
        var proxima = FeiraService.proxima(List.of(SABADO), LocalDateTime.of(2026, 12, 12, 18, 0));
        assertThat(proxima).get().extracting(FeiraService.ProximaFeira::data).isEqualTo(LocalDate.of(2026, 12, 19));
    }

    @Test
    void semDiaAtivoNaoHaProximaFeira() {
        assertThat(FeiraService.proxima(List.of(), LocalDateTime.of(2026, 12, 12, 8, 0))).isEmpty();
    }
}
