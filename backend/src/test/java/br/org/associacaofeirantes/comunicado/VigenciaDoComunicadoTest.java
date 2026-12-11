package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.comunicado.domain.SituacaoDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.VigenciaDoComunicado;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** Critério 2 da S8: regra pura de vigência, sem Spring e sem banco. */
class VigenciaDoComunicadoTest {

    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");
    private static final Instant AGORA = Instant.parse("2026-12-10T15:00:00Z");

    @Test
    void semValidadeValeAteSerRetirado() {
        assertThat(VigenciaDoComunicado.situacao(true, null, AGORA)).isEqualTo(SituacaoDoComunicado.VIGENTE);
    }

    @Test
    void validadeFuturaEVigente() {
        assertThat(VigenciaDoComunicado.situacao(true, AGORA.plusSeconds(1), AGORA))
                .isEqualTo(SituacaoDoComunicado.VIGENTE);
    }

    @Test
    void noInstanteExatoDoLimiteJaEstaVencido() {
        assertThat(VigenciaDoComunicado.situacao(true, AGORA, AGORA)).isEqualTo(SituacaoDoComunicado.VENCIDO);
        assertThat(VigenciaDoComunicado.situacao(true, AGORA.minusSeconds(1), AGORA))
                .isEqualTo(SituacaoDoComunicado.VENCIDO);
    }

    @Test
    void retiradoNuncaEVigenteNemVencido() {
        assertThat(VigenciaDoComunicado.situacao(false, null, AGORA)).isEqualTo(SituacaoDoComunicado.RETIRADO);
        assertThat(VigenciaDoComunicado.situacao(false, AGORA.minusSeconds(1), AGORA))
                .isEqualTo(SituacaoDoComunicado.RETIRADO);
    }

    /** A validade 20/12 vale o dia inteiro em Brasília: 02:59:59Z de 21/12 ainda vale, 03:00:00Z venceu. */
    @Test
    void viradaDoDiaEmBrasilia() {
        Instant limite = VigenciaDoComunicado.limiteDaData(LocalDate.of(2026, 12, 20), BRASILIA);
        assertThat(limite).isEqualTo(Instant.parse("2026-12-21T03:00:00Z"));
        assertThat(VigenciaDoComunicado.situacao(true, limite, Instant.parse("2026-12-21T02:59:59Z")))
                .isEqualTo(SituacaoDoComunicado.VIGENTE);
        assertThat(VigenciaDoComunicado.situacao(true, limite, Instant.parse("2026-12-21T03:00:00Z")))
                .isEqualTo(SituacaoDoComunicado.VENCIDO);
    }

    @Test
    void dataDeVoltaEAQueADiretoriaDigitou() {
        Instant limite = VigenciaDoComunicado.limiteDaData(LocalDate.of(2026, 12, 20), BRASILIA);
        assertThat(VigenciaDoComunicado.ultimoDia(limite, BRASILIA)).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(VigenciaDoComunicado.limiteDaData(null, BRASILIA)).isNull();
        assertThat(VigenciaDoComunicado.ultimoDia(null, BRASILIA)).isNull();
    }

    @Test
    void hojeVaiEOntemNao() {
        Instant duasDaManhaEmBrasilia = Instant.parse("2026-12-10T05:00:00Z");
        assertThat(VigenciaDoComunicado.dataJaPassou(LocalDate.of(2026, 12, 10), duasDaManhaEmBrasilia, BRASILIA))
                .isFalse();
        assertThat(VigenciaDoComunicado.dataJaPassou(LocalDate.of(2026, 12, 9), duasDaManhaEmBrasilia, BRASILIA))
                .isTrue();
        assertThat(VigenciaDoComunicado.dataJaPassou(null, duasDaManhaEmBrasilia, BRASILIA)).isFalse();
    }
}
