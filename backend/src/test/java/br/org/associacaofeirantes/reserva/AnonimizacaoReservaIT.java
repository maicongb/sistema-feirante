package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** US-36: nome, telefone e observação somem 30 dias depois da reserva; itens, estado e datas ficam. */
@ExtendWith(OutputCaptureExtension.class)
class AnonimizacaoReservaIT extends IntegracaoBase {

    private static final String BASE = "/api/v1/feirante/reservas";
    private static final String COLUNAS_QUE_FICAM = "codigo, banca_id, dia_feira, retirada_horario, fechamento_em,"
            + " estado, criado_em, atualizado_em, respondido_em, chave_idempotencia";

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private long novaReserva(long[] ids, String telefone, String chave) throws Exception {
        reservar(ids[0], chave, corpoDeReserva(telefone, ids[1], ids[2])).andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT max(id) FROM reserva", Long.class);
    }

    /** Põe a reserva "criada há" tanto tempo, em relação ao relógio de teste (sem depender do fuso da JVM). */
    private void criadaHa(long id, Duration idade) {
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?",
                Timestamp.from(relogio.instant().minus(idade)), id);
    }

    @Test
    void anonimizaSoQuemTemMaisDe30DiasEPreservaOHistorico() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long velha = novaReserva(ids, "11977770001", UUID.randomUUID().toString());
        long quase = novaReserva(ids, "11977770002", UUID.randomUUID().toString());
        long recente = novaReserva(ids, "11977770003", UUID.randomUUID().toString());
        criadaHa(velha, Duration.ofDays(30).plusSeconds(10));
        criadaHa(quase, Duration.ofDays(30).minusSeconds(10));
        List<Map<String, Object>> queFicamAntes = jdbc.queryForList(
                "SELECT " + COLUNAS_QUE_FICAM + " FROM reserva WHERE id = ?", velha);
        int itensAntes = jdbc.queryForObject("SELECT count(*) FROM reserva_item WHERE reserva_id = ?", Integer.class, velha);

        assertThat(ciclo.anonimizar()).isEqualTo(1);

        var apagada = jdbc.queryForMap("SELECT cliente_nome, cliente_telefone, observacao, hash_requisicao,"
                + " anonimizado_em FROM reserva WHERE id = ?", velha);
        assertThat(apagada.get("cliente_nome")).isNull();
        assertThat(apagada.get("cliente_telefone")).isNull();
        assertThat(apagada.get("observacao")).isNull();
        assertThat(apagada.get("anonimizado_em")).isNotNull();
        assertThat(apagada.get("hash_requisicao")).isEqualTo("0".repeat(64));
        assertThat(jdbc.queryForList("SELECT " + COLUNAS_QUE_FICAM + " FROM reserva WHERE id = ?", velha))
                .isEqualTo(queFicamAntes);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva_item WHERE reserva_id = ?", Integer.class, velha))
                .isEqualTo(itensAntes).isEqualTo(2);

        for (long intacta : new long[] {quase, recente}) {
            var linha = jdbc.queryForMap("SELECT cliente_nome, cliente_telefone, observacao, anonimizado_em,"
                    + " hash_requisicao FROM reserva WHERE id = ?", intacta);
            assertThat(linha.get("cliente_nome")).isEqualTo("Joana Souza");
            assertThat(linha.get("cliente_telefone")).isNotNull();
            assertThat(linha.get("observacao")).isEqualTo("Bem madurinho");
            assertThat(linha.get("anonimizado_em")).isNull();
            assertThat(linha.get("hash_requisicao")).isNotEqualTo("0".repeat(64));
        }
    }

    @Test
    void repetirAAnonimizacaoNaoAlteraNada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long id = novaReserva(ids, "11977770001", UUID.randomUUID().toString());
        criadaHa(id, Duration.ofDays(31));
        ciclo.anonimizar();
        var antes = jdbc.queryForMap("SELECT * FROM reserva WHERE id = ?", id);

        assertThat(ciclo.anonimizar()).isZero();
        assertThat(jdbc.queryForMap("SELECT * FROM reserva WHERE id = ?", id)).isEqualTo(antes);
    }

    @Test
    void trataTodasAsReservasMesmoQuandoPassamDoTamanhoDoLote() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        for (int i = 0; i < 5; i++) {
            long id = novaReserva(ids, "1197777000" + i, UUID.randomUUID().toString());
            criadaHa(id, Duration.ofDays(40));
        }
        // O lote de teste é 2 (application-test.yml): três lotes, o último incompleto.
        assertThat(ciclo.anonimizar()).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva WHERE anonimizado_em IS NULL", Integer.class))
                .isZero();
    }

    @Test
    void anonimizaReservaAntigaDeQualquerEstado() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long pendente = novaReserva(ids, "11977770001", UUID.randomUUID().toString());
        criadaHa(pendente, Duration.ofDays(35));
        assertThat(ciclo.anonimizar()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT estado FROM reserva WHERE id = ?", String.class, pendente))
                .isEqualTo("PENDENTE");
    }

    @Test
    void feiranteVeReservaAnonimizadaSemDadosPessoais() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids, "11977770001", UUID.randomUUID().toString());
        criadaHa(id, Duration.ofDays(31));
        ciclo.anonimizar();

        buscar(BASE + "/" + id, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.clienteNome").doesNotExist())
                .andExpect(jsonPath("$.clienteTelefone").doesNotExist())
                .andExpect(jsonPath("$.observacao").doesNotExist())
                .andExpect(jsonPath("$.mensagemSugerida").doesNotExist())
                .andExpect(jsonPath("$.codigo").exists())
                .andExpect(jsonPath("$.itens.length()").value(2));
        buscar(BASE, token).andExpect(jsonPath("$[0].clienteNome").doesNotExist())
                .andExpect(jsonPath("$[0].clienteTelefone").doesNotExist());
    }

    @Test
    void oResumoDoPedidoNaoPermiteReconstruirNomeNemTelefone() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String chave = UUID.randomUUID().toString();
        long id = novaReserva(ids, "11977770001", chave);
        criadaHa(id, Duration.ofDays(31));
        ciclo.anonimizar();

        // Não sobra resumo para testar telefones por força bruta. O preço: reenviar a mesma chave só depois
        // de 30 dias já não devolve a reserva antiga (o reenvio real acontece em segundos).
        reservar(ids[0], chave, corpoDeReserva("11977770001", ids[1], ids[2])).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("IDEMPOTENCY_KEY_REUSADA"));
    }

    @Test
    void oRegistroDaRotinaTrazSoContagens(CapturedOutput saida) throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long id = novaReserva(ids, "11977770001", UUID.randomUUID().toString());
        criadaHa(id, Duration.ofDays(31));
        ciclo.anonimizar();
        ciclo.expirar();

        assertThat(saida.getAll()).contains("Anonimização de reservas: 1 anonimizadas.")
                .contains("Expiração de reservas:")
                .doesNotContain("Joana").doesNotContain("11977770001").doesNotContain("Bem madurinho");
    }
}
