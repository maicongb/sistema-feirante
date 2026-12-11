package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.RotinasDeReserva;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

/** Reiniciar o sistema depois do horário agendado recupera o que ficou para trás (Arquitetura 3.3). */
@TestPropertySource(properties = "feira.rotinas.habilitadas=true")
class RotinasDeReservaIT extends IntegracaoBase {

    @Autowired
    private RotinasDeReserva rotinas;

    @Test
    void aPartidaExpiraEAnonimizaOQueFicouPendente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1]))
                .andExpect(status().isCreated());
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isCreated());
        long antiga = jdbc.queryForObject("SELECT min(id) FROM reserva", Long.class);
        // O sistema ficou parado: a feira fechou e passaram mais de 30 dias.
        relogio.avancar(Duration.ofDays(31));
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?",
                Timestamp.from(relogio.instant().minus(Duration.ofDays(31))), antiga);
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id <> ?",
                Timestamp.from(relogio.instant().minus(Duration.ofDays(2))), antiga);

        rotinas.aoIniciar();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva WHERE estado = 'EXPIRADA'", Integer.class))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva WHERE anonimizado_em IS NOT NULL", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT cliente_nome FROM reserva WHERE id = ?", String.class, antiga)).isNull();
    }
}
