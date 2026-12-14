package br.org.associacaofeirantes.auth;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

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

    private static String telefone(int i) {
        return "119111122%02d".formatted(i);
    }
}
