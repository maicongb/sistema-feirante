package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** SEG-04: a Diretoria desliga e religa o acesso de quem saiu ou foi afastado da associação. */
class DesligarAcessoIT extends IntegracaoBase {

    private static final String TEL = "11987654321";
    private static final String PIN = "483915";
    private long associadoId;

    @BeforeEach
    void feirante() throws Exception {
        associadoId = cadastrar("Maria Feirante", TEL, PIN);
    }

    private String url(String acao) {
        return "/api/v1/admin/associados/" + associadoId + "/acesso/" + acao;
    }

    @Test
    void desligarDerrubaOTokenRecusaOLoginESuspende() throws Exception {
        String tokenAntigo = tokenFeirante(TEL, PIN);
        buscar("/api/v1/admin/associados/" + associadoId, tokenDiretoria())
                .andExpect(jsonPath("$.acessoAtivo").value(true));

        postar(url("desligar"), tokenDiretoria(), json("motivo", "Saiu da associação"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.acessoAtivo").value(false))
                .andExpect(jsonPath("$.status").value("suspenso"))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false));

        buscar("/api/v1/feirante/carteirinha", tokenAntigo).andExpect(status().isUnauthorized());
        tentarLoginFeirante(TEL, PIN).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));

        buscar("/api/v1/admin/associados/" + associadoId + "/historico-status", tokenDiretoria())
                .andExpect(jsonPath("$[0].statusNovo").value("suspenso"))
                .andExpect(jsonPath("$[0].motivo").value("Acesso desligado: Saiu da associação"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'ACESSO_DESLIGADO'",
                Long.class)).isEqualTo(1);
    }

    @Test
    void desligarDuasVezesNaoRepeteOHistorico() throws Exception {
        String diretoria = tokenDiretoria();
        postar(url("desligar"), diretoria, "").andExpect(status().isOk());
        postar(url("desligar"), diretoria, "{}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'ACESSO_DESLIGADO'",
                Long.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM associado_status_hist", Long.class))
                .isEqualTo(1);
    }

    @Test
    void religarDevolveOAcessoSemMudarOStatus() throws Exception {
        String diretoria = tokenDiretoria();
        postar(url("desligar"), diretoria, "{}").andExpect(status().isOk());

        postar(url("religar"), diretoria, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.acessoAtivo").value(true))
                .andExpect(jsonPath("$.status").value("suspenso"));
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'ACESSO_RELIGADO'",
                Long.class)).isEqualTo(1);
    }

    @Test
    void soADiretoriaDesligaEAssociadoInexistenteDa404() throws Exception {
        postar(url("desligar"), null, "{}").andExpect(status().isUnauthorized());
        postar(url("desligar"), tokenFeirante(TEL, PIN), "{}").andExpect(status().isForbidden());
        postar("/api/v1/admin/associados/99999/acesso/desligar", tokenDiretoria(), "{}")
                .andExpect(status().isNotFound());
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
    }
}
