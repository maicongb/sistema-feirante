package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * SEG-05: as falhas de login contam por (telefone ou e-mail, IP). Quem erra de um lugar não trava a conta para
 * quem entra de outro, e telefone que existe e telefone que não existe recebem a mesma resposta.
 */
class BloqueioPorOrigemIT extends IntegracaoBase {

    private static final String TEL = "11987654321";
    private static final String PIN = "483915";
    private static final String INEXISTENTE = "11911112222";
    private static final String ATACANTE = "203.0.113.10";
    private static final String CELULAR_DO_FEIRANTE = "198.51.100.7";

    private long associadoId;

    @BeforeEach
    void feirante() throws Exception {
        associadoId = cadastrar("Maria Feirante", TEL, PIN);
    }

    private ResultActions loginDe(String ip, String telefone, String pin) throws Exception {
        return mvc.perform(post("/api/v1/auth/feirante/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json("telefone", telefone, "pin", pin))
                .with(r -> {
                    r.setRemoteAddr(ip);
                    return r;
                }));
    }

    @Test
    void errosDeUmIpNaoTravamOFeiranteEmOutroIp() throws Exception {
        for (int i = 0; i < 5; i++) {
            loginDe(ATACANTE, TEL, "999123").andExpect(status().isUnauthorized());
        }
        loginDe(ATACANTE, TEL, PIN).andExpect(status().isLocked())
                .andExpect(jsonPath("$.codigo").value("CONTA_BLOQUEADA"));

        loginDe(CELULAR_DO_FEIRANTE, TEL, PIN).andExpect(status().isOk());
    }

    @Test
    void telefoneQueExisteEQueNaoExisteRecebemAMesmaResposta() throws Exception {
        for (int i = 0; i < 5; i++) {
            String existe = loginDe(ATACANTE, TEL, "999123").andExpect(status().isUnauthorized())
                    .andReturn().getResponse().getContentAsString();
            String naoExiste = loginDe(ATACANTE, INEXISTENTE, "999123").andExpect(status().isUnauthorized())
                    .andReturn().getResponse().getContentAsString();
            assertThat(existe).isEqualTo(naoExiste);
        }
        // O horário do fim do bloqueio muda pelos instantes entre os dois pedidos; o resto é idêntico.
        String existe = loginDe(ATACANTE, TEL, "999123").andExpect(status().isLocked())
                .andReturn().getResponse().getContentAsString().replaceAll("\"bloqueadoAte\":\"[^\"]*\"", "");
        String naoExiste = loginDe(ATACANTE, INEXISTENTE, "999123").andExpect(status().isLocked())
                .andReturn().getResponse().getContentAsString().replaceAll("\"bloqueadoAte\":\"[^\"]*\"", "");
        assertThat(existe).isEqualTo(naoExiste).contains("CONTA_BLOQUEADA");
    }

    @Test
    void contaSoTravaNoBancoDepoisDeVinteFalhasESemDizerQueTravou() throws Exception {
        // Quatro falhas de cada IP não bloqueiam par nenhum; somadas, chegam ao teto da conta.
        for (int i = 0; i < 20; i++) {
            loginDe("203.0.113." + (i / 4 + 1), TEL, "999123").andExpect(status().isUnauthorized());
        }
        // Conta bloqueada no banco: até o PIN certo recebe a resposta comum de erro, sem 423.
        loginDe(CELULAR_DO_FEIRANTE, TEL, PIN).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));
        String inexistente = loginDe(CELULAR_DO_FEIRANTE, INEXISTENTE, PIN)
                .andReturn().getResponse().getContentAsString();
        String travada = loginDe(CELULAR_DO_FEIRANTE, TEL, PIN).andReturn().getResponse().getContentAsString();
        assertThat(travada).isEqualTo(inexistente);

        relogio.avancar(Duration.ofMinutes(15).plusSeconds(1));
        loginDe(CELULAR_DO_FEIRANTE, TEL, PIN).andExpect(status().isOk());
    }

    @Test
    void redefinirOPinLimpaOBloqueioDoPar() throws Exception {
        for (int i = 0; i < 5; i++) {
            loginDe(CELULAR_DO_FEIRANTE, TEL, "999123");
        }
        loginDe(CELULAR_DO_FEIRANTE, TEL, PIN).andExpect(status().isLocked());
        colocar("/api/v1/admin/associados/" + associadoId + "/pin", tokenDiretoria(), json("pinNovo", "719305"))
                .andExpect(status().isNoContent());
        loginDe(CELULAR_DO_FEIRANTE, TEL, "719305").andExpect(status().isOk());
    }
}
