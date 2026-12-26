package br.org.associacaofeirantes.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

@TestPropertySource(properties = "feira.limite-login-por-minuto=10")
class LimiteDeLoginIT extends IntegracaoBase {

    @Test
    void decimoPrimeiroLoginNoMinutoRecebe429() throws Exception {
        // Um telefone por tentativa: o bloqueio por (login, IP) da SEG-05 não entra no caminho do limite por IP.
        for (int i = 0; i < 10; i++) {
            tentarLoginFeirante(telefone(i), "483915").andExpect(status().isUnauthorized());
        }
        tentarLoginFeirante("11911112222", "483915").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.codigo").value("LIMITE_DE_REQUISICOES"));
        postar("/api/v1/auth/diretoria/login", null, json("email", EMAIL_DIRETORIA, "senha", SENHA_DIRETORIA))
                .andExpect(status().isTooManyRequests());
        buscar("/api/v1/admin/associados", null).andExpect(status().isUnauthorized());
    }

    @Test
    void liberaDepoisDeUmMinuto() throws Exception {
        for (int i = 0; i < 10; i++) {
            tentarLoginFeirante(telefone(i), "483915");
        }
        tentarLoginFeirante("11911112222", "483915").andExpect(status().isTooManyRequests());
        relogio.avancar(Duration.ofSeconds(61));
        tentarLoginFeirante("11911112222", "483915").andExpect(status().isUnauthorized());
    }

    /**
     * AUD-01: o login com uma letra em código percentual chega ao mesmo controller e entra na mesma contagem. Usa um
     * IP só dele, para não somar com os outros testes desta classe (o contador vive no contexto compartilhado).
     */
    @Test
    void aud01LoginComCaminhoCodificadoContaNoMesmoLimite() throws Exception {
        for (int i = 0; i < 10; i++) {
            loginPor("/api/v1/%61uth/feirante/login", telefone(i)).andExpect(status().isUnauthorized());
        }
        loginPor("/api/v1/%61uth/feirante/login", "11911112222").andExpect(status().isTooManyRequests());
        loginPor("/api/v1/auth/feirante/login", "11911112222").andExpect(status().isTooManyRequests());
    }

    private ResultActions loginPor(String caminho, String telefone) throws Exception {
        return mvc.perform(comJson(post(URI.create(caminho)), null, json("telefone", telefone, "pin", "483915"))
                .with(r -> {
                    r.setRemoteAddr("203.0.113.50");
                    return r;
                }));
    }

    private static String telefone(int i) {
        return "119111122%02d".formatted(i);
    }
}
