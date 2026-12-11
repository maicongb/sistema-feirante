package br.org.associacaofeirantes.comunicado;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** Critérios 2, 6 e 8 da S8: a leitura pública mostra só avisos PUBLICO vigentes. */
class ComunicadosPublicosIT extends ComunicadoBase {

    @Test
    void soPublicoVigenteSemLogin() throws Exception {
        long recente = publicar("Aviso recente", "PUBLICO");
        publicar("Só para associados", "INTERNO");
        long retirado = publicar("Aviso retirado", "PUBLICO");
        retirar(retirado).andExpect(status().isNoContent());
        publicar("Vence hoje", "PUBLICO", hoje());
        long antigo = publicar("Aviso antigo", "PUBLICO");
        jdbc.update("UPDATE comunicado SET publicado_em = publicado_em - interval '1 day' WHERE id = ?", antigo);

        buscar(PUBLICO, null).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("Só para associados"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("Aviso retirado"))))
                .andExpect(jsonPath("$[2].id").value(antigo))
                .andExpect(jsonPath("$[0].visibilidade").doesNotExist())
                .andExpect(jsonPath("$[0].autor").doesNotExist())
                .andExpect(jsonPath("$[0].autorUsuarioId").doesNotExist())
                .andExpect(jsonPath("$[0].leituras").doesNotExist())
                .andExpect(jsonPath("$[0].lido").doesNotExist());
        // Dois dias depois, só os sem validade seguem (o que vence hoje já passou).
        relogio.avancar(Duration.ofDays(1));
        buscar(PUBLICO, null).andExpect(jsonPath("$.length()").value(2))
                .andExpect(content().string(org.hamcrest.Matchers.not(containsString("Vence hoje"))))
                .andExpect(jsonPath("$[?(@.id == " + recente + ")]").exists());
    }

    @Test
    void noMaximoVinteMaisRecentes() throws Exception {
        for (int i = 0; i < 25; i++) {
            jdbc.update("INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, autor_usuario_id)"
                    + " SELECT ?, 'x', 'PUBLICO', now() - make_interval(secs => ?), id FROM usuario"
                    + " WHERE perfil = 'DIRETORIA'", "Aviso " + i, i);
        }
        buscar(PUBLICO, null).andExpect(jsonPath("$.length()").value(20))
                .andExpect(jsonPath("$[0].titulo").value("Aviso 0"))
                .andExpect(jsonPath("$[19].titulo").value("Aviso 19"));
    }

    @Test
    void etagECacheDePublicoComUmMinuto() throws Exception {
        publicar("Aviso", "PUBLICO");
        String etag = mvc.perform(get(PUBLICO)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("max-age=60")))
                .andExpect(header().exists("ETag")).andReturn().getResponse().getHeader("ETag");
        mvc.perform(get(PUBLICO).header("If-None-Match", etag)).andExpect(status().isNotModified());
    }
}
