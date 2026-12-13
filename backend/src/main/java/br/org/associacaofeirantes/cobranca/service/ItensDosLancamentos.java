package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.cobranca.domain.ItemDaConta;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Conta detalhada das mensalidades (FI-S5), lida de uma vez para uma lista de lançamentos. */
@Component
class ItensDosLancamentos {

    private final JdbcClient jdbc;

    ItensDosLancamentos(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Lançamento sem itens (avulsa, mensalidade de antes da FI-S5) fica fora do mapa. */
    Map<Long, List<ItemDaConta>> de(Collection<Long> lancamentoIds) {
        Map<Long, List<ItemDaConta>> resultado = new HashMap<>();
        if (lancamentoIds.isEmpty()) {
            return resultado;
        }
        jdbc.sql("""
                SELECT lancamento_id, descricao, valor FROM lancamento_item
                WHERE lancamento_id IN (:ids) ORDER BY lancamento_id, ordem
                """).param("ids", lancamentoIds).query((rs, n) -> {
                    resultado.computeIfAbsent(rs.getLong("lancamento_id"), k -> new java.util.ArrayList<>())
                            .add(new ItemDaConta(rs.getString("descricao"), rs.getBigDecimal("valor")));
                    return null;
                }).list();
        return resultado;
    }

    List<ItemDaConta> de(long lancamentoId) {
        return de(List.of(lancamentoId)).getOrDefault(lancamentoId, List.of());
    }
}
