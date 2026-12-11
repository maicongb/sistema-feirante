package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-37: a Diretoria cria, renomeia e remove (desativa) categorias; em uso não sai. */
class CategoriaAdminIT extends IntegracaoBase {

    private static final String URL = "/api/v1/admin/categorias";

    @Test
    void listaAsSeisIniciaisComOUso() throws Exception {
        buscar(URL, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$[0].nome").value("Alimentos"))
                .andExpect(jsonPath("$[5].nome").value("Outros"))
                .andExpect(jsonPath("$[0].ativa").value(true))
                .andExpect(jsonPath("$[0].produtosAtivos").value(0));
    }

    @Test
    void criaNoFimRenomeiaEAudita() throws Exception {
        String token = tokenDiretoria();
        long id = Long.parseLong(lerCampo(postar(URL, token, json("nome", " Artesanato "))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nome").value("Artesanato"))
                .andExpect(jsonPath("$.ordem").value(7)), "$.id"));
        colocar(URL + "/" + id, token, json("nome", "Artesanato local")).andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Artesanato local"));
        buscar("/api/v1/public/categorias", null).andExpect(jsonPath("$[6].nome").value("Artesanato local"));
        assertThat(jdbc.queryForList("SELECT acao FROM auditoria WHERE entidade = 'categoria' ORDER BY id",
                String.class)).containsExactly("CATEGORIA_CRIADA", "CATEGORIA_ALTERADA");
    }

    @Test
    void nomeRepetidoSemDiferencaDeMaiusculaDaConflito() throws Exception {
        String token = tokenDiretoria();
        postar(URL, token, json("nome", "roupas")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("CATEGORIA_JA_CADASTRADA"));
        colocar(URL + "/" + categoria("Outros"), token, json("nome", "ALIMENTOS")).andExpect(status().isConflict());
        postar(URL, token, json("nome", " ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").exists());
    }

    @Test
    void removerDesativaESomeDaVitrine() throws Exception {
        String token = tokenDiretoria();
        apagar(URL + "/" + categoria("Utilidades"), token).andExpect(status().isNoContent());
        buscar("/api/v1/public/categorias", null).andExpect(jsonPath("$.length()").value(5));
        buscar(URL, token).andExpect(jsonPath("$[4].ativa").value(false));
        assertThat(contar("categoria")).isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT acao FROM auditoria WHERE entidade = 'categoria'", String.class))
                .isEqualTo("CATEGORIA_DESATIVADA");
    }

    @Test
    void categoriaEmUsoNaoSai() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        cadastrarProduto(feirante, "Tomate italiano", categoria("Hortifrúti"));
        cadastrarProduto(feirante, "Alface", categoria("Hortifrúti"));
        String token = tokenDiretoria();
        apagar(URL + "/" + categoria("Hortifrúti"), token).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("CATEGORIA_EM_USO"))
                .andExpect(jsonPath("$.produtosAtivos").value(2))
                .andExpect(jsonPath("$.detail").value("Esta categoria tem 2 produtos. Peça aos feirantes para"
                        + " trocar a categoria desses produtos antes de remover."));
        buscar(URL, token).andExpect(jsonPath("$[1].produtosAtivos").value(2));
    }

    @Test
    void recriarCategoriaDesativadaAReativa() throws Exception {
        String token = tokenDiretoria();
        apagar(URL + "/" + categoria("Roupas"), token).andExpect(status().isNoContent());
        postar(URL, token, json("nome", "Roupas")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(categoria("Roupas")))
                .andExpect(jsonPath("$.ativa").value(true))
                .andExpect(jsonPath("$.ordem").value(7));
        assertThat(contar("categoria")).isEqualTo(6);
    }

    @Test
    void feiranteNaoMexeEmCategoria() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(URL, feirante).andExpect(status().isForbidden());
        postar(URL, feirante, json("nome", "Nova")).andExpect(status().isForbidden());
    }
}
