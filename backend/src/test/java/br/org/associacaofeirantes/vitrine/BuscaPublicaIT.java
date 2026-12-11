package br.org.associacaofeirantes.vitrine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** US-28 e US-29: busca sem acento e sem diferença de maiúscula, filtro por categoria e página. */
class BuscaPublicaIT extends IntegracaoBase {

    @BeforeEach
    void catalogo() throws Exception {
        cadastrar("Maria Souza", "11987654321", "483915");
        String maria = tokenFeirante("11987654321", "483915");
        colocar("/api/v1/feirante/banca", maria, json("nome", "Hortifrúti da Maria"));
        cadastrarProduto(maria, "Tomate italiano", categoria("Hortifrúti"));
        cadastrarProduto(maria, "Maçã", categoria("Hortifrúti"));

        cadastrar("João Lima", "11911112222", "483915");
        String joao = tokenFeirante("11911112222", "483915");
        colocar("/api/v1/feirante/banca", joao, json("nome", "Doces do João"));
        cadastrarProduto(joao, "Doce de tomate", categoria("Alimentos"));
        cadastrarProduto(joao, "Sabonete 100%", categoria("Cosméticos"));
    }

    @Test
    void achaTomateEMacaSemAcentoNemMaiuscula() throws Exception {
        buscar("/api/v1/public/produtos?q=tomate", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].nome").value("Doce de tomate"))
                .andExpect(jsonPath("$.content[0].banca.nome").value("Doces do João"))
                .andExpect(jsonPath("$.content[1].nome").value("Tomate italiano"));
        buscar("/api/v1/public/produtos?q=TOMATE", null).andExpect(jsonPath("$.totalElements").value(2));
        buscar("/api/v1/public/produtos?q=maca", null).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("Maçã"))
                .andExpect(jsonPath("$.content[0].categoria").value("Hortifrúti"));
    }

    @Test
    void porcentagemDigitadaEhTexto() throws Exception {
        mvc.perform(get("/api/v1/public/produtos").param("q", "100%")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/public/produtos").param("q", "%%")).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void filtraPorCategoria() throws Exception {
        buscar("/api/v1/public/produtos?q=tomate&categoriaId=" + categoria("Alimentos"), null)
                .andExpect(jsonPath("$.totalElements").value(1));
        buscar("/api/v1/public/bancas?categoriaId=" + categoria("Cosméticos"), null)
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("Doces do João"));
    }

    @Test
    void buscaBancaPeloNomeDaBancaEmOrdemAlfabetica() throws Exception {
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].nome").value("Doces do João"))
                .andExpect(jsonPath("$.content[1].nome").value("Hortifrúti da Maria"));
        buscar("/api/v1/public/bancas?q=hortifruti", null).andExpect(jsonPath("$.totalElements").value(1));
        // O nome do associado não entra na busca nem na resposta.
        buscar("/api/v1/public/bancas?q=souza", null).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void naoExpoeNomeNemTelefoneDoAssociado() throws Exception {
        String lista = buscar("/api/v1/public/bancas", null).andReturn().getResponse().getContentAsString();
        String produtos = buscar("/api/v1/public/produtos", null).andReturn().getResponse().getContentAsString();
        assertThat(lista + produtos).doesNotContain("Souza", "Lima", "98765", "11112222");
    }

    @Test
    void validaTermoEPagina() throws Exception {
        buscar("/api/v1/public/produtos?q=t", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.q").value("Digite de 2 a 60 letras para buscar."));
        buscar("/api/v1/public/bancas?q=" + "a".repeat(61), null).andExpect(status().isBadRequest());
        buscar("/api/v1/public/produtos?size=51", null).andExpect(status().isBadRequest());
        buscar("/api/v1/public/produtos?page=-1", null).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/public/produtos").param("q", "  ")).andExpect(jsonPath("$.totalElements").value(4));
        buscar("/api/v1/public/produtos?size=3&page=1", null).andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(3))
                .andExpect(jsonPath("$.totalElements").value(4));
    }

    @Test
    void categoriasAtivasNaOrdem() throws Exception {
        buscar("/api/v1/public/categorias", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$[1].nome").value("Hortifrúti"));
    }
}
