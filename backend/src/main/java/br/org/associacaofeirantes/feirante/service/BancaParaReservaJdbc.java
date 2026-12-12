package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Só leitura: o feirante que ainda não abriu "Minha banca" não tem reservas. */
@Service
class BancaParaReservaJdbc implements BancaParaReserva {

    private final JdbcClient jdbc;

    BancaParaReservaJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Banca> doAssociado(long associadoId) {
        return jdbc.sql("SELECT id, nome FROM banca WHERE associado_id = :associado")
                .param("associado", associadoId)
                .query((rs, i) -> new Banca(rs.getLong("id"), rs.getString("nome")))
                .optional();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Banca> porId(long bancaId) {
        return jdbc.sql("SELECT id, nome FROM banca WHERE id = :id")
                .param("id", bancaId)
                .query((rs, i) -> new Banca(rs.getLong("id"), rs.getString("nome")))
                .optional();
    }
}
