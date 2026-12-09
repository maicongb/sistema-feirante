package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class RedefinirPinIT extends IntegracaoBase {

    private static final String TEL = "11987654321";
    private static final String PIN = "483915";
    private long associadoId;

    @BeforeEach
    void feirante() throws Exception {
        associadoId = cadastrar("Maria Feirante", TEL, PIN);
    }

    private String url() {
        return "/api/v1/admin/associados/" + associadoId + "/pin";
    }

    @Test
    void geraPinDerrubaSessaoEExigeTroca() throws Exception {
        String tokenAntigo = tokenFeirante(TEL, PIN);
        var r = colocar(url(), tokenDiretoria(), "{}").andExpect(status().isOk())
                .andExpect(jsonPath("$.pinGerado").value(matchesPattern("\\d{6}")));
        String novoPin = lerCampo(r, "$.pinGerado");

        buscar("/api/v1/feirante/carteirinha", tokenAntigo).andExpect(status().isUnauthorized());
        tentarLoginFeirante(TEL, PIN).andExpect(status().isUnauthorized());
        tentarLoginFeirante(TEL, novoPin).andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarPin").value(true));
    }

    @Test
    void aceitaCorpoVazioEPinInformado() throws Exception {
        String diretoria = tokenDiretoria();
        colocar(url(), diretoria, "").andExpect(status().isOk()).andExpect(jsonPath("$.pinGerado").exists());
        colocar(url(), diretoria, json("pinNovo", "719305")).andExpect(status().isNoContent());
        tentarLoginFeirante(TEL, "719305").andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarPin").value(true));
    }

    @Test
    void zeraOBloqueio() throws Exception {
        for (int i = 0; i < 5; i++) {
            tentarLoginFeirante(TEL, "999123").andExpect(status().isUnauthorized());
        }
        tentarLoginFeirante(TEL, PIN).andExpect(status().isLocked());

        colocar(url(), tokenDiretoria(), json("pinNovo", "719305")).andExpect(status().isNoContent());
        tentarLoginFeirante(TEL, "719305").andExpect(status().isOk());
    }

    @Test
    void recusaPinFracoEAssociadoInexistente() throws Exception {
        String diretoria = tokenDiretoria();
        colocar(url(), diretoria, json("pinNovo", "123456")).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("PIN_FRACO"));
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
        colocar("/api/v1/admin/associados/99999/pin", diretoria, "{}").andExpect(status().isNotFound());
    }

    @Test
    void soADiretoriaRedefine() throws Exception {
        colocar(url(), null, "{}").andExpect(status().isUnauthorized());
        colocar(url(), tokenFeirante(TEL, PIN), "{}").andExpect(status().isForbidden());
    }

    @Test
    void auditaSemOPin() throws Exception {
        var r = colocar(url(), tokenDiretoria(), "{}").andExpect(status().isOk());
        String pin = lerCampo(r, "$.pinGerado");
        List<Map<String, Object>> linhas = jdbc.queryForList(
                "SELECT acao, usuario_id, criado_em, detalhe::text AS detalhe FROM auditoria "
                        + "WHERE acao = 'PIN_REDEFINIDO'");
        assertThat(linhas).hasSize(1);
        assertThat(linhas.get(0).get("usuario_id")).isNotNull();
        assertThat((String) linhas.get(0).get("detalhe")).doesNotContain(pin);
        assertThat(contar("auditoria")).isEqualTo(2);
    }
}
