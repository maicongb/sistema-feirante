package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** Critérios 9 e 10 da S8: o feirante lê a lista e marca como lido. */
class ComunicadosFeiranteIT extends ComunicadoBase {

    private static final String TEL2 = "11911112222";

    @Test
    void listaInternosEPublicosVigentesSemAutorEIndependentePorFeirante() throws Exception {
        cadastrar("Maria", TEL, "483915");
        cadastrar("João", TEL2, "483915");
        long interno = publicar("Interno", "INTERNO");
        long publico = publicar("Público", "PUBLICO");
        long retirado = publicar("Retirado", "INTERNO");
        retirar(retirado);
        String maria = tokenFeirante(TEL, "483915");
        String joao = tokenFeirante(TEL2, "483915");

        postar(FEIRANTE + "/" + interno + "/leitura", maria, "").andExpect(status().isNoContent());

        buscar(FEIRANTE, maria).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$[0].id").value(publico)).andExpect(jsonPath("$[0].lido").value(false))
                .andExpect(jsonPath("$[1].id").value(interno)).andExpect(jsonPath("$[1].lido").value(true))
                .andExpect(jsonPath("$[1].visibilidade").value("INTERNO"))
                .andExpect(jsonPath("$[0].autor").doesNotExist())
                .andExpect(jsonPath("$[0].autorUsuarioId").doesNotExist());
        buscar(FEIRANTE, joao).andExpect(jsonPath("$[1].id").value(interno))
                .andExpect(jsonPath("$[1].lido").value(false));
    }

    @Test
    void funcionaEmQualquerStatusInclusiveSuspenso() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        publicar("Aviso", "INTERNO");
        String token = tokenFeirante(TEL, "483915");
        buscar(FEIRANTE, token).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        jdbc.update("UPDATE associado SET status = 'inadimplente' WHERE id = ?", maria);
        buscar(FEIRANTE, token).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        buscar(FEIRANTE, token).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void soOFeiranteAcessaEComNoMaximoTrinta() throws Exception {
        cadastrar("Maria", TEL, "483915");
        buscar(FEIRANTE, null).andExpect(status().isUnauthorized());
        buscar(FEIRANTE, tokenDiretoria()).andExpect(status().isForbidden());
        postar(FEIRANTE + "/1/leitura", tokenDiretoria(), "").andExpect(status().isForbidden());
        postar(FEIRANTE + "/1/leitura", null, "").andExpect(status().isUnauthorized());
        for (int i = 0; i < 35; i++) {
            jdbc.update("INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, autor_usuario_id)"
                    + " SELECT ?, 'x', 'INTERNO', now() - make_interval(secs => ?), id FROM usuario"
                    + " WHERE perfil = 'DIRETORIA'", "Aviso " + i, i);
        }
        buscar(FEIRANTE, tokenFeirante(TEL, "483915")).andExpect(jsonPath("$.length()").value(30))
                .andExpect(jsonPath("$[0].titulo").value("Aviso 0"));
    }

    @Test
    void lerEIdempotenteEMantemADataDaPrimeiraLeitura() throws Exception {
        cadastrar("Maria", TEL, "483915");
        long id = publicar("Aviso", "PUBLICO");
        String token = tokenFeirante(TEL, "483915");
        postar(FEIRANTE + "/" + id + "/leitura", token, "").andExpect(status().isNoContent());
        Instant primeira = jdbc.queryForObject("SELECT lido_em FROM comunicado_leitura", java.sql.Timestamp.class)
                .toInstant();
        relogio.avancar(Duration.ofHours(2));
        postar(FEIRANTE + "/" + id + "/leitura", token, "").andExpect(status().isNoContent());
        assertThat(leiturasNoBanco(id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT lido_em FROM comunicado_leitura", java.sql.Timestamp.class)
                .toInstant()).isEqualTo(primeira);
    }

    @Test
    void retiradoVencidoEInexistenteDao404() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String token = tokenFeirante(TEL, "483915");
        long retirado = publicar("Retirado", "INTERNO");
        retirar(retirado);
        long vencido = publicar("Vence hoje", "INTERNO", hoje());
        relogio.avancar(Duration.ofDays(1));
        for (long id : new long[] {retirado, vencido, 999999}) {
            postar(FEIRANTE + "/" + id + "/leitura", token, "").andExpect(status().isNotFound())
                    .andExpect(jsonPath("$.codigo").value("COMUNICADO_NAO_ENCONTRADO"));
        }
        assertThat(contar("comunicado_leitura")).isZero();
    }

    @Test
    void suspensoPodeMarcarComoLido() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = publicar("Aviso", "INTERNO");
        String token = tokenFeirante(TEL, "483915");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        postar(FEIRANTE + "/" + id + "/leitura", token, "").andExpect(status().isNoContent());
        assertThat(leiturasNoBanco(id)).isEqualTo(1);
    }
}
