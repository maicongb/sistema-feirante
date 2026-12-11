package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/** US-15 parcial (critérios 20 a 23 da S6). */
class BaixaEstornoIT extends CobrancaBase {

    private static final String URL = ADMIN + "/lancamentos/";

    private long umaTaxa() throws Exception {
        return avulsa(cadastrar("Maria", "11987654321", "483915"), "50", hoje().minusDays(2));
    }

    private long idDoAutor() {
        return jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);
    }

    @Test
    void baixaGravaDataFormaObservacaoEAutorDoToken() throws Exception {
        long id = umaTaxa();
        baixar(id, hoje().minusDays(1).toString(), "PIX").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGO")).andExpect(jsonPath("$.vencido").value(false))
                .andExpect(jsonPath("$.pagoEm").value(hoje().minusDays(1).toString()))
                .andExpect(jsonPath("$.forma").value("PIX"))
                .andExpect(jsonPath("$.observacao").value("Recibo 12"))
                .andExpect(jsonPath("$.baixaUsuarioId").value(idDoAutor()));
        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("PAGO");
    }

    @Test
    void baixaRecusaDataFuturaFormaInvalidaEObservacaoLonga() throws Exception {
        long id = umaTaxa();
        baixar(id, hoje().plusDays(1).toString(), "PIX").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.dataPagamento").exists());
        baixar(id, hoje().toString(), "CHEQUE").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.forma").exists());
        postar(URL + id + "/baixa", tokenDiretoria(), "{\"dataPagamento\":\"" + hoje() + "\",\"forma\":\"PIX\","
                + "\"observacao\":\"" + "x".repeat(301) + "\"}").andExpect(status().isBadRequest());
        postar(URL + id + "/baixa", tokenDiretoria(), "{\"forma\":\"PIX\"}").andExpect(status().isBadRequest());
        for (String forma : new String[] {"DINHEIRO", "BOLETO", "OUTRO"}) {
            long outro = avulsa(Long.parseLong(jdbc.queryForObject("SELECT id FROM associado", String.class)),
                    "5", hoje());
            baixar(outro, hoje().toString(), forma).andExpect(status().isOk());
        }
        baixar(9999, hoje().toString(), "PIX").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("EM_ABERTO");
    }

    @Test
    void baixarDuasVezesDa409ENadaMuda() throws Exception {
        long id = umaTaxa();
        baixar(id, hoje().minusDays(1).toString(), "PIX").andExpect(status().isOk());
        baixar(id, hoje().toString(), "DINHEIRO").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_JA_PAGO"));
        assertThat(jdbc.queryForObject("SELECT forma_pagamento FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("PIX");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'BAIXA_REGISTRADA'",
                Long.class)).isEqualTo(1);
    }

    @Test
    void estornoVoltaAEmAbertoLimpaABaixaEFicaNaAuditoria() throws Exception {
        long id = umaTaxa();
        baixar(id, hoje().minusDays(1).toString(), "BOLETO").andExpect(status().isOk());

        postar(URL + id + "/estorno", tokenDiretoria(), "{\"motivo\":\"Pagamento devolvido\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EM_ABERTO"))
                .andExpect(jsonPath("$.vencido").value(true)).andExpect(jsonPath("$.pagoEm").doesNotExist())
                .andExpect(jsonPath("$.forma").doesNotExist()).andExpect(jsonPath("$.observacao").doesNotExist());
        var linha = jdbc.queryForMap("SELECT pago_em, forma_pagamento, baixa_usuario_id FROM lancamento WHERE id = ?",
                id);
        assertThat(linha.values()).containsOnlyNulls();
        String detalhe = jdbc.queryForObject("SELECT detalhe::text FROM auditoria WHERE acao = 'BAIXA_ESTORNADA'",
                String.class);
        assertThat(detalhe).contains("BOLETO", hoje().minusDays(1).toString(), "Pagamento devolvido");

        postar(URL + id + "/estorno", tokenDiretoria(), "{}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_ESTADO_INCOMPATIVEL"));
        // e pode receber baixa de novo
        baixar(id, hoje().toString(), "PIX").andExpect(status().isOk());
    }

    @Test
    void cancelarAbertoEhAuditadoEPagoOuCanceladoDa409() throws Exception {
        long aberto = umaTaxa();
        long assoc = Long.parseLong(jdbc.queryForObject("SELECT id FROM associado", String.class));
        long pago = avulsa(assoc, "7", hoje());
        baixar(pago, hoje().toString(), "PIX").andExpect(status().isOk());

        postar(URL + aberto + "/cancelamento", tokenDiretoria(), "{\"motivo\":\"Lançada por engano\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("CANCELADO"))
                .andExpect(jsonPath("$.vencido").value(false));
        postar(URL + aberto + "/cancelamento", tokenDiretoria(), null == null ? "{}" : "")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_ESTADO_INCOMPATIVEL"));
        postar(URL + pago + "/cancelamento", tokenDiretoria(), "{}").andExpect(status().isConflict());
        baixar(aberto, hoje().toString(), "PIX").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_ESTADO_INCOMPATIVEL"));
        postar(URL + aberto + "/estorno", tokenDiretoria(), "{}").andExpect(status().isConflict());
        postar(URL + 9999 + "/cancelamento", tokenDiretoria(), "{}").andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'LANCAMENTO_CANCELADO'",
                Long.class)).isEqualTo(1);
    }

    @Test
    void estornoECancelamentoAceitamCorpoVazio() throws Exception {
        long id = umaTaxa();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(URL + id
                + "/cancelamento").header("Authorization", "Bearer " + tokenDiretoria()))
                .andExpect(status().isOk());
    }

    /** Critério 23: duas baixas ao mesmo tempo terminam em uma baixa e um 409. */
    @Test
    void duasBaixasSimultaneasResultamEmUmaBaixaEUm409() throws Exception {
        long id = umaTaxa();
        String token = tokenDiretoria();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Integer>> futuros = new ArrayList<>();
        for (String forma : new String[] {"PIX", "DINHEIRO"}) {
            futuros.add(pool.submit(() -> {
                largada.await();
                return postar(URL + id + "/baixa", token, "{\"dataPagamento\":\"" + LocalDate.now(FUSO)
                        + "\",\"forma\":\"" + forma + "\"}").andReturn().getResponse().getStatus();
            }));
        }
        largada.countDown();
        List<Integer> codigos = new ArrayList<>();
        for (Future<Integer> f : futuros) {
            codigos.add(f.get());
        }
        pool.shutdown();
        assertThat(codigos).containsExactlyInAnyOrder(200, 409);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'BAIXA_REGISTRADA'",
                Long.class)).isEqualTo(1);
    }
}
