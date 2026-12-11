package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.reserva.service.RotinasDeReserva;
import java.time.Duration;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;

/** O agendamento da S5 está como a Arquitetura 3.3 pede: 5 minutos, e 03:30 no fuso da feira. */
class AgendamentoReservaTest {

    @Test
    void expiracaoRodaACada5MinutosEComecaDepoisDeCincoMinutos() throws Exception {
        Scheduled s = RotinasDeReserva.class.getMethod("expirar").getAnnotation(Scheduled.class);
        assertThat(Duration.parse(s.fixedDelayString())).isEqualTo(Duration.ofMinutes(5));
        assertThat(Duration.parse(s.initialDelayString())).isEqualTo(Duration.ofMinutes(5));
    }

    @Test
    void anonimizacaoRodaTodoDiaAs0330NoFusoConfigurado() throws Exception {
        Scheduled s = RotinasDeReserva.class.getMethod("anonimizar").getAnnotation(Scheduled.class);
        assertThat(s.zone()).isEqualTo("${feira.fuso}");
        ZonedDateTime depoisDas4 = ZonedDateTime.of(2026, 12, 11, 4, 0, 0, 0, ZoneId.of("America/Sao_Paulo"));
        assertThat(CronExpression.parse(s.cron()).next(depoisDas4))
                .isEqualTo(ZonedDateTime.of(2026, 12, 12, 3, 30, 0, 0, ZoneId.of("America/Sao_Paulo")));
        ZonedDateTime antesDas330 = depoisDas4.withHour(2);
        assertThat(CronExpression.parse(s.cron()).next(antesDas330).toLocalTime().toString()).isEqualTo("03:30");
    }
}
