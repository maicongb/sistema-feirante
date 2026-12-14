package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** RNF-SEG-07 / RN-MEN-09 (critérios 4 e 26 da S6): autor, data e nada de dado sensível. */
class AuditoriaCobrancaIT extends CobrancaBase {

    private List<Map<String, Object>> auditoria(String acao) {
        return jdbc.queryForList("SELECT entidade, entidade_id, usuario_id, detalhe::text AS detalhe, criado_em"
                + " FROM auditoria WHERE acao = ? ORDER BY id", acao);
    }

    /** SEG-02 (revê a C-12 da F2-S8): Pix, recebedor, cidade e WhatsApp entram com o valor de antes e o de depois. */
    @Test
    void configuracaoAuditaAntesEDepoisInclusivePixEWhatsapp() throws Exception {
        configurar("100.00", 10);
        colocar(ADMIN + "/configuracao", tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":120,"diaVencimento":10,
                 "chavePix":"chave-antiga-123","whatsappAssociacao":"11987654321"}""").andExpect(status().isOk());
        // sem mudança: nada novo
        colocar(ADMIN + "/configuracao", tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":120,"diaVencimento":10,
                 "chavePix":"chave-antiga-123","whatsappAssociacao":"11987654321"}""").andExpect(status().isOk());
        colocar(ADMIN + "/configuracao", tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":120,"diaVencimento":10,
                 "chavePix":"chave-nova-456","whatsappAssociacao":"11987654321"}""").andExpect(status().isOk());

        List<Map<String, Object>> linhas = auditoria("CONFIGURACAO_ALTERADA");
        assertThat(linhas).hasSize(3);
        String detalhe = (String) linhas.get(1).get("detalhe");
        assertThat(detalhe).contains("valorPadraoBox", "100.00", "120.00", "chave-antiga-123", "+5511987654321");
        assertThat((String) linhas.get(2).get("detalhe")).contains("chave-antiga-123", "chave-nova-456")
                .doesNotContain("whatsappAssociacao", "valorPadraoBox");
        assertThat(detalhe).doesNotContain("senha-de-teste-1234");
        assertThat(linhas.get(1).get("usuario_id")).isNotNull();
        assertThat(linhas.get(1).get("criado_em")).isNotNull();
    }

    @Test
    void nomeECidadeDoPixEntramComOValor() throws Exception {
        colocar(ADMIN + "/configuracao", tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":100,"diaVencimento":10,
                 "pixNomeRecebedor":"Recebedor Novo","pixCidade":"Cidade Nova"}""").andExpect(status().isOk());

        List<Map<String, Object>> linhas = auditoria("CONFIGURACAO_ALTERADA");
        assertThat(linhas).hasSize(1);
        assertThat((String) linhas.get(0).get("detalhe")).contains("pixNomeRecebedor", "Recebedor Novo",
                "pixCidade", "Cidade Nova");
    }

    @Test
    void cadaOperacaoFinanceiraGeraUmaLinhaComAutor() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        definirValorDoBox("A1", "90");
        gerar(competenciaAtual()).andExpect(status().isOk());
        long avulsa = avulsa(maria, "10", hoje());
        baixar(avulsa, hoje().toString(), "PIX").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + avulsa + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + avulsa + "/cancelamento", tokenDiretoria(), "{\"motivo\":\"Erro\"}")
                .andExpect(status().isOk());

        assertThat(auditoria("BOX_VALOR_ALTERADO")).hasSize(1);
        assertThat(auditoria("MENSALIDADES_GERADAS")).hasSize(1);
        assertThat((String) auditoria("MENSALIDADES_GERADAS").get(0).get("detalhe")).contains("\"criadas\": 1");
        assertThat(auditoria("LANCAMENTO_CRIADO")).hasSize(1);
        assertThat(auditoria("BAIXA_REGISTRADA")).hasSize(1);
        assertThat(auditoria("BAIXA_ESTORNADA")).hasSize(1);
        assertThat(auditoria("LANCAMENTO_CANCELADO")).hasSize(1);
        for (String acao : List.of("BOX_VALOR_ALTERADO", "MENSALIDADES_GERADAS", "LANCAMENTO_CRIADO",
                "BAIXA_REGISTRADA", "BAIXA_ESTORNADA", "LANCAMENTO_CANCELADO")) {
            assertThat(auditoria(acao).get(0).get("usuario_id")).as(acao).isNotNull();
        }
    }

    /** A observação da baixa é texto livre: fica só no lançamento. */
    @Test
    void observacaoDaBaixaNaoVaiParaAAuditoria() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        long id = avulsa(maria, "10", hoje());
        postar(ADMIN + "/lancamentos/" + id + "/baixa", tokenDiretoria(), "{\"dataPagamento\":\"" + hoje()
                + "\",\"forma\":\"PIX\",\"observacao\":\"Pago por Joaquim Silva\"}").andExpect(status().isOk());
        assertThat((String) auditoria("BAIXA_REGISTRADA").get(0).get("detalhe")).doesNotContain("Joaquim");
    }
}
