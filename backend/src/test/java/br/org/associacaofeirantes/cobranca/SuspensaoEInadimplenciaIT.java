package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Critério 17: a Diretoria suspende e reativa; reativar reavalia na mesma transação (Q-4). */
class SuspensaoEInadimplenciaIT extends InadimplenciaBase {

    @Test
    void reativarSemVencidoDevolveAtivo() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());

        mudarStatus(maria, "ativo").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.visivelNaVitrine").value(true));

        assertThat(historicoDoSistema(maria)).isZero();
    }

    @Test
    void reativarComVencidoDevolveInadimplenteNaMesmaRespostaComDuasLinhasDeHistorico() throws Exception {
        tolerancia(0);
        long maria = cadastrar("Maria", TEL, "483915");
        avulsa(maria, "10", hoje().minusDays(5));
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        assertThat(desdeDe(maria)).isNull();

        mudarStatus(maria, "ativo").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("inadimplente"))
                .andExpect(jsonPath("$.inadimplenteDesde").value(hoje().minusDays(5).toString()))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false));

        List<String> origens = jdbc.queryForList(
                "SELECT origem FROM associado_status_hist WHERE associado_id = ? ORDER BY id", String.class, maria);
        // inadimplente (sistema), suspenso (diretoria), ativo (diretoria), inadimplente (sistema)
        assertThat(origens).containsExactly("SISTEMA", "DIRETORIA", "DIRETORIA", "SISTEMA");
    }

    @Test
    void suspenderZeraODesdeEOcultaABanca() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        avulsa(maria, "10", hoje().minusDays(5));
        assertThat(desdeDe(maria)).isNotNull();

        mudarStatus(maria, "suspenso").andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("suspenso");
        assertThat(desdeDe(maria)).isNull();
        assertThat(visivelDe(maria)).isFalse();
    }
}
