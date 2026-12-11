package br.org.associacaofeirantes.feirante;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-27: marcar disponível ou indisponível é valor absoluto, então a fila do aparelho pode reenviar. */
class DisponibilidadeIT extends IntegracaoBase {

    @Test
    void marcarDuasVezesDaOMesmoResultadoEAVitrineMostra() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        long alface = cadastrarProduto(token, "Alface", categoria("Hortifrúti"));
        cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        String url = "/api/v1/feirante/produtos/" + alface + "/disponibilidade";

        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk())
                .andExpect(jsonPath("$.disponivel").value(false));
        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk())
                .andExpect(jsonPath("$.disponivel").value(false));

        // Disponíveis primeiro, depois por nome.
        buscar("/api/v1/feirante/produtos", token)
                .andExpect(jsonPath("$[0].nome").value("Tomate"))
                .andExpect(jsonPath("$[1].nome").value("Alface"))
                .andExpect(jsonPath("$[1].disponivel").value(false));
        buscar("/api/v1/public/produtos?q=alface", null)
                .andExpect(jsonPath("$.content[0].disponivel").value(false));

        colocar(url, token, "{\"disponivel\":true}").andExpect(jsonPath("$.disponivel").value(true));
        colocar(url, token, "{}").andExpect(status().isBadRequest());
    }
}
