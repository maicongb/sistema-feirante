package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.cobranca.service.RotinaDeInadimplencia;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** Critérios 18 e 19 da S7: a tolerância esgotada tira a banca da vitrine e recusa reserva nova. */
class InadimplenciaVitrineIT extends InadimplenciaBase {

    @Autowired
    private RotinaDeInadimplencia rotina;

    @Test
    void dentroDaToleranciaAparecEReservaEEsgotadaSomeERecusa() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        long maria = idDoAssociado(TEL);
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        rotina.executar();

        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isOk());
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(1));
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1]))
                .andExpect(status().isCreated());

        relogio.avancar(Duration.ofDays(11));
        rotina.executar();

        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/produtos?q=tomate", null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("BANCA_NAO_ENCONTRADA"));
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("RESERVA_BLOQUEADA"));
        reservar(99999, UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isNotFound());
    }

    @Test
    void regularizarFazABancaVoltarNaHora() throws Exception {
        tolerancia(0);
        long[] ids = bancaComDoisProdutos(TEL);
        long maria = idDoAssociado(TEL);
        long vencido = avulsa(maria, "10", hoje().minusDays(5));
        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isNotFound());

        baixar(vencido, hoje().toString(), "PIX").andExpect(status().isOk());

        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isOk());
        assertThat(statusDe(maria)).isEqualTo("ativo");
    }

    /** RN-STA-04 e Q-10: reserva já feita continua valendo e o feirante ainda responde as pendentes. */
    @Test
    void reservaPendenteAntesContinuaRespondivelComABancaOculta() throws Exception {
        tolerancia(0);
        long[] ids = bancaComDoisProdutos(TEL);
        long maria = idDoAssociado(TEL);
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1]))
                .andExpect(status().isCreated());
        long reserva = jdbc.queryForObject("SELECT id FROM reserva", Long.class);
        avulsa(maria, "10", hoje().minusDays(5));
        assertThat(visivelDe(maria)).isFalse();

        String token = tokenFeirante(TEL, "483915");
        postar("/api/v1/feirante/reservas/" + reserva + "/confirmacao", token, "{}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT estado FROM reserva WHERE id = ?", String.class, reserva))
                .isEqualTo("CONFIRMADA");
    }
}
