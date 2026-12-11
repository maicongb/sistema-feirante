package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.TotalDeAssociados;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ContagemDeAssociados implements TotalDeAssociados {

    private final JdbcClient jdbc;

    ContagemDeAssociados(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public long total() {
        return jdbc.sql("SELECT count(*) FROM associado").query(Long.class).single();
    }
}
