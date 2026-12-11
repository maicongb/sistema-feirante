package br.org.associacaofeirantes.associacao;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-10 e pronto 4 da S2 (RN-DIA-01, RN-DIA-02). */
class DiasDeFeiraIT extends IntegracaoBase {

    private static final String URL = "/api/v1/admin/feira/dias";
    private static final String SABADO_E_DOMINGO = """
            [{"diaSemana":6,"abertura":"07:00","fechamento":"13:00","ativo":true},
             {"diaSemana":7,"abertura":"06:30","fechamento":"12:00","ativo":false}]
            """;

    @Test
    void salvaELeAConfiguracao() throws Exception {
        String token = tokenDiretoria();
        colocar(URL, token, SABADO_E_DOMINGO)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].diaSemana").value(6))
                .andExpect(jsonPath("$[0].abertura").value("07:00"))
                .andExpect(jsonPath("$[0].fechamento").value("13:00"))
                .andExpect(jsonPath("$[1].ativo").value(false));
        buscar(URL, token).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(2)));
    }

    @Test
    void substituiALista() throws Exception {
        String token = tokenDiretoria();
        colocar(URL, token, SABADO_E_DOMINGO).andExpect(status().isOk());
        colocar(URL, token, "[{\"diaSemana\":3,\"abertura\":\"16:00\",\"fechamento\":\"21:00\",\"ativo\":true},"
                + "{\"diaSemana\":6,\"abertura\":\"08:00\",\"fechamento\":\"14:00\",\"ativo\":true}]")
                .andExpect(status().isOk());
        buscar(URL, token)
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].diaSemana").value(3))
                .andExpect(jsonPath("$[1].abertura").value("08:00"));
        colocar(URL, token, "[]").andExpect(status().isOk());
        buscar(URL, token).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void fechamentoIgualOuAntesDaAberturaEhRecusadoComMensagemClara() throws Exception {
        String token = tokenDiretoria();
        colocar(URL, token, SABADO_E_DOMINGO).andExpect(status().isOk());
        colocar(URL, token, "[{\"diaSemana\":6,\"abertura\":\"07:00\",\"fechamento\":\"07:00\",\"ativo\":true},"
                + "{\"diaSemana\":7,\"abertura\":\"13:00\",\"fechamento\":\"12:00\",\"ativo\":true}]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                .andExpect(jsonPath("$.campos['dias[0].fechamento']")
                        .value("O fechamento precisa ser depois da abertura."))
                .andExpect(jsonPath("$.campos['dias[1].fechamento']").exists());
        // Nada foi gravado pela metade.
        buscar(URL, token).andExpect(jsonPath("$[0].fechamento").value("13:00"));
    }

    @Test
    void recusaDiaRepetidoForaDaFaixaOuHorarioMalEscrito() throws Exception {
        String token = tokenDiretoria();
        colocar(URL, token, "[{\"diaSemana\":6,\"abertura\":\"07:00\",\"fechamento\":\"13:00\"},"
                + "{\"diaSemana\":6,\"abertura\":\"08:00\",\"fechamento\":\"12:00\"}]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos['dias[1].diaSemana']").value("Este dia da semana aparece duas vezes."));
        colocar(URL, token, "[{\"diaSemana\":8,\"abertura\":\"7h\",\"fechamento\":\"13:00\"}]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos['dias[0].diaSemana']").exists())
                .andExpect(jsonPath("$.campos['dias[0].abertura']").exists());
        colocar(URL, token, "{\"x\":1}").andExpect(status().isBadRequest());
    }

    @Test
    void publicoVeSoOsDiasAtivosEAProximaFeiraSemLogin() throws Exception {
        colocar(URL, tokenDiretoria(), SABADO_E_DOMINGO).andExpect(status().isOk());
        buscar("/api/v1/public/feira", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dias", hasSize(1)))
                .andExpect(jsonPath("$.dias[0].diaSemana").value(6))
                .andExpect(jsonPath("$.dias[0].ativo").doesNotExist())
                .andExpect(jsonPath("$.proximaFeira.diaSemana").value(6))
                .andExpect(jsonPath("$.proximaFeira.data").exists());
    }

    @Test
    void semDiaAtivoNaoHaProximaFeira() throws Exception {
        buscar("/api/v1/public/feira", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dias").isEmpty())
                .andExpect(jsonPath("$.proximaFeira").doesNotExist());
    }

    @Test
    void soADiretoriaConfigura() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        colocar(URL, feirante, SABADO_E_DOMINGO).andExpect(status().isForbidden());
        colocar(URL, null, SABADO_E_DOMINGO).andExpect(status().isUnauthorized());
        // Só o GET da leitura pública é aberto.
        colocar("/api/v1/public/feira", null, "[]").andExpect(status().isUnauthorized());
    }
}
