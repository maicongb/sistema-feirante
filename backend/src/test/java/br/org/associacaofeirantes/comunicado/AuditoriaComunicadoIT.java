package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Critério 7 da S8: publicar, editar e retirar deixam uma linha cada, sem título nem texto no detalhe. */
class AuditoriaComunicadoIT extends ComunicadoBase {

    @Test
    void umaLinhaPorAcaoSemConteudoNoDetalhe() throws Exception {
        cadastrar("Maria", TEL, "483915");
        long id = publicar("Título secreto da reunião", "INTERNO");
        colocar(ADMIN + "/" + id, tokenDiretoria(), corpo("Outro título sigiloso", "Outro texto sigiloso", "PUBLICO", null))
                .andExpect(status().isOk());
        retirar(id).andExpect(status().isNoContent());
        retirar(id).andExpect(status().isNoContent());
        postar(FEIRANTE + "/" + id + "/leitura", tokenFeirante(TEL, "483915"), "").andExpect(status().isNotFound());

        List<Map<String, Object>> linhas = jdbc.queryForList(
                "SELECT acao, usuario_id, entidade_id, detalhe::text AS detalhe, criado_em FROM auditoria"
                        + " WHERE entidade = 'comunicado' ORDER BY id");
        assertThat(linhas).extracting(l -> l.get("acao")).containsExactly("COMUNICADO_PUBLICADO",
                "COMUNICADO_EDITADO", "COMUNICADO_RETIRADO");
        long diretoria = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
        assertThat(linhas).allSatisfy(l -> {
            assertThat(((Number) l.get("usuario_id")).longValue()).isEqualTo(diretoria);
            assertThat(((Number) l.get("entidade_id")).longValue()).isEqualTo(id);
            assertThat(l.get("criado_em")).isNotNull();
            assertThat((String) l.get("detalhe")).doesNotContain("segredo", "sigiloso", "reunião", "texto", "Texto");
        });
    }

    @Test
    void validacaoRecusadaNaoAudita() throws Exception {
        tentarPublicar("", "x", "INTERNO", null).andExpect(status().isBadRequest());
        assertThat(contar("auditoria") - jdbc.queryForObject(
                "SELECT count(*) FROM auditoria WHERE entidade <> 'comunicado'", Long.class)).isZero();
    }
}
