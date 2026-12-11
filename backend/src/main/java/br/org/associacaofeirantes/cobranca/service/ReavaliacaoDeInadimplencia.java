package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado;
import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado.Efeito;
import br.org.associacaofeirantes.cobranca.domain.SituacaoDeInadimplencia;
import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Recalcula a inadimplência de um associado a partir dos lançamentos (Arquitetura 3.3), nunca "incrementando".
 * O mesmo código serve à rotina e a todos os gatilhos. Bloqueia a linha do associado antes de reler os
 * lançamentos e só grava quando o resultado difere do gravado (idempotente).
 */
@Service
public class ReavaliacaoDeInadimplencia implements ReavaliadorDeInadimplencia {

    private final JdbcClient jdbc;
    private final SituacaoDoAssociado situacao;
    private final ConfiguracaoDaAssociacao configuracao;
    private final Clock relogio;

    ReavaliacaoDeInadimplencia(JdbcClient jdbc, SituacaoDoAssociado situacao, ConfiguracaoDaAssociacao configuracao,
            Clock relogio) {
        this.jdbc = jdbc;
        this.situacao = situacao;
        this.configuracao = configuracao;
        this.relogio = relogio;
    }

    @Override
    @Transactional
    public void reavaliar(long associadoId) {
        aplicar(associadoId, configuracao.atual().toleranciaDias(), LocalDate.now(relogio));
    }

    @Override
    @Transactional
    public void reavaliarTodos() {
        int tolerancia = configuracao.atual().toleranciaDias();
        LocalDate hoje = LocalDate.now(relogio);
        for (long id : situacao.idsReavaliaveis()) {
            aplicar(id, tolerancia, hoje);
        }
    }

    /** Uma reavaliação em transação própria, para a rotina isolar a falha de cada associado. */
    @Transactional
    public Efeito reavaliarComEfeito(long associadoId) {
        return aplicar(associadoId, configuracao.atual().toleranciaDias(), LocalDate.now(relogio));
    }

    private Efeito aplicar(long associadoId, int tolerancia, LocalDate hoje) {
        if (!situacao.bloquear(associadoId)) {
            return Efeito.NENHUM;
        }
        LocalDate maisAntigo = jdbc.sql("""
                SELECT min(vencimento) FROM lancamento
                WHERE associado_id = :associado AND estado = 'EM_ABERTO' AND vencimento < :hoje
                """).param("associado", associadoId).param("hoje", Date.valueOf(hoje))
                .query((rs, n) -> rs.getDate(1) == null ? null : rs.getDate(1).toLocalDate()).optional()
                .orElse(null);
        SituacaoDeInadimplencia resultado = SituacaoDeInadimplencia.calcular(maisAntigo, tolerancia, hoje);
        return situacao.aplicar(associadoId, resultado.inadimplenteDesde(), resultado.visivelNaVitrine());
    }
}
