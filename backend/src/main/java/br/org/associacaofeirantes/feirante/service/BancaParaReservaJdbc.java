package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import br.org.associacaofeirantes.shared.util.ChavePix;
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
        return jdbc.sql("SELECT id, nome, associado_id FROM banca WHERE associado_id = :associado")
                .param("associado", associadoId)
                .query((rs, i) -> new Banca(rs.getLong("id"), rs.getString("nome"), rs.getLong("associado_id")))
                .optional();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Banca> porId(long bancaId) {
        return jdbc.sql("SELECT id, nome, associado_id FROM banca WHERE id = :id")
                .param("id", bancaId)
                .query((rs, i) -> new Banca(rs.getLong("id"), rs.getString("nome"), rs.getLong("associado_id")))
                .optional();
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Pix> pixDaBanca(long bancaId) {
        return jdbc.sql("""
                SELECT pix_chave, pix_titular, pix_cidade FROM banca WHERE id = :id AND pix_chave IS NOT NULL
                """)
                .param("id", bancaId)
                .query((rs, i) -> new String[] {rs.getString("pix_chave"), rs.getString("pix_titular"),
                        rs.getString("pix_cidade")})
                .optional()
                .flatMap(l -> ChavePix.reconhecer(l[0]).map(r -> new Pix(r.valor(), r.tipo().name(), l[1], l[2])));
    }
}
