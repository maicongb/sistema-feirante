package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultHandlers.print;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** Critérios 4, 20, 21 e 22 da S7: o feirante vê a própria situação, lançamentos e a chave Pix. */
class SituacaoFeiranteIT extends InadimplenciaBase {

    private static final String BASE = "/api/v1/feirante";

    @Test
    void situacaoDoAtivoSemDivida() throws Exception {
        cadastrar("Maria", TEL, "483915");
        buscar(BASE + "/situacao", tokenFeirante(TEL, "483915")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.inadimplenteDesde").doesNotExist())
                .andExpect(jsonPath("$.diasToleranciaRestantes").doesNotExist())
                .andExpect(jsonPath("$.visivelNaVitrine").value(true))
                .andExpect(jsonPath("$.totalEmAberto").value(0))
                .andExpect(jsonPath("$.totalVencido").value(0));
    }

    @Test
    void situacaoDoInadimplenteTrazDiasRestantesEHojeDaFeira() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        avulsa(maria, "30", hoje().minusDays(1));
        avulsa(maria, "20", hoje().plusDays(5));
        String token = tokenFeirante(TEL, "483915");

        buscar(BASE + "/situacao", token).andExpect(jsonPath("$.status").value("inadimplente"))
                .andExpect(jsonPath("$.inadimplenteDesde").value(hoje().minusDays(1).toString()))
                .andExpect(jsonPath("$.diasToleranciaRestantes").value(14))
                .andExpect(jsonPath("$.visivelNaVitrine").value(true))
                .andExpect(jsonPath("$.totalEmAberto").value(50))
                .andExpect(jsonPath("$.totalVencido").value(30));

        relogio.avancar(Duration.ofDays(14));
        // Só o tempo passou: o estado gravado não muda na leitura (a GET não tem efeito colateral).
        String novo = tokenFeirante(TEL, "483915");
        buscar(BASE + "/situacao", novo).andExpect(jsonPath("$.diasToleranciaRestantes").value(0));
    }

    @Test
    void suspensoTambemVeASituacao() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        String token = tokenFeirante(TEL, "483915");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        buscar(BASE + "/situacao", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("suspenso"))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false));
    }

    @Test
    void lancamentosSaoSoDoProprioAssociadoEmAbertoPrimeiroSemDadosDaDiretoria() throws Exception {
        long maria = associadoComBoxes("Maria Silva", TEL, "12");
        long jose = cadastrar("José", "11987654322", "483915");
        avulsa(jose, "99", hoje().minusDays(3));
        long paga = avulsa(maria, "10", hoje().minusDays(40));
        baixar(paga, hoje().toString(), "PIX").andExpect(status().isOk());
        long aberta = avulsa(maria, "20", hoje().minusDays(2));
        avulsa(maria, "30", hoje().plusDays(9));
        long cancelada = avulsa(maria, "5", hoje().minusDays(30));
        postar(ADMIN + "/lancamentos/" + cancelada + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        // Pago há mais de 12 meses não aparece.
        long velho = lancamentoSemGatilho(maria, hoje().minusMonths(14));
        jdbc.update("UPDATE lancamento SET estado = 'PAGO', pago_em = ?, forma_pagamento = 'PIX', baixa_usuario_id = 1"
                + " WHERE id = ?", java.sql.Date.valueOf(hoje().minusMonths(14)), velho);

        buscar(BASE + "/lancamentos", tokenFeirante(TEL, "483915")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].id").value(aberta))
                .andExpect(jsonPath("$[0].estado").value("EM_ABERTO"))
                .andExpect(jsonPath("$[0].vencido").value(true))
                .andExpect(jsonPath("$[0].mensagemSugerida").value(containsString("Maria Silva (box 12)")))
                .andExpect(jsonPath("$[1].vencido").value(false))
                .andExpect(jsonPath("$[2].estado").value("CANCELADO"))
                .andExpect(jsonPath("$[2].mensagemSugerida").doesNotExist())
                .andExpect(jsonPath("$[3].estado").value("PAGO"))
                .andExpect(jsonPath("$[3].observacao").doesNotExist())
                .andExpect(jsonPath("$[3].baixaUsuarioId").doesNotExist());
    }

    @Test
    void pagamentoTrazChaveEWhatsappENuloQuandoNaoConfigurado() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String token = tokenFeirante(TEL, "483915");
        buscar(BASE + "/pagamento", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.chavePix").doesNotExist())
                .andExpect(jsonPath("$.whatsappAssociacao").doesNotExist());

        colocar(ADMIN + "/configuracao", tokenDiretoria(),
                "{\"senhaAtual\":\"senha-de-teste-1234\",\"chavePix\":\"associacao@pix.org\",\"whatsappAssociacao\":\"11911112222\"}")
                .andExpect(status().isOk());

        buscar(BASE + "/pagamento", token).andExpect(jsonPath("$.chavePix").value("associacao@pix.org"))
                .andExpect(jsonPath("$.whatsappAssociacao").value("+5511911112222"))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void visitanteEDiretoriaNaoAcessam() throws Exception {
        buscar(BASE + "/pagamento", null).andExpect(status().isUnauthorized());
        buscar(BASE + "/situacao", null).andExpect(status().isUnauthorized());
        buscar(BASE + "/pagamento", tokenDiretoria()).andExpect(status().isForbidden());
        buscar(BASE + "/lancamentos", tokenDiretoria()).andExpect(status().isForbidden());
    }

    /** SEG-02: a chave nova vai para a auditoria (ela já aparece para todo feirante), a senha nunca. */
    @Test
    void aChavePixVaiParaAAuditoriaSemASenha() throws Exception {
        colocar(ADMIN + "/configuracao", tokenDiretoria(),
                "{\"senhaAtual\":\"senha-de-teste-1234\",\"chavePix\":\"associacao-12345@pix.org\"}")
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE detalhe::text LIKE '%associacao-12345%'",
                Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE detalhe::text LIKE '%senha-de-teste%'",
                Integer.class)).isZero();
    }
}
