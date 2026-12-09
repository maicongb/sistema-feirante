package br.org.associacaofeirantes.associacao;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

class CarteirinhaIT extends IntegracaoBase {

    @Test
    void mostraNomeTelefoneEStatusComBoxesVazio() throws Exception {
        cadastrar("Maria Feirante", "(11) 98765-4321", "483915");
        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654321", "483915"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Maria Feirante"))
                .andExpect(jsonPath("$.telefone").value("+5511987654321"))
                .andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.boxes").isArray())
                .andExpect(jsonPath("$.boxes").isEmpty())
                .andExpect(jsonPath("$.atualizadoEm").exists());
    }

    /** INV-4: cada feirante vê só a própria carteirinha; não há parâmetro de id. */
    @Test
    void donoVemSempreDoToken() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        cadastrar("José", "11987654322", "483915");
        String tokenJose = tokenFeirante("11987654322", "483915");
        buscar("/api/v1/feirante/carteirinha", tokenJose).andExpect(jsonPath("$.nome").value("José"));
        buscar("/api/v1/feirante/carteirinha?id=1&associadoId=1", tokenJose)
                .andExpect(jsonPath("$.nome").value("José"));
        buscar("/api/v1/feirante/carteirinha", null).andExpect(status().isUnauthorized());
    }
}
