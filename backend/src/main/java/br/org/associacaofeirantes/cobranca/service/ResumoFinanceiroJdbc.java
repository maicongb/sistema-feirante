package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.ResumoFinanceiroDoAssociado;
import java.math.BigDecimal;
import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Valor em aberto e vencido por associado (US-16), em uma consulta agrupada por página. */
@Service
class ResumoFinanceiroJdbc implements ResumoFinanceiroDoAssociado {

    private final JdbcClient jdbc;
    private final Clock relogio;

    ResumoFinanceiroJdbc(JdbcClient jdbc, Clock relogio) {
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, Resumo> resumos(Collection<Long> associadoIds) {
        Map<Long, Resumo> resultado = new HashMap<>();
        if (associadoIds.isEmpty()) {
            return resultado;
        }
        jdbc.sql("""
                SELECT associado_id, SUM(valor) AS em_aberto,
                       COALESCE(SUM(valor) FILTER (WHERE vencimento < :hoje), 0) AS vencido,
                       bool_or(pagamento_informado_em IS NOT NULL) AS informado
                FROM lancamento
                WHERE estado = 'EM_ABERTO' AND associado_id IN (:ids)
                GROUP BY associado_id
                """)
                .param("hoje", Date.valueOf(LocalDate.now(relogio)))
                .param("ids", associadoIds)
                .query((rs, n) -> {
                    BigDecimal emAberto = rs.getBigDecimal("em_aberto");
                    BigDecimal vencido = rs.getBigDecimal("vencido").setScale(2);
                    resultado.put(rs.getLong("associado_id"), new Resumo(emAberto, vencido, rs.getBoolean("informado")));
                    return null;
                }).list();
        return resultado;
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> idsEmAtraso() {
        return jdbc.sql("""
                SELECT DISTINCT associado_id FROM lancamento WHERE estado = 'EM_ABERTO' AND vencimento < :hoje
                """).param("hoje", Date.valueOf(LocalDate.now(relogio))).query(Long.class).set();
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> idsComPagamentoInformado() {
        return jdbc.sql("""
                SELECT DISTINCT associado_id FROM lancamento
                WHERE estado = 'EM_ABERTO' AND pagamento_informado_em IS NOT NULL
                """).query(Long.class).set();
    }
}
