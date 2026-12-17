package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import com.jayway.jsonpath.JsonPath;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;

/**
 * US-49 (F2-S9): o cliente acompanha a reserva pelo código. Sem nome nem telefone (pronto 1); a reserva
 * anonimizada, ou com 30 dias, some (pronto 3); nada é gravado ao consultar.
 */
class AcompanhamentoReservaIT extends IntegracaoBase {

    private static final String PUBLICO = "/api/v1/public/reservas/";
    private static final String FEIRANTE = "/api/v1/feirante/reservas/";
    /** A feira fecha às 23:59 do dia da reserva; 25 horas depois ela já fechou. */
    private static final Duration DEPOIS_DO_FECHAMENTO = Duration.ofHours(25);

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private record Criada(long id, String codigo) {
    }

    private Criada novaReserva(long[] ids, String telefone) throws Exception {
        ResultActions r = reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva(telefone, ids[1], ids[2]))
                .andExpect(status().isCreated());
        String codigo = lerCampo(r, "$.codigo");
        long id = jdbc.queryForObject("SELECT id FROM reserva WHERE codigo = ?", Long.class, codigo);
        return new Criada(id, codigo);
    }

    private ResultActions consultar(String codigo) throws Exception {
        return buscar(PUBLICO + codigo, null);
    }

    private void naoEncontrada(String codigo) throws Exception {
        consultar(codigo).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("RESERVA_NAO_ENCONTRADA"))
                .andExpect(jsonPath("$.detail").value("Reserva não encontrada."));
    }

    @Test
    void mostraEstadoBancaDiaHorarioEItensSemDadosDoCliente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        Criada reserva = novaReserva(ids, "11977778888");
        Instant criadoEm = jdbc.queryForObject("SELECT criado_em FROM reserva WHERE id = ?", Timestamp.class,
                reserva.id()).toInstant();
        String banca = jdbc.queryForObject("SELECT nome FROM banca WHERE id = ?", String.class, ids[0]);

        ResultActions r = consultar(reserva.codigo()).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.codigo").value(reserva.codigo()))
                .andExpect(jsonPath("$.estado").value("PENDENTE"))
                .andExpect(jsonPath("$.banca.id").value((int) ids[0]))
                .andExpect(jsonPath("$.banca.nome").value(banca))
                .andExpect(jsonPath("$.retiradaHorario").value("09:30"))
                .andExpect(jsonPath("$.diaFeira").exists())
                .andExpect(jsonPath("$.itens.length()").value(2))
                .andExpect(jsonPath("$.itens[0].nome").value("Tomate"))
                .andExpect(jsonPath("$.itens[0].quantidade").value("2 kg"))
                .andExpect(jsonPath("$.itens[1].nome").value("Alface"));

        String corpo = r.andReturn().getResponse().getContentAsString();
        Map<String, Object> json = JsonPath.read(corpo, "$");
        // Pronto 1: só estes campos. Um campo novo precisa passar por aqui de propósito.
        assertThat(json.keySet()).containsExactlyInAnyOrder("codigo", "estado", "banca", "diaFeira",
                "retiradaHorario", "itens", "disponivelAte", "local", "boxes",
                "feiraCancelada", "pagamentoRecebido", "itensSemPreco");
        // Sem box vinculado, a lista vai vazia (a tela não mostra a linha).
        assertThat((List<?>) JsonPath.read(corpo, "$.boxes")).isEmpty();
        Map<String, Object> dadosDaBanca = JsonPath.read(corpo, "$.banca");
        assertThat(dadosDaBanca.keySet()).containsExactlyInAnyOrder("id", "nome");
        List<Map<String, Object>> itens = JsonPath.read(corpo, "$.itens");
        itens.forEach(i -> assertThat(i.keySet()).containsExactlyInAnyOrder("nome", "quantidade"));
        assertThat(corpo).doesNotContain("Joana").doesNotContain("77778888").doesNotContain("madurinho");
        assertThat(Instant.parse(JsonPath.read(corpo, "$.disponivelAte")))
                .isEqualTo(criadoEm.plus(Duration.ofDays(30)));
    }

    @Test
    void mostraOBoxDaBancaNoLugarDaRetiradaESoDeLa() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long associado = jdbc.queryForObject("SELECT associado_id FROM banca WHERE id = ?", Long.class, ids[0]);
        String token = tokenDiretoria();
        long setor = criarSetor(token, "Hortifrúti", 1);
        vincular(token, criarBox(token, "12", setor), associado).andExpect(status().isCreated());
        // Um box em outro lugar não entra: a reserva é no lugar de costume do dia (o primeiro lugar).
        long outroLugar = Long.parseLong(lerCampo(postar("/api/v1/admin/lugares", token,
                json("nome", "Praça do Riacho Fundo")).andExpect(status().isCreated()), "$.id"));
        long setorDeLa = Long.parseLong(lerCampo(postar("/api/v1/admin/setores", token,
                "{\"nome\":\"Frutas\",\"ordem\":1,\"localId\":" + outroLugar + "}").andExpect(status().isCreated()),
                "$.id"));
        vincular(token, criarBox(token, "7", setorDeLa), associado).andExpect(status().isCreated());

        Criada reserva = novaReserva(ids, "11977778888");

        consultar(reserva.codigo()).andExpect(status().isOk())
                .andExpect(jsonPath("$.local.nome").value("Local da feira"))
                .andExpect(jsonPath("$.boxes.length()").value(1))
                .andExpect(jsonPath("$.boxes[0].numero").value("12"));
    }

    @Test
    void estadoAcompanhaARespostaDoFeiranteEAsRotinas() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        Criada concluida = novaReserva(ids, "11977770001");
        Criada recusada = novaReserva(ids, "11977770002");
        Criada encerrada = novaReserva(ids, "11977770003");
        Criada expirada = novaReserva(ids, "11977770004");

        postar(FEIRANTE + concluida.id() + "/confirmacao", token, "").andExpect(status().isOk());
        consultar(concluida.codigo()).andExpect(jsonPath("$.estado").value("CONFIRMADA"));
        postar(FEIRANTE + concluida.id() + "/conclusao", token, "").andExpect(status().isOk());
        consultar(concluida.codigo()).andExpect(jsonPath("$.estado").value("CONCLUIDA"));

        postar(FEIRANTE + recusada.id() + "/recusa", token, "").andExpect(status().isOk());
        consultar(recusada.codigo()).andExpect(jsonPath("$.estado").value("RECUSADA"));

        postar(FEIRANTE + encerrada.id() + "/confirmacao", token, "").andExpect(status().isOk());
        relogio.avancar(DEPOIS_DO_FECHAMENTO);
        ciclo.expirar();
        consultar(encerrada.codigo()).andExpect(jsonPath("$.estado").value("ENCERRADA"));
        consultar(expirada.codigo()).andExpect(jsonPath("$.estado").value("EXPIRADA"));
    }

    @Test
    void codigoEmMinusculasEncontraEOResto404() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        Criada reserva = novaReserva(ids, "11977778888");
        consultar(reserva.codigo().toLowerCase(Locale.ROOT)).andExpect(status().isOk())
                .andExpect(jsonPath("$.codigo").value(reserva.codigo()));

        String outro = reserva.codigo().startsWith("A") ? "B" + reserva.codigo().substring(1)
                : "A" + reserva.codigo().substring(1);
        naoEncontrada(outro);
        naoEncontrada("ABC");
        naoEncontrada("ABCDEFG0");
        naoEncontrada(reserva.codigo() + "A");
    }

    @Test
    void reservaAnonimizadaOuCom30DiasSomeMesmoAntesDaRotina() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        Criada quase = novaReserva(ids, "11977770001");
        Criada vencida = novaReserva(ids, "11977770002");
        Criada anonimizada = novaReserva(ids, "11977770003");
        criadaHa(quase, Duration.ofDays(30).minusSeconds(10));
        criadaHa(vencida, Duration.ofDays(30));
        criadaHa(anonimizada, Duration.ofDays(31));

        // A rotina ainda não passou: a de 30 dias exatos já não aparece (C-6).
        consultar(quase.codigo()).andExpect(status().isOk());
        naoEncontrada(vencida.codigo());
        naoEncontrada(anonimizada.codigo());

        ciclo.anonimizar();
        assertThat(jdbc.queryForObject("SELECT anonimizado_em IS NOT NULL FROM reserva WHERE id = ?", Boolean.class,
                anonimizada.id())).isTrue();
        naoEncontrada(anonimizada.codigo());
        consultar(quase.codigo()).andExpect(status().isOk());

        relogio.avancar(Duration.ofSeconds(10));
        naoEncontrada(quase.codigo());
    }

    @Test
    void bancaOcultaNaoEscondeAReserva() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        Criada reserva = novaReserva(ids, "11977778888");
        long associado = jdbc.queryForObject("SELECT associado_id FROM banca WHERE id = ?", Long.class, ids[0]);
        mudarStatus(associado, "suspenso").andExpect(status().isOk());

        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isNotFound());
        consultar(reserva.codigo()).andExpect(status().isOk())
                .andExpect(jsonPath("$.banca.id").value((int) ids[0]))
                .andExpect(jsonPath("$.estado").value("PENDENTE"));
    }

    @Test
    void consultarNaoGravaNada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        Criada reserva = novaReserva(ids, "11977778888");
        var antes = jdbc.queryForMap("SELECT * FROM reserva WHERE id = ?", reserva.id());
        long auditoriaAntes = contar("auditoria");

        relogio.avancar(Duration.ofMinutes(5));
        consultar(reserva.codigo()).andExpect(status().isOk());
        naoEncontrada("ZZZZZZZZ");

        assertThat(jdbc.queryForMap("SELECT * FROM reserva WHERE id = ?", reserva.id())).isEqualTo(antes);
        assertThat(contar("auditoria")).isEqualTo(auditoriaAntes);
    }

    @Test
    void naoEncontradaTambemSaiSemCache() throws Exception {
        consultar("ZZZZZZZZ").andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", "no-store"));
    }

    private void criadaHa(Criada reserva, Duration idade) {
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?", Timestamp.from(relogio.instant().minus(idade)),
                reserva.id());
    }
}
