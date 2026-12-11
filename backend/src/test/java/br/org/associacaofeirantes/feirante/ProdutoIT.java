package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-25 e US-26: cadastrar, editar e remover produtos da própria banca. */
class ProdutoIT extends IntegracaoBase {

    private static final String URL = "/api/v1/feirante/produtos";

    private String maria() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        return tokenFeirante("11987654321", "483915");
    }

    @Test
    void cadastraDisponivelEListaComACategoria() throws Exception {
        String token = maria();
        postar(URL, token, "{\"nome\":\" Tomate italiano \",\"categoriaId\":" + categoria("Hortifrúti")
                + ",\"descricaoCurta\":\"Colhido ontem\",\"precoInfo\":\"R$ 8 o quilo\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nome").value("Tomate italiano"))
                .andExpect(jsonPath("$.categoria").value("Hortifrúti"))
                .andExpect(jsonPath("$.disponivel").value(true))
                .andExpect(jsonPath("$.precoInfo").value("R$ 8 o quilo"));
        buscar(URL, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].descricaoCurta").value("Colhido ontem"));
        assertThat(jdbc.queryForObject("SELECT nome_busca FROM produto", String.class)).isEqualTo("tomate italiano");
    }

    @Test
    void mesmoNomeAtivoNaMesmaBancaDaConflito() throws Exception {
        String token = maria();
        cadastrarProduto(token, "Maçã", categoria("Hortifrúti"));
        postarProduto(token, "MACA", categoria("Alimentos")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("PRODUTO_JA_CADASTRADO"));

        cadastrar("João", "11911112222", "483915");
        postarProduto(tokenFeirante("11911112222", "483915"), "Maçã", categoria("Hortifrúti"))
                .andExpect(status().isCreated());
    }

    @Test
    void categoriaInexistenteOuDesativadaEValidacao() throws Exception {
        String token = maria();
        apagar("/api/v1/admin/categorias/" + categoria("Roupas"), tokenDiretoria()).andExpect(status().isNoContent());
        postarProduto(token, "Camiseta", categoria("Roupas")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                .andExpect(jsonPath("$.campos.categoriaId").value("Escolha uma categoria da lista."));
        postarProduto(token, "Camiseta", 999).andExpect(status().isBadRequest());
        postar(URL, token, json("nome", "Camiseta")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.categoriaId").value("Escolha uma categoria."));
        postarProduto(token, "x".repeat(61), categoria("Outros")).andExpect(status().isBadRequest());
    }

    @Test
    void editaERemoveSemApagar() throws Exception {
        String token = maria();
        long id = cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        cadastrarProduto(token, "Alface", categoria("Hortifrúti"));
        colocar(URL + "/" + id, token, "{\"nome\":\"Tomate cereja\",\"categoriaId\":" + categoria("Alimentos")
                + ",\"precoInfo\":\"R$ 5 a bandeja\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Tomate cereja"))
                .andExpect(jsonPath("$.categoria").value("Alimentos"));
        colocar(URL + "/" + id, token, "{\"nome\":\"alface\",\"categoriaId\":" + categoria("Alimentos") + "}")
                .andExpect(status().isConflict());

        apagar(URL + "/" + id, token).andExpect(status().isNoContent());
        buscar(URL, token).andExpect(jsonPath("$.length()").value(1));
        assertThat(contar("produto")).isEqualTo(2);
        apagar(URL + "/" + id, token).andExpect(status().isNotFound());
        // O nome volta a ficar livre depois de remover.
        postarProduto(token, "Tomate cereja", categoria("Alimentos")).andExpect(status().isCreated());
    }

    @Test
    void produtoDeOutraBancaEComoSeNaoExistisse() throws Exception {
        String maria = maria();
        long id = cadastrarProduto(maria, "Tomate", categoria("Hortifrúti"));
        cadastrar("João", "11911112222", "483915");
        String joao = tokenFeirante("11911112222", "483915");
        colocar(URL + "/" + id, joao, "{\"nome\":\"Meu\",\"categoriaId\":" + categoria("Outros") + "}")
                .andExpect(status().isNotFound());
        colocar(URL + "/" + id + "/disponibilidade", joao, "{\"disponivel\":false}").andExpect(status().isNotFound());
        apagar(URL + "/" + id, joao).andExpect(status().isNotFound());
        buscar(URL, joao).andExpect(jsonPath("$.length()").value(0));
        buscar(URL, maria).andExpect(jsonPath("$[0].disponivel").value(true));
    }
}
