package br.org.associacaofeirantes.vitrine;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/** Arquitetura 4.4: 120 leituras públicas por minuto por IP; a checagem de conexão fica de fora. */
@TestPropertySource(properties = "feira.limite-publico-por-minuto=120")
class LimitePublicoIT extends IntegracaoBase {

    @Test
    void centesimaVigesimaPrimeiraLeituraRecebe429() throws Exception {
        for (int i = 0; i < 120; i++) {
            buscar(i % 2 == 0 ? "/api/v1/public/bancas" : "/api/v1/public/produtos", null).andExpect(status().isOk());
        }
        buscar("/api/v1/public/categorias", null).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.codigo").value("LIMITE_DE_REQUISICOES"));
        buscar("/api/v1/public/saude", null).andExpect(status().isNoContent());
        tentarLoginFeirante("11911112222", "483915").andExpect(status().isUnauthorized());

        relogio.avancar(Duration.ofSeconds(61));
        buscar("/api/v1/public/categorias", null).andExpect(status().isOk());
    }
}
