package br.org.associacaofeirantes.reserva.service;

import java.time.LocalDate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Quantas reservas ainda em aberto uma data tem (FI-S4, DI-2): a Diretoria vê antes de cancelar a feira daquela
 * data. Nada muda nas reservas: o feirante vê o aviso e avisa o cliente.
 */
@Service
public class ReservasDaData {

    private final JdbcClient jdbc;

    ReservasDaData(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Contagem(LocalDate data, long pendentes, long confirmadas) {
    }

    @Transactional(readOnly = true)
    public Contagem contar(LocalDate data) {
        return jdbc.sql("""
                SELECT count(*) FILTER (WHERE estado = 'PENDENTE') AS pendentes,
                       count(*) FILTER (WHERE estado = 'CONFIRMADA') AS confirmadas
                FROM reserva WHERE dia_feira = :data
                """)
                .param("data", data)
                .query((rs, i) -> new Contagem(data, rs.getLong("pendentes"), rs.getLong("confirmadas"))).single();
    }
}
