package br.org.associacaofeirantes.vitrine;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** D-2 e RN-STA-05: só aparece banca de associado visível e com produto; o resto responde 404. */
class VisibilidadeVitrineIT extends IntegracaoBase {

    @Test
    void bancaSemProdutoNaoAparece() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        long banca = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("BANCA_NAO_ENCONTRADA"));

        long produto = cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.produtos[0].nome").value("Tomate"))
                .andExpect(jsonPath("$.boxes.length()").value(0));

        apagar("/api/v1/feirante/produtos/" + produto, token).andExpect(status().isNoContent());
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isNotFound());
    }

    @Test
    void suspensoSomeDaListaDaBuscaEDoLinkDireto() throws Exception {
        long id = cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        long banca = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));

        mudarStatus(id, "suspenso").andExpect(status().isOk());
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/produtos?q=tomate", null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Banca não encontrada."));

        mudarStatus(id, "ativo").andExpect(status().isOk());
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isOk());
    }

    @Test
    void mostraBoxSetorEWhatsappDaBancaSoQuandoTem() throws Exception {
        long id = cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        long banca = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));
        buscar("/api/v1/public/bancas/" + banca, null).andExpect(jsonPath("$.whatsappComercial").doesNotExist());

        String diretoria = tokenDiretoria();
        long setor = criarSetor(diretoria, "Verduras", 1);
        vincular(diretoria, criarBox(diretoria, "12", setor), id).andExpect(status().isCreated());
        colocar("/api/v1/feirante/banca", token, json("nome", "Banca da Maria", "whatsappComercial", "11977776666"));

        buscar("/api/v1/public/bancas/" + banca, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.boxes[0].numero").value("12"))
                .andExpect(jsonPath("$.boxes[0].setor").value("Verduras"))
                .andExpect(jsonPath("$.whatsappComercial").value("+5511977776666"));
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.content[0].boxes[0].numero").value("12"));
    }
}
