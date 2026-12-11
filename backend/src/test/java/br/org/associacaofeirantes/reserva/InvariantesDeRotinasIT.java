package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * S9: as consultas de deploy/verificar-lgpd.sql (a mesma que deploy/restaurar.sh executa) enxergam rotinas
 * paradas e voltam a zero depois que elas rodam. Prova que a verificação pós-restauração funciona de verdade.
 */
class InvariantesDeRotinasIT extends IntegracaoBase {

    private static final Path SQL = Path.of("..", "deploy", "verificar-lgpd.sql");

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private long violacoes() throws Exception {
        String consulta = Files.readString(SQL);
        List<Map<String, Object>> linhas = jdbc.queryForList(consulta);
        assertThat(linhas).extracting(l -> l.get("invariante")).containsExactly(
                "reservas_com_dado_pessoal_alem_de_30_dias", "reservas_abertas_com_prazo_vencido");
        return linhas.stream().mapToLong(l -> ((Number) l.get("violacoes")).longValue()).sum();
    }

    @Test
    void rotinasParadasViolamAsInvariantesEElasVoltamAZeroDepoisDeRodar() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        assertThat(violacoes()).isZero();

        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770001", ids[1]))
                .andExpect(status().isCreated());
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977770002", ids[1]))
                .andExpect(status().isCreated());
        long velha = jdbc.queryForObject("SELECT min(id) FROM reserva", Long.class);
        Timestamp haTrintaEUmDias = Timestamp.from(relogio.instant().minus(Duration.ofDays(31)));
        jdbc.update("UPDATE reserva SET criado_em = ? WHERE id = ?", haTrintaEUmDias, velha);
        // A outra ficou pendente e o prazo dela venceu há duas horas (sistema parado).
        jdbc.update("UPDATE reserva SET fechamento_em = ? WHERE id <> ?",
                Timestamp.from(relogio.instant().minus(Duration.ofHours(2))), velha);
        jdbc.update("UPDATE reserva SET fechamento_em = ? WHERE id = ?",
                Timestamp.from(relogio.instant().plus(Duration.ofHours(2))), velha);

        assertThat(violacoes()).as("duas violações com as rotinas paradas").isEqualTo(2);

        ciclo.expirar();
        ciclo.anonimizar();

        assertThat(violacoes()).isZero();
    }
}
