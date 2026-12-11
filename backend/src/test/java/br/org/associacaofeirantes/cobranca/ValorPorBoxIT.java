package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** US-12 (critério 7). */
class ValorPorBoxIT extends CobrancaBase {

    @Test
    void valorIndividualSubstituiOPadraoENuloVoltaAoPadrao() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");

        definirValorDoBox("A1", "150.50");
        gerar(competenciaAtual()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(valorDe(maria)).isEqualByComparingTo("150.50");

        definirValorDoBox("A1", "null");
        jdbc.update("DELETE FROM lancamento");
        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(valorDe(maria)).isEqualByComparingTo("100.00");
    }

    @Test
    void zeroIsentaOBoxENegativoEhRecusado() throws Exception {
        long box = criarBox(tokenDiretoria(), "A1", criarSetor(tokenDiretoria(), "Hortifruti", 0));
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":0}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.valorIndividual").value(0.0));
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":-1}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valorIndividual").value("O valor não pode ser negativo."));
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":1.234}")
                .andExpect(status().isBadRequest());
        colocar(ADMIN + "/boxes/9999/valor", tokenDiretoria(), "{\"valorIndividual\":1}")
                .andExpect(status().isNotFound());
    }

    @Test
    void valeParaBoxSemTitularEAAlteracaoEhAuditada() throws Exception {
        long box = criarBox(tokenDiretoria(), "A1", criarSetor(tokenDiretoria(), "Hortifruti", 0));
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":80}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.titular").doesNotExist());
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":80}")
                .andExpect(status().isOk());
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenDiretoria(), "{\"valorIndividual\":null}")
                .andExpect(status().isOk());
        // repetir o mesmo valor não gera auditoria nova
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'BOX_VALOR_ALTERADO'",
                Long.class)).isEqualTo(2);
        buscar(ADMIN + "/boxes", tokenDiretoria()).andExpect(jsonPath("$[0].valorIndividual").doesNotExist());
    }

    @Test
    void feiranteNaoAltera() throws Exception {
        long box = criarBox(tokenDiretoria(), "A1", criarSetor(tokenDiretoria(), "Hortifruti", 0));
        cadastrar("Maria", "11987654321", "483915");
        colocar(ADMIN + "/boxes/" + box + "/valor", tokenFeirante("11987654321", "483915"),
                "{\"valorIndividual\":1}").andExpect(status().isForbidden());
    }

    private BigDecimal valorDe(long associado) {
        return jdbc.queryForObject("SELECT valor FROM lancamento WHERE associado_id = ?", BigDecimal.class,
                associado);
    }
}
