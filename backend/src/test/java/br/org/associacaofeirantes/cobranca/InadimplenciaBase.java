package br.org.associacaofeirantes.cobranca;

import java.sql.Date;
import java.time.LocalDate;

/** Apoio das suítes da S7: lançamentos criados sem passar pelo gatilho e leitura do estado gravado. */
public abstract class InadimplenciaBase extends CobrancaBase {

    protected static final String TEL = "11987654321";

    /** Insere em aberto direto no banco: nada reavalia, então só a rotina (ou outro gatilho) muda o associado. */
    protected long lancamentoSemGatilho(long associadoId, LocalDate vencimento) {
        return jdbc.queryForObject("""
                INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado, criado_em,
                                        atualizado_em)
                VALUES (?, 'TAXA', 'Taxa de limpeza', 10.00, ?, 'EM_ABERTO', now(), now()) RETURNING id
                """, Long.class, associadoId, Date.valueOf(vencimento));
    }

    protected void tolerancia(int dias) {
        jdbc.update("UPDATE configuracao_associacao SET tolerancia_dias = ?", dias);
    }

    protected String statusDe(long associadoId) {
        return jdbc.queryForObject("SELECT status FROM associado WHERE id = ?", String.class, associadoId);
    }

    protected boolean visivelDe(long associadoId) {
        return jdbc.queryForObject("SELECT visivel_vitrine FROM associado WHERE id = ?", Boolean.class,
                associadoId);
    }

    protected LocalDate desdeDe(long associadoId) {
        Date d = jdbc.queryForObject("SELECT inadimplente_desde FROM associado WHERE id = ?", Date.class,
                associadoId);
        return d == null ? null : d.toLocalDate();
    }

    protected int versaoDe(long associadoId) {
        return jdbc.queryForObject("SELECT versao FROM associado WHERE id = ?", Integer.class, associadoId);
    }

    protected int historicoDoSistema(long associadoId) {
        return jdbc.queryForObject(
                "SELECT count(*) FROM associado_status_hist WHERE associado_id = ? AND origem = 'SISTEMA'",
                Integer.class, associadoId);
    }

    protected long idDoAssociado(String telefone) {
        return jdbc.queryForObject("SELECT id FROM associado WHERE telefone = ?", Long.class,
                "+55" + telefone);
    }
}
