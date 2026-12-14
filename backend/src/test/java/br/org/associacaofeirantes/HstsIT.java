package br.org.associacaofeirantes;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/** SEG-08: com FEIRA_HSTS=true o cabeçalho sai por 1 ano e só para o domínio, sem includeSubDomains. */
@TestPropertySource(properties = "feira.seguranca.hsts=true")
class HstsIT extends IntegracaoBase {

    @Test
    void hstsLigadoValeSoParaODominio() throws Exception {
        mvc.perform(get("/api/v1/public/saude").secure(true))
                .andExpect(header().string("Strict-Transport-Security", "max-age=31536000"));
    }
}
