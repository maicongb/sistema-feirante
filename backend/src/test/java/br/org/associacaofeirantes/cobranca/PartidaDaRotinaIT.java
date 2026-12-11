package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.cobranca.service.RotinasDeCobranca;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

/** Critério 10: ao iniciar, a rotina leva cada associado direto ao estado de hoje, mesmo após dias parada. */
@TestPropertySource(properties = "feira.rotinas.habilitadas=true")
class PartidaDaRotinaIT extends InadimplenciaBase {

    @Autowired
    private RotinasDeCobranca rotinas;

    @Test
    void aPartidaRecuperaOQueFicouPendenteComOSistemaParado() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        // O sistema ficou parado 30 dias: a tolerância (15) já esgotou.
        relogio.avancar(Duration.ofDays(30));

        rotinas.aoIniciar();

        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(visivelDe(maria)).isFalse();
        assertThat(historicoDoSistema(maria)).isEqualTo(1);
    }
}
