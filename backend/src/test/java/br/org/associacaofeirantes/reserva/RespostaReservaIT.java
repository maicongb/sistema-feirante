package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** US-32 e US-34: o feirante responde só as reservas da própria banca, e repetir a ação não muda nada. */
class RespostaReservaIT extends IntegracaoBase {

    private static final String BASE = "/api/v1/feirante/reservas";

    private long novaReserva(long[] ids) throws Exception {
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977778888", ids[1], ids[2]))
                .andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT max(id) FROM reserva", Long.class);
    }

    @Test
    void listaOrdenadaPorHorarioEFiltraPorEstado() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977778888", ids[1]).replace("09:30", "11:00"));
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11966665555", ids[1]).replace("09:30", "08:00"));
        long confirmada = jdbc.queryForObject("SELECT id FROM reserva WHERE retirada_horario = '11:00'", Long.class);
        postar(BASE + "/" + confirmada + "/confirmacao", token, "").andExpect(status().isOk());

        buscar(BASE, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].retiradaHorario").value("08:00"))
                .andExpect(jsonPath("$[1].retiradaHorario").value("11:00"))
                .andExpect(jsonPath("$[0].clienteNome").value("Joana Souza"))
                .andExpect(jsonPath("$[0].itens[0].nome").value("Tomate"));
        buscar(BASE + "?estado=PENDENTE", token).andExpect(jsonPath("$.length()").value(1));
        buscar(BASE + "?estado=confirmada", token).andExpect(jsonPath("$.length()").value(1));
        buscar(BASE + "?estado=XYZ", token).andExpect(status().isBadRequest());
    }

    @Test
    void confirmarDevolveMensagemEORepeticaoNaoMudaNada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids);
        String url = BASE + "/" + id + "/confirmacao";

        postar(url, token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CONFIRMADA"))
                .andExpect(jsonPath("$.clienteTelefone").value("+5511977778888"))
                .andExpect(jsonPath("$.mensagemSugerida").value(org.hamcrest.Matchers.containsString("foi confirmada")));
        var antes = jdbc.queryForMap("SELECT atualizado_em, respondido_em FROM reserva WHERE id = ?", id);
        postar(url, token, "").andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("CONFIRMADA"));
        assertThat(jdbc.queryForMap("SELECT atualizado_em, respondido_em FROM reserva WHERE id = ?", id))
                .isEqualTo(antes);
        buscar(BASE + "/" + id, token).andExpect(jsonPath("$.mensagemSugerida").exists());
    }

    @Test
    void recusarEConcluirSeguemAMaquinaDeEstados() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long recusada = novaReserva(ids);
        postar(BASE + "/" + recusada + "/recusa", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("RECUSADA"))
                .andExpect(jsonPath("$.mensagemSugerida").value(org.hamcrest.Matchers.containsString("Infelizmente")));
        postar(BASE + "/" + recusada + "/recusa", token, "").andExpect(status().isOk());
        postar(BASE + "/" + recusada + "/confirmacao", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_ESTADO_INCOMPATIVEL"));

        long confirmada = novaReserva(ids);
        postar(BASE + "/" + confirmada + "/conclusao", token, "").andExpect(status().isConflict());
        postar(BASE + "/" + confirmada + "/confirmacao", token, "").andExpect(status().isOk());
        postar(BASE + "/" + confirmada + "/recusa", token, "").andExpect(status().isConflict());
        postar(BASE + "/" + confirmada + "/conclusao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CONCLUIDA"));
        postar(BASE + "/" + confirmada + "/conclusao", token, "").andExpect(status().isOk());
    }

    @Test
    void reservaVencidaDa409ReservaExpirada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids);
        jdbc.update("UPDATE reserva SET fechamento_em = now() - interval '1 minute' WHERE id = ?", id);
        postar(BASE + "/" + id + "/confirmacao", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"));
        postar(BASE + "/" + id + "/recusa", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"));
        assertThat(jdbc.queryForObject("SELECT estado FROM reserva WHERE id = ?", String.class, id))
                .isEqualTo("PENDENTE");
        jdbc.update("UPDATE reserva SET estado = 'EXPIRADA' WHERE id = ?", id);
        postar(BASE + "/" + id + "/confirmacao", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_EXPIRADA"));
    }

    @Test
    void reservaDeOutraBancaResponde404ESemTokenOuComPerfilErrado() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long id = novaReserva(ids);
        cadastrar("Joao", "11911112222", "483915");
        String tokenJoao = tokenFeirante("11911112222", "483915");
        cadastrarProduto(tokenJoao, "Banana", categoria("Hortifrúti"));
        buscar(BASE + "/" + id, tokenJoao).andExpect(status().isNotFound());
        postar(BASE + "/" + id + "/confirmacao", tokenJoao, "").andExpect(status().isNotFound());
        postar(BASE + "/" + id + "/recusa", tokenJoao, "").andExpect(status().isNotFound());
        buscar(BASE, tokenJoao).andExpect(jsonPath("$.length()").value(0));

        buscar(BASE, null).andExpect(status().isUnauthorized());
        buscar(BASE, tokenDiretoria()).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("SELECT estado FROM reserva WHERE id = ?", String.class, id))
                .isEqualTo("PENDENTE");
    }

    @Test
    void feiranteSemBancaVeListaVaziaEReservaInexistente404() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        buscar(BASE, token).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        buscar(BASE + "/1", token).andExpect(status().isNotFound());
    }
}
