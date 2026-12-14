package br.org.associacaofeirantes.auth.service;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.auth.domain.Perfil;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class TentativasDeLoginTest {

    private final RelogioManual relogio = new RelogioManual();
    private final TentativasDeLogin tentativas = new TentativasDeLogin(relogio);

    private void errar(String login, String origem, int vezes) {
        for (int i = 0; i < vezes; i++) {
            tentativas.registrarFalha(Perfil.FEIRANTE, login, origem);
        }
    }

    @Test
    void cincoFalhasBloqueiamSoOPar() {
        errar("+5511987654321", "203.0.113.10", 4);
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "+5511987654321", "203.0.113.10")).isEmpty();
        errar("+5511987654321", "203.0.113.10", 1);
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "+5511987654321", "203.0.113.10"))
                .contains(relogio.instant().plus(TentativasDeLogin.BLOQUEIO));
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "+5511987654321", "198.51.100.7")).isEmpty();
        assertThat(tentativas.bloqueadoAte(Perfil.DIRETORIA, "+5511987654321", "203.0.113.10")).isEmpty();
    }

    @Test
    void bloqueioAcabaEmQuinzeMinutos() {
        errar("a@teste.local", "203.0.113.10", 5);
        relogio.avancar(Duration.ofMinutes(15).plusSeconds(1));
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "a@teste.local", "203.0.113.10")).isEmpty();
        errar("a@teste.local", "203.0.113.10", 4);
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "a@teste.local", "203.0.113.10")).isEmpty();
    }

    @Test
    void falhasForaDaJanelaNaoSeSomam() {
        errar("x", "203.0.113.10", 4);
        relogio.avancar(Duration.ofMinutes(16));
        errar("x", "203.0.113.10", 4);
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "x", "203.0.113.10")).isEmpty();
    }

    @Test
    void sucessoEEsquecerZeram() {
        errar("x", "203.0.113.10", 4);
        tentativas.registrarSucesso(Perfil.FEIRANTE, "x", "203.0.113.10");
        errar("x", "203.0.113.10", 4);
        assertThat(tentativas.bloqueadoAte(Perfil.FEIRANTE, "x", "203.0.113.10")).isEmpty();

        errar("x", "203.0.113.10", 1);
        errar("x", "198.51.100.7", 5);
        tentativas.esquecer(Perfil.FEIRANTE, "x");
        assertThat(tentativas.paresContados()).isZero();
    }

    @Test
    void limpezaTiraOsParesVencidos() {
        errar("x", "203.0.113.10", 1);
        errar("y", "203.0.113.11", 1);
        relogio.avancar(Duration.ofMinutes(16));
        errar("z", "203.0.113.12", 1);
        assertThat(tentativas.paresContados()).isEqualTo(1);
    }

    private static final class RelogioManual extends Clock {
        private Instant agora = Instant.parse("2027-04-01T12:00:00Z");

        void avancar(Duration d) {
            agora = agora.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return agora;
        }
    }
}
