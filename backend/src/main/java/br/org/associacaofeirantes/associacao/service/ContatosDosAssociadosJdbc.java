package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ContatosDosAssociados;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ContatosDosAssociadosJdbc implements ContatosDosAssociados {

    private final JdbcClient jdbc;

    ContatosDosAssociadosJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Contato> todos() {
        return jdbc.sql("SELECT id, nome, telefone FROM associado ORDER BY lower(nome), id")
                .query((rs, n) -> new Contato(rs.getLong("id"), rs.getString("nome"), rs.getString("telefone")))
                .list();
    }
}
