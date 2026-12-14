package br.org.associacaofeirantes.auth;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

/**
 * E01-REQ-20: o limite de login é por IP de cliente. Atrás do proxy confiável (nginx), o IP vem de
 * X-Forwarded-For e cada cliente tem o seu limite. De fora do proxy, o cabeçalho é ignorado.
 */
@TestPropertySource(properties = {
        "feira.limite-login-por-minuto=10",
        "feira.seguranca.proxies-confiaveis=10.0.0.1"
})
class LimiteDeLoginPorClienteIT extends IntegracaoBase {

    private static final String PROXY = "10.0.0.1";

    private int pedidos;

    private ResultActions login(String ipDaConexao, String xForwardedFor) throws Exception {
        // Um telefone por pedido: o bloqueio por (login, IP) da SEG-05 não entra no caminho do limite por IP.
        String telefone = "119111122%02d".formatted(pedidos++);
        var req = post("/api/v1/auth/feirante/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(json("telefone", telefone, "pin", "483915"))
                .with(r -> {
                    r.setRemoteAddr(ipDaConexao);
                    return r;
                });
        if (xForwardedFor != null) {
            req.header("X-Forwarded-For", xForwardedFor);
        }
        return mvc.perform(req);
    }

    @Test
    void doisClientesAtrasDoProxyTemLimitesIndependentes() throws Exception {
        for (int i = 0; i < 10; i++) {
            login(PROXY, "203.0.113.10").andExpect(status().isUnauthorized());
        }
        login(PROXY, "203.0.113.10").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));

        // O cliente B não é afetado pelo esgotamento do cliente A.
        login(PROXY, "203.0.113.20").andExpect(status().isUnauthorized());
        // O cliente A continua limitado.
        login(PROXY, "203.0.113.10").andExpect(status().isTooManyRequests());
    }

    @Test
    void cabecalhoForjadoDeForaDoProxyNaoBurlaOLimite() throws Exception {
        for (int i = 0; i < 10; i++) {
            login("198.51.100.9", "1.1." + i + ".1").andExpect(status().isUnauthorized());
        }
        // Mesmo trocando o X-Forwarded-For a cada pedido, o IP real da conexão é o que vale.
        login("198.51.100.9", "9.9.9.9").andExpect(status().isTooManyRequests());
        // Outra conexão real não é afetada.
        login("198.51.100.10", null).andExpect(status().isUnauthorized());
    }
}
