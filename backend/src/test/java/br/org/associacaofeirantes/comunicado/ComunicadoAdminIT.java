package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** Critérios 3 a 6 da S8: a Diretoria publica, lista, edita e retira. */
class ComunicadoAdminIT extends ComunicadoBase {

    @Test
    void publicaGravandoRelogioEAutorDoToken() throws Exception {
        tentarPublicar("Feira fechada no feriado", "Não abriremos dia 25.", "INTERNO", null)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.titulo").value("Feira fechada no feriado"))
                .andExpect(jsonPath("$.visibilidade").value("INTERNO"))
                .andExpect(jsonPath("$.situacao").value("VIGENTE"))
                .andExpect(jsonPath("$.validoAte").doesNotExist())
                .andExpect(jsonPath("$.leituras").value(0));
        long diretoria = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        assertThat(jdbc.queryForObject("SELECT autor_usuario_id FROM comunicado", Long.class)).isEqualTo(diretoria);
        assertThat(jdbc.queryForObject("SELECT publicado_em <= now() AND publicado_em > now() - interval '1 minute'"
                + " FROM comunicado", Boolean.class)).isTrue();
    }

    @Test
    void validacoes() throws Exception {
        tentarPublicar("   ", "texto", "INTERNO", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                .andExpect(jsonPath("$.campos.titulo").value("Escreva um título."));
        tentarPublicar("a".repeat(121), "texto", "INTERNO", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.titulo").value("O título passa de 120 letras."));
        tentarPublicar("a".repeat(120), "texto", "INTERNO", null).andExpect(status().isCreated());
        tentarPublicar("Título", "", "INTERNO", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.texto").value("Escreva o texto."));
        tentarPublicar("Título", "a".repeat(2001), "INTERNO", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.texto").value("O texto passa de 2000 letras."));
        tentarPublicar("Título", "a".repeat(2000), "INTERNO", null).andExpect(status().isCreated());
        tentarPublicar("Título", "texto", "TODOS", null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.visibilidade").value("Escolha quem pode ler."));
        tentarPublicar("Título", "texto", "INTERNO", hoje().minusDays(1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.validoAte").value("A data de validade já passou."));
        // Hoje vale: o comunicado fica vigente até o fim de hoje.
        tentarPublicar("Título de hoje", "texto", "PUBLICO", hoje()).andExpect(status().isCreated())
                .andExpect(jsonPath("$.validoAte").value(hoje().toString()))
                .andExpect(jsonPath("$.situacao").value("VIGENTE"));
        assertThat(contar("comunicado")).isEqualTo(3);
    }

    @Test
    void soADiretoriaAcessa() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String feirante = tokenFeirante(TEL, "483915");
        postar(ADMIN, feirante, corpo("x", "y", "INTERNO", null)).andExpect(status().isForbidden());
        buscar(ADMIN, feirante).andExpect(status().isForbidden());
        postar(ADMIN, null, corpo("x", "y", "INTERNO", null)).andExpect(status().isUnauthorized());
        buscar(ADMIN, null).andExpect(status().isUnauthorized());
    }

    @Test
    void listaComSituacaoFiltroEOrdem() throws Exception {
        long vigente = publicar("Vigente", "INTERNO");
        long venceHoje = publicar("Vence hoje", "PUBLICO", hoje());
        long retirado = publicar("Retirado", "INTERNO");
        retirar(retirado).andExpect(status().isNoContent());
        relogio.avancar(Duration.ofDays(1));

        buscar(ADMIN, tokenDiretoria()).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].id").value(retirado))
                .andExpect(jsonPath("$.content[0].situacao").value("RETIRADO"))
                .andExpect(jsonPath("$.content[1].id").value(venceHoje))
                .andExpect(jsonPath("$.content[1].situacao").value("VENCIDO"))
                .andExpect(jsonPath("$.content[2].id").value(vigente))
                .andExpect(jsonPath("$.content[2].situacao").value("VIGENTE"));
        buscar(ADMIN + "?situacao=VIGENTE", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(vigente));
        buscar(ADMIN + "?situacao=VENCIDO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(venceHoje));
        buscar(ADMIN + "?situacao=RETIRADO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(retirado));
        buscar(ADMIN + "?situacao=QUALQUER", tokenDiretoria()).andExpect(status().isBadRequest());
    }

    @Test
    void paginaPadraoVinteEMaximoCinquenta() throws Exception {
        for (int i = 0; i < 55; i++) {
            jdbc.update("INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, autor_usuario_id)"
                    + " SELECT ?, 'x', 'INTERNO', now() - make_interval(secs => ?), id FROM usuario"
                    + " WHERE perfil = 'DIRETORIA'", "Aviso " + i, i);
        }
        String token = tokenDiretoria();
        buscar(ADMIN, token).andExpect(jsonPath("$.size").value(20)).andExpect(jsonPath("$.content.length()").value(20))
                .andExpect(jsonPath("$.totalElements").value(55)).andExpect(jsonPath("$.content[0].titulo")
                        .value("Aviso 0"));
        buscar(ADMIN + "?size=500", token).andExpect(jsonPath("$.size").value(50))
                .andExpect(jsonPath("$.content.length()").value(50));
        buscar(ADMIN + "?size=50&page=1", token).andExpect(jsonPath("$.content.length()").value(5));
    }

    @Test
    void editaSemMexerEmPublicacaoAutorELeituras() throws Exception {
        cadastrar("Maria", TEL, "483915");
        long id = publicar("Original", "INTERNO");
        postar(FEIRANTE + "/" + id + "/leitura", tokenFeirante(TEL, "483915"), "").andExpect(status().isNoContent());
        var antes = jdbc.queryForMap("SELECT publicado_em, autor_usuario_id FROM comunicado WHERE id = ?", id);

        colocar(ADMIN + "/" + id, tokenDiretoria(), corpo("Novo título", "Novo texto", "PUBLICO", hoje().plusDays(3)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.titulo").value("Novo título"))
                .andExpect(jsonPath("$.texto").value("Novo texto")).andExpect(jsonPath("$.visibilidade").value("PUBLICO"))
                .andExpect(jsonPath("$.validoAte").value(hoje().plusDays(3).toString()))
                .andExpect(jsonPath("$.leituras").value(1));

        assertThat(jdbc.queryForMap("SELECT publicado_em, autor_usuario_id FROM comunicado WHERE id = ?", id))
                .isEqualTo(antes);
        assertThat(leiturasNoBanco(id)).isEqualTo(1);
    }

    @Test
    void estenderAValidadeDeUmVencidoOTornaVigenteDeNovo() throws Exception {
        long id = publicar("Vence hoje", "PUBLICO", hoje());
        relogio.avancar(Duration.ofDays(1));
        buscar(ADMIN + "?situacao=VENCIDO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1));
        // A data antiga já passou: manter a mesma data é recusado, estender é aceito.
        colocar(ADMIN + "/" + id, tokenDiretoria(), corpo("Vence hoje", "x", "PUBLICO", hoje()))
                .andExpect(status().isBadRequest());
        colocar(ADMIN + "/" + id, tokenDiretoria(), corpo("Vence hoje", "x", "PUBLICO", hoje().plusDays(5)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("VIGENTE"));
        buscar(PUBLICO, null).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void editarRetiradoEInexistente() throws Exception {
        long id = publicar("Aviso", "INTERNO");
        retirar(id).andExpect(status().isNoContent());
        colocar(ADMIN + "/" + id, tokenDiretoria(), corpo("x", "y", "INTERNO", null))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.codigo").value("COMUNICADO_RETIRADO"));
        colocar(ADMIN + "/999999", tokenDiretoria(), corpo("x", "y", "INTERNO", null))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.codigo").value("COMUNICADO_NAO_ENCONTRADO"));
    }

    @Test
    void retirarVaiNaHoraERepetirEInofensivo() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String feirante = tokenFeirante(TEL, "483915");
        long id = publicar("Aviso", "PUBLICO");
        postar(FEIRANTE + "/" + id + "/leitura", feirante, "").andExpect(status().isNoContent());
        buscar(PUBLICO, null).andExpect(jsonPath("$.length()").value(1));
        buscar(FEIRANTE, feirante).andExpect(jsonPath("$.length()").value(1));

        retirar(id).andExpect(status().isNoContent());
        buscar(PUBLICO, null).andExpect(jsonPath("$.length()").value(0));
        buscar(FEIRANTE, feirante).andExpect(jsonPath("$.length()").value(0));
        retirar(id).andExpect(status().isNoContent());
        retirar(999999).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("COMUNICADO_NAO_ENCONTRADO"));
        assertThat(leiturasNoBanco(id)).isEqualTo(1);
        assertThat(contar("comunicado")).isEqualTo(1);
    }

    @Test
    void mostraLidoPorNDeMAssociados() throws Exception {
        cadastrar("Maria", TEL, "483915");
        cadastrar("João", "11911112222", "483915");
        long id = publicar("Aviso", "INTERNO");
        postar(FEIRANTE + "/" + id + "/leitura", tokenFeirante(TEL, "483915"), "").andExpect(status().isNoContent());
        buscar(ADMIN, tokenDiretoria()).andExpect(jsonPath("$.content[0].leituras").value(1))
                .andExpect(jsonPath("$.content[0].totalAssociados").value(2));
    }
}
