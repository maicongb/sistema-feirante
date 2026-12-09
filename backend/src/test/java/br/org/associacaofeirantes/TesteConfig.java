package br.org.associacaofeirantes;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

@TestConfiguration(proxyBeanMethods = false)
public class TesteConfig {

    /** Relógio que anda com o tempo real e pode ser adiantado pelo teste. */
    public static class RelogioDeTeste extends Clock {

        private volatile Duration deslocamento = Duration.ZERO;

        public void avancar(Duration duracao) {
            deslocamento = deslocamento.plus(duracao);
        }

        public void zerar() {
            deslocamento = Duration.ZERO;
        }

        @Override
        public ZoneId getZone() {
            return ZoneId.of("America/Sao_Paulo");
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return Instant.now().plus(deslocamento);
        }
    }

    @Bean
    @Primary
    RelogioDeTeste relogioDeTeste() {
        return new RelogioDeTeste();
    }
}
