package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import br.org.associacaofeirantes.reserva.service.RotinasDeReserva;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.containers.Container.ExecResult;

/**
 * S9 (RNF-LGPD-02, Arquitetura 3.3): restaurar um backup antigo traz de volta nome e telefone que já tinham sido
 * apagados, e a partida do sistema os apaga de novo. É o que deploy/restaurar.sh faz em produção, aqui com
 * pg_dump e pg_restore de verdade no contêiner do PostgreSQL. Sem migration nova: a rotina é idempotente.
 */
@TestPropertySource(properties = "feira.rotinas.habilitadas=true")
class RestauracaoDeBackupIT extends IntegracaoBase {

    private static final String ARQUIVO = "/tmp/antes-da-anonimizacao.dump";
    private static final String COLUNAS_QUE_FICAM = "codigo, banca_id, dia_feira, retirada_horario, fechamento_em,"
            + " estado, criado_em, atualizado_em, respondido_em, chave_idempotencia";

    @Autowired
    private CicloDeVidaDaReserva ciclo;
    @Autowired
    private RotinasDeReserva rotinas;

    private ExecResult noContainer(String... comando) throws Exception {
        ExecResult r = POSTGRES.execInContainer(comando);
        assertThat(r.getExitCode()).as(String.join(" ", comando) + "\n" + r.getStderr()).isZero();
        return r;
    }

    @Test
    void backupAntigoTrazODadoDeVoltaEAPartidaDoSistemaApagaDeNovo() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1], ids[2]))
                .andExpect(status().isCreated());
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isCreated());
        long velha = jdbc.queryForObject("SELECT min(id) FROM reserva", Long.class);
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?",
                Timestamp.from(relogio.instant().minus(Duration.ofDays(31))), velha);

        // O backup das 04:30 de ontem: a reserva velha ainda tinha dado pessoal.
        noContainer("pg_dump", "-U", POSTGRES.getUsername(), "-d", POSTGRES.getDatabaseName(), "-Fc", "-f", ARQUIVO);
        noContainer("pg_restore", "--list", ARQUIVO);
        assertThat(ciclo.anonimizar()).isEqualTo(1);
        List<Map<String, Object>> queFicam = jdbc.queryForList(
                "SELECT " + COLUNAS_QUE_FICAM + " FROM reserva ORDER BY id");
        int itens = jdbc.queryForObject("SELECT count(*) FROM reserva_item", Integer.class);
        assertThat(jdbc.queryForObject("SELECT cliente_nome FROM reserva WHERE id = ?", String.class, velha)).isNull();

        // Restauração do backup antigo, como em deploy/restaurar.sh.
        noContainer("pg_restore", "-U", POSTGRES.getUsername(), "-d", POSTGRES.getDatabaseName(), "--clean",
                "--if-exists", "--no-owner", ARQUIVO);
        assertThat(jdbc.queryForObject("SELECT cliente_nome FROM reserva WHERE id = ?", String.class, velha))
                .as("o backup antigo trouxe o nome de volta (é o risco que a rotina pós-restauração fecha)")
                .isEqualTo("Joana Souza");
        assertThat(jdbc.queryForObject("SELECT anonimizado_em FROM reserva WHERE id = ?", Object.class, velha)).isNull();

        // Partida do sistema depois da restauração (a rotina roda no ApplicationReadyEvent).
        rotinas.aoIniciar();

        var apagada = jdbc.queryForMap("SELECT cliente_nome, cliente_telefone, observacao, hash_requisicao,"
                + " anonimizado_em FROM reserva WHERE id = ?", velha);
        assertThat(apagada.get("cliente_nome")).isNull();
        assertThat(apagada.get("cliente_telefone")).isNull();
        assertThat(apagada.get("observacao")).isNull();
        assertThat(apagada.get("anonimizado_em")).isNotNull();
        assertThat(apagada.get("hash_requisicao")).isEqualTo("0".repeat(64));
        assertThat(jdbc.queryForList("SELECT " + COLUNAS_QUE_FICAM + " FROM reserva ORDER BY id"))
                .as("estado, itens e datas intactos").isEqualTo(queFicam);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva_item", Integer.class)).isEqualTo(itens);
        // A reserva recente não é tocada.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva WHERE anonimizado_em IS NULL", Integer.class))
                .isEqualTo(1);

        // E repetir a rotina depois de restaurar não muda mais nada (idempotente).
        assertThat(ciclo.anonimizar()).isZero();
    }
}
