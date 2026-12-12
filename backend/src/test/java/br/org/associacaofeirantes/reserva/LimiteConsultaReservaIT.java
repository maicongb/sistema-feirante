package br.org.associacaofeirantes.reserva;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * F2-S9, pronto 2: quem tenta códigos em sequência para na sexta consulta do minuto, com código existente ou não.
 * O contador é por IP e não se mistura com o da criação de reservas.
 */
@TestPropertySource(properties = {"feira.limite-consulta-reserva-por-minuto=5",
        "feira.limite-reserva-por-minuto=5"})
class LimiteConsultaReservaIT extends IntegracaoBase {

    private ResultActions consultar(String codigo, String ip) throws Exception {
        return mvc.perform(get("/api/v1/public/reservas/" + codigo).with(r -> {
            r.setRemoteAddr(ip);
            return r;
        }));
    }

    @Test
    void sextaConsultaNoMinutoRecebe429SoParaAqueleIp() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String codigo = lerCampo(reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977778888", ids[1]))
                .andExpect(status().isCreated()), "$.codigo");

        // Códigos em sequência, que não existem: todos contam.
        for (String tentativa : new String[] {"AAAAAAAA", "AAAAAAAB", "AAAAAAAC", "AAAAAAAD"}) {
            consultar(tentativa, "203.0.113.7").andExpect(status().isNotFound());
        }
        consultar(codigo, "203.0.113.7").andExpect(status().isOk());
        consultar(codigo, "203.0.113.7").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.codigo").value("LIMITE_DE_REQUISICOES"));
        consultar("AAAAAAAE", "203.0.113.7").andExpect(status().isTooManyRequests());
        consultar("formato-errado", "203.0.113.7").andExpect(status().isTooManyRequests());

        // Outro IP segue normalmente.
        consultar(codigo, "203.0.113.8").andExpect(status().isOk());

        // A consulta não gasta o limite da criação de reservas (o IP do MockMvc é 127.0.0.1).
        for (int i = 0; i < 5; i++) {
            consultar("AAAAAAAF", "127.0.0.1").andExpect(status().isNotFound());
        }
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11966665555", ids[1]))
                .andExpect(status().isCreated());

        relogio.avancar(Duration.ofSeconds(61));
        consultar(codigo, "203.0.113.7").andExpect(status().isOk());
    }
}
