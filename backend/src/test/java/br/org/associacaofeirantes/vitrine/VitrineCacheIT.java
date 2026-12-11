package br.org.associacaofeirantes.vitrine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** Arquitetura 5.2: leituras públicas com ETag e cache curto; erros e a checagem de conexão sem cache. */
class VitrineCacheIT extends IntegracaoBase {

    @Test
    void segundaLeituraIgualDevolve304() throws Exception {
        String etag = buscar("/api/v1/public/categorias", null).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "public, max-age=60"))
                .andReturn().getResponse().getHeader("ETag");
        assertThat(etag).isNotBlank();
        mvc.perform(get("/api/v1/public/categorias").header("If-None-Match", etag))
                .andExpect(status().isNotModified());

        postar("/api/v1/admin/categorias", tokenDiretoria(), json("nome", "Artesanato"));
        mvc.perform(get("/api/v1/public/categorias").header("If-None-Match", etag)).andExpect(status().isOk());
    }

    @Test
    void feiraTambemTemCacheCurto() throws Exception {
        buscar("/api/v1/public/feira", null).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "public, max-age=60"))
                .andExpect(header().exists("ETag"));
    }

    @Test
    void erroNaoFicaEmCache() throws Exception {
        buscar("/api/v1/public/bancas/999", null).andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().doesNotExist("ETag"));
    }

    @Test
    void saudeSemCorpoESemCache() throws Exception {
        buscar("/api/v1/public/saude", null).andExpect(status().isNoContent())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().doesNotExist("ETag"));
    }

    @Test
    void rotasDoFeiranteNaoGanhamCachePublico() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String cache = buscar("/api/v1/feirante/banca", tokenFeirante("11987654321", "483915"))
                .andReturn().getResponse().getHeader("Cache-Control");
        assertThat(cache).doesNotContain("public");
    }
}
