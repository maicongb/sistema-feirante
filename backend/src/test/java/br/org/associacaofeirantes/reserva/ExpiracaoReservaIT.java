package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** US-33: ao fechar a feira, pendente expira e confirmada não retirada se encerra; a consulta já se defende. */
class ExpiracaoReservaIT extends IntegracaoBase {

    private static final String BASE = "/api/v1/feirante/reservas";
    /** A feira fecha às 23:59 do dia da reserva; 25 horas depois ela já fechou, qualquer que seja a hora do teste. */
    private static final Duration DEPOIS_DO_FECHAMENTO = Duration.ofHours(25);

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private long novaReserva(long[] ids, String telefone) throws Exception {
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva(telefone, ids[1]))
                .andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT max(id) FROM reserva", Long.class);
    }

    private String estado(long id) {
        return jdbc.queryForObject("SELECT estado FROM reserva WHERE id = ?", String.class, id);
    }

    @Test
    void expiraPendenteEEncerraConfirmadaSoDepoisDoFechamento() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long pendente = novaReserva(ids, "11977770001");
        long confirmada = novaReserva(ids, "11977770002");
        long recusada = novaReserva(ids, "11977770003");
        long concluida = novaReserva(ids, "11977770004");
        postar(BASE + "/" + confirmada + "/confirmacao", token, "").andExpect(status().isOk());
        postar(BASE + "/" + recusada + "/recusa", token, "").andExpect(status().isOk());
        postar(BASE + "/" + concluida + "/confirmacao", token, "").andExpect(status().isOk());
        postar(BASE + "/" + concluida + "/conclusao", token, "").andExpect(status().isOk());

        assertThat(ciclo.expirar()).isEqualTo(new CicloDeVidaDaReserva.Expiracao(0, 0));
        assertThat(estado(pendente)).isEqualTo("PENDENTE");

        relogio.avancar(DEPOIS_DO_FECHAMENTO);
        assertThat(ciclo.expirar()).isEqualTo(new CicloDeVidaDaReserva.Expiracao(1, 1));
        assertThat(estado(pendente)).isEqualTo("EXPIRADA");
        assertThat(estado(confirmada)).isEqualTo("ENCERRADA");
        assertThat(estado(recusada)).isEqualTo("RECUSADA");
        assertThat(estado(concluida)).isEqualTo("CONCLUIDA");
    }

    @Test
    void repetirAExpiracaoNaoAlteraNada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long pendente = novaReserva(ids, "11977770001");
        relogio.avancar(DEPOIS_DO_FECHAMENTO);
        ciclo.expirar();
        var antes = jdbc.queryForMap("SELECT estado, atualizado_em, respondido_em FROM reserva WHERE id = ?", pendente);

        assertThat(ciclo.expirar()).isEqualTo(new CicloDeVidaDaReserva.Expiracao(0, 0));
        assertThat(jdbc.queryForMap("SELECT estado, atualizado_em, respondido_em FROM reserva WHERE id = ?", pendente))
                .isEqualTo(antes);
    }

    @Test
    void naoMexeNosDadosDoCliente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long id = novaReserva(ids, "11977770001");
        relogio.avancar(DEPOIS_DO_FECHAMENTO);
        ciclo.expirar();
        var linha = jdbc.queryForMap("SELECT cliente_nome, cliente_telefone, observacao, anonimizado_em, respondido_em"
                + " FROM reserva WHERE id = ?", id);
        assertThat(linha.get("cliente_nome")).isEqualTo("Joana Souza");
        assertThat(linha.get("cliente_telefone")).isEqualTo("+5511977770001");
        assertThat(linha.get("anonimizado_em")).isNull();
        assertThat(linha.get("respondido_em")).isNull();
    }

    @Test
    void feiranteNaoRespondeReservaVencidaNemAntesNemDepoisDaRotina() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long pendente = novaReserva(ids, "11977770001");
        long confirmada = novaReserva(ids, "11977770002");
        postar(BASE + "/" + confirmada + "/confirmacao", token, "").andExpect(status().isOk());
        relogio.avancar(DEPOIS_DO_FECHAMENTO);

        // Antes da rotina: a consulta já se defende (Q-3).
        for (String acao : new String[] {"confirmacao", "recusa"}) {
            postar(BASE + "/" + pendente + "/" + acao, token, "").andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"))
                    .andExpect(jsonPath("$.detail").value("Esta reserva expirou."));
        }
        postar(BASE + "/" + confirmada + "/conclusao", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_ENCERRADA"))
                .andExpect(jsonPath("$.detail").value("Esta reserva foi encerrada ao fim da feira."));
        assertThat(estado(pendente)).isEqualTo("PENDENTE");
        assertThat(estado(confirmada)).isEqualTo("CONFIRMADA");

        // Depois da rotina: a resposta é a mesma.
        ciclo.expirar();
        for (String acao : new String[] {"confirmacao", "recusa"}) {
            postar(BASE + "/" + pendente + "/" + acao, token, "").andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"));
        }
        for (String acao : new String[] {"confirmacao", "conclusao"}) {
            postar(BASE + "/" + confirmada + "/" + acao, token, "").andExpect(status().isConflict())
                    .andExpect(jsonPath("$.codigo").value("RESERVA_ENCERRADA"));
        }
        buscar(BASE + "/" + pendente, token).andExpect(jsonPath("$.estado").value("EXPIRADA"));
        buscar(BASE + "/" + confirmada, token).andExpect(jsonPath("$.estado").value("ENCERRADA"));
    }

    @Test
    void reservaConcluidaContinuaConcluidaDepoisDoFechamento() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids, "11977770001");
        postar(BASE + "/" + id + "/confirmacao", token, "").andExpect(status().isOk());
        postar(BASE + "/" + id + "/conclusao", token, "").andExpect(status().isOk());
        relogio.avancar(DEPOIS_DO_FECHAMENTO);
        ciclo.expirar();
        postar(BASE + "/" + id + "/conclusao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CONCLUIDA"));
    }

    @Test
    void rotinaEFeiranteAoMesmoTempoTerminamEmEstadoCoerente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids, "11977770001");
        relogio.avancar(DEPOIS_DO_FECHAMENTO);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Callable<Integer> confirmar = () -> postar(BASE + "/" + id + "/confirmacao", token, "")
                    .andReturn().getResponse().getStatus();
            Callable<Integer> expirar = () -> ciclo.expirar().expiradas();
            Future<Integer> resposta = pool.submit(confirmar);
            Future<Integer> rotina = pool.submit(expirar);
            // Com o relógio depois do fechamento, não existe ordem em que a confirmação vença.
            assertThat(resposta.get()).isEqualTo(409);
            assertThat(rotina.get()).isBetween(0, 1);
        } finally {
            pool.shutdownNow();
        }
        ciclo.expirar();
        assertThat(estado(id)).isEqualTo("EXPIRADA");
    }
}
