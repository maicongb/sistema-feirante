package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import org.junit.jupiter.api.Test;

/** Critério 23 da S7 e o lado da Diretoria (25, Q-9): informar marca, mas só a Diretoria dá a baixa. */
class PagamentoInformadoIT extends InadimplenciaBase {

    private static String informar(long id) {
        return "/api/v1/feirante/lancamentos/" + id + "/pagamento-informado";
    }

    @Test
    void marcaSemDarBaixaNemMudarEstado() throws Exception {
        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"whatsappAssociacao\":\"11911112222\"}")
                .andExpect(status().isOk());
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = avulsa(maria, "120", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");

        postar(informar(id), token, "{}").andExpect(status().isOk())
                .andExpect(jsonPath("$.informadoEm").exists())
                .andExpect(jsonPath("$.whatsappAssociacao").value("+5511911112222"))
                .andExpect(jsonPath("$.mensagemSugerida").value(containsString("Maria Silva (box 12)")))
                .andExpect(jsonPath("$.mensagemSugerida").value(containsString("R$ 120,00")));

        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("EM_ABERTO");
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NOT NULL FROM lancamento WHERE id = ?",
                Boolean.class, id)).isTrue();
        assertThat(jdbc.queryForObject("SELECT pago_em IS NULL FROM lancamento WHERE id = ?", Boolean.class, id))
                .isTrue();
        assertThat(statusDe(maria)).isEqualTo("ativo");
    }

    @Test
    void repetirDevolveADataDoPrimeiroInforme() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = avulsa(maria, "10", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");
        postar(informar(id), token, "{}").andExpect(status().isOk());
        Timestamp primeiro = jdbc.queryForObject("SELECT pagamento_informado_em FROM lancamento WHERE id = ?",
                Timestamp.class, id);

        relogio.avancar(java.time.Duration.ofHours(2));
        postar(informar(id), tokenFeirante(TEL, "483915"), "{}").andExpect(status().isOk());

        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em FROM lancamento WHERE id = ?",
                Timestamp.class, id)).isEqualTo(primeiro);
    }

    @Test
    void lancamentoDeOutroFeiranteEIdInexistenteDao404() throws Exception {
        cadastrar("Maria", TEL, "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        long dele = avulsa(jose, "10", hoje().plusDays(3));
        String token = tokenFeirante(TEL, "483915");

        postar(informar(dele), token, "{}").andExpect(status().isNotFound());
        postar(informar(99999), token, "{}").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NULL FROM lancamento WHERE id = ?",
                Boolean.class, dele)).isTrue();
    }

    @Test
    void pagoECanceladoDao409ENadaMuda() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long paga = avulsa(maria, "10", hoje().plusDays(3));
        baixar(paga, hoje().toString(), "PIX").andExpect(status().isOk());
        long cancelada = avulsa(maria, "10", hoje().plusDays(3));
        postar(ADMIN + "/lancamentos/" + cancelada + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        String token = tokenFeirante(TEL, "483915");

        postar(informar(paga), token, "{}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_JA_PAGO"));
        postar(informar(cancelada), token, "{}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_ESTADO_INCOMPATIVEL"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM lancamento WHERE pagamento_informado_em IS NOT NULL",
                Integer.class)).isZero();
    }

    @Test
    void diretoriaFiltraLancamentosEAssociadosPeloInformeMaisAntigoPrimeiro() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        cadastrar("Ana", "11987654323", "483915");
        long deMaria = avulsa(maria, "10", hoje().plusDays(3));
        long deJose = avulsa(jose, "10", hoje().plusDays(1));
        avulsa(maria, "7", hoje().plusDays(9));
        postar(informar(deJose), tokenFeirante("11987654322", "483915"), "{}").andExpect(status().isOk());
        relogio.avancar(java.time.Duration.ofHours(1));
        postar(informar(deMaria), tokenFeirante(TEL, "483915"), "{}").andExpect(status().isOk());

        buscar(ADMIN + "/lancamentos?pagamentoInformado=true", tokenDiretoria())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].id").value(deJose))
                .andExpect(jsonPath("$.content[1].id").value(deMaria))
                .andExpect(jsonPath("$.content[0].pagamentoInformadoEm").exists());
        buscar(ADMIN + "/associados?pagamentoInformado=true", tokenDiretoria())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].pagamentoInformado").value(true));
        buscar(ADMIN + "/associados/" + maria, tokenDiretoria()).andExpect(jsonPath("$.pagamentoInformado")
                .value(true));

        // A baixa tira o lançamento do filtro, mas a data do informe fica no registro (Q-9).
        baixar(deJose, hoje().toString(), "PIX").andExpect(status().isOk());
        buscar(ADMIN + "/lancamentos?pagamentoInformado=true", tokenDiretoria())
                .andExpect(jsonPath("$.totalElements").value(1));
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NOT NULL FROM lancamento WHERE id = ?",
                Boolean.class, deJose)).isTrue();

        // O estorno limpa a marca: "o dinheiro não confere".
        postar(ADMIN + "/lancamentos/" + deJose + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NULL FROM lancamento WHERE id = ?",
                Boolean.class, deJose)).isTrue();
    }
}
