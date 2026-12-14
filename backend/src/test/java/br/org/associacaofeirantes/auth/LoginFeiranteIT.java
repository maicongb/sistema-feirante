package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class LoginFeiranteIT extends IntegracaoBase {

    private static final String TEL = "11987654321";
    private static final String PIN = "483915";

    @BeforeEach
    void feirante() throws Exception {
        cadastrar("Maria Feirante", TEL, PIN);
    }

    @Test
    void entraComTelefoneComESemMascaraETokenDe30Dias() throws Exception {
        for (String telefone : new String[] {"(11) 98765-4321", TEL, "+55 11 98765-4321"}) {
            var r = tentarLoginFeirante(telefone, PIN).andExpect(status().isOk())
                    .andExpect(jsonPath("$.deveTrocarPin").value(true));
            Instant expira = Instant.parse(lerCampo(r, "$.expiraEm"));
            assertThat(Duration.between(relogio.instant(), expira))
                    .isBetween(Duration.ofDays(30).minusMinutes(1), Duration.ofDays(30).plusMinutes(1));
        }
    }

    @Test
    void erroEGenericoParaTelefoneInexistenteEPinErrado() throws Exception {
        String telefoneInexistente = tentarLoginFeirante("11911112222", PIN).andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        String pinErrado = tentarLoginFeirante(TEL, "999123").andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        String telefoneInvalido = tentarLoginFeirante("abc", PIN).andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();

        assertThat(pinErrado).isEqualTo(telefoneInexistente).isEqualTo(telefoneInvalido)
                .contains("Telefone ou PIN inválidos");
    }

    @Test
    void bloqueiaAposCincoFalhasELiberaPeloRelogio() throws Exception {
        for (int i = 0; i < 5; i++) {
            tentarLoginFeirante(TEL, "999123").andExpect(status().isUnauthorized());
        }
        tentarLoginFeirante(TEL, "999123").andExpect(status().isLocked())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.bloqueadoAte").exists())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.startsWith("Muitas tentativas")));
        tentarLoginFeirante(TEL, PIN).andExpect(status().isLocked());

        relogio.avancar(Duration.ofMinutes(15).plusSeconds(1));
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
    }

    @Test
    void sucessoZeraOContadorDeFalhas() throws Exception {
        for (int i = 0; i < 4; i++) {
            tentarLoginFeirante(TEL, "999123").andExpect(status().isUnauthorized());
        }
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
        for (int i = 0; i < 4; i++) {
            tentarLoginFeirante(TEL, "999123").andExpect(status().isUnauthorized());
        }
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
    }

    @Test
    void associadoSuspensoEntraNormalmenteEVeOBadge() throws Exception {
        jdbc.update("UPDATE associado SET status = 'suspenso'");
        String token = tokenFeirante(TEL, PIN);
        buscar("/api/v1/feirante/carteirinha", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("suspenso"));
    }

    @Test
    void trocaDePinInvalidaTokenAntigoEExigeOPinNovo() throws Exception {
        String token = tokenFeirante(TEL, PIN);
        buscar("/api/v1/auth/me", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("FEIRANTE"))
                .andExpect(jsonPath("$.nome").value("Maria Feirante"))
                .andExpect(jsonPath("$.deveTrocarPin").value(true));

        colocar("/api/v1/auth/pin", token, json("pinAtual", PIN, "pinNovo", "719305"))
                .andExpect(status().isNoContent());

        buscar("/api/v1/auth/me", token).andExpect(status().isUnauthorized());
        tentarLoginFeirante(TEL, PIN).andExpect(status().isUnauthorized());
        var novo = tentarLoginFeirante(TEL, "719305").andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarPin").value(false));
        buscar("/api/v1/auth/me", lerCampo(novo, "$.accessToken")).andExpect(status().isOk());
    }

    @Test
    void trocaRecusaPinFracoEPinAtualErradoContaParaOBloqueio() throws Exception {
        String token = tokenFeirante(TEL, PIN);
        colocar("/api/v1/auth/pin", token, json("pinAtual", PIN, "pinNovo", "123456"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.codigo").value("PIN_FRACO"));
        colocar("/api/v1/auth/pin", token, json("pinAtual", PIN, "pinNovo", "12"))
                .andExpect(status().isBadRequest());

        for (int i = 0; i < 5; i++) {
            colocar("/api/v1/auth/pin", token, json("pinAtual", "999123", "pinNovo", "719305"))
                    .andExpect(status().isUnauthorized());
        }
        // SEG-05: com a conta bloqueada, o login responde como PIN errado, para não dizer que o telefone tem conta.
        tentarLoginFeirante(TEL, PIN).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));
        relogio.avancar(Duration.ofMinutes(16));
        tentarLoginFeirante(TEL, PIN).andExpect(status().isOk());
    }

    @Test
    void trocaExigeToken() throws Exception {
        colocar("/api/v1/auth/pin", null, json("pinAtual", PIN, "pinNovo", "719305"))
                .andExpect(status().isUnauthorized());
    }
}
