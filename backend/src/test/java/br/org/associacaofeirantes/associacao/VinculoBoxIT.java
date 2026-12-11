package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** US-09, US-06 completa e prontos 2 e 3 da S2 (RN-BOX-02, RN-BOX-03, RN-ASS-09). */
class VinculoBoxIT extends IntegracaoBase {

    @Test
    void associadoComDoisBoxesVeOsDoisNaCarteirinhaComNumeroESetor() throws Exception {
        String token = tokenDiretoria();
        long laticinios = criarSetor(token, "Laticínios", 2);
        long hortifruti = criarSetor(token, "Hortifruti", 1);
        long b20 = criarBox(token, "20", laticinios);
        long b07 = criarBox(token, "07", hortifruti);
        long maria = cadastrar("Maria", "11987654321", "483915");

        vincular(token, b20, maria).andExpect(status().isCreated())
                .andExpect(jsonPath("$.titular.nome").value("Maria"));
        vincular(token, b07, maria).andExpect(status().isCreated());

        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654321", "483915"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.boxes", hasSize(2)))
                .andExpect(jsonPath("$.boxes[0].numero").value("07"))
                .andExpect(jsonPath("$.boxes[0].setor").value("Hortifruti"))
                .andExpect(jsonPath("$.boxes[1].numero").value("20"))
                .andExpect(jsonPath("$.boxes[1].setor").value("Laticínios"));
        buscar("/api/v1/admin/associados/" + maria, token)
                .andExpect(jsonPath("$.boxes", hasSize(2)))
                .andExpect(jsonPath("$.boxes[0].id").value(b07))
                .andExpect(jsonPath("$.boxes[0].desde").value(LocalDate.now(ZoneId.of("America/Sao_Paulo"))
                        .toString()));
    }

    @Test
    void boxJaVinculadoDaConflitoEOrientaDesvincular() throws Exception {
        String token = tokenDiretoria();
        long box = criarBox(token, "A-01", criarSetor(token, "Hortifruti", 0));
        long maria = cadastrar("Maria", "11987654321", "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        vincular(token, box, maria).andExpect(status().isCreated());

        vincular(token, box, jose)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BOX_JA_VINCULADO"))
                .andExpect(jsonPath("$.detail").value(containsString("Maria")))
                .andExpect(jsonPath("$.detail").value(containsString("Desvincule")));
        vincular(token, box, maria).andExpect(status().isConflict());
        assertThat(contar("box_vinculo")).isEqualTo(1);
    }

    @Test
    void desvincularPreservaOHistoricoEPermiteVincularDeNovo() throws Exception {
        String token = tokenDiretoria();
        long box = criarBox(token, "A-01", criarSetor(token, "Hortifruti", 0));
        long maria = cadastrar("Maria", "11987654321", "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        vincular(token, box, maria).andExpect(status().isCreated());

        apagar("/api/v1/admin/boxes/" + box + "/vinculo", token).andExpect(status().isNoContent());
        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654321", "483915"))
                .andExpect(jsonPath("$.boxes").isEmpty());

        vincular(token, box, jose).andExpect(status().isCreated());
        assertThat(contar("box_vinculo")).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT fim FROM box_vinculo WHERE associado_id = ?", LocalDate.class, maria))
                .isEqualTo(LocalDate.now(ZoneId.of("America/Sao_Paulo")));
        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654322", "483915"))
                .andExpect(jsonPath("$.boxes[0].numero").value("A-01"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao IN ('BOX_VINCULADO',"
                + " 'BOX_DESVINCULADO')", Long.class)).isEqualTo(3);
    }

    @Test
    void desvincularBoxLivreOuInexistenteDa404() throws Exception {
        String token = tokenDiretoria();
        long box = criarBox(token, "A-01", criarSetor(token, "Hortifruti", 0));
        apagar("/api/v1/admin/boxes/" + box + "/vinculo", token).andExpect(status().isNotFound());
        apagar("/api/v1/admin/boxes/999/vinculo", token).andExpect(status().isNotFound());
        vincular(token, 999, 1).andExpect(status().isNotFound());
        vincular(token, box, 999).andExpect(status().isNotFound());
        postar("/api/v1/admin/boxes/" + box + "/vinculo", token, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.associadoId").value("Escolha o associado."));
    }

    @Test
    void feiranteNaoVincula() throws Exception {
        String token = tokenDiretoria();
        long box = criarBox(token, "A-01", criarSetor(token, "Hortifruti", 0));
        long maria = cadastrar("Maria", "11987654321", "483915");
        vincular(tokenFeirante("11987654321", "483915"), box, maria).andExpect(status().isForbidden());
    }
}
