package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Rotina diária da F2-S4 (RN-ARQ-06): apaga o comprovante dos lançamentos cujo prazo de 90 dias depois da baixa ou
 * do cancelamento já passou. No molde da anonimização da S5: em lotes, cada um na sua transação, só pega o que ainda
 * tem comprovante (repetir é seguro) e não bloqueia quem está mexendo no lançamento. O lançamento e a baixa ficam.
 */
@Service
public class ApagarComprovantes {

    private static final Logger LOG = LoggerFactory.getLogger(ApagarComprovantes.class);

    private final JdbcClient jdbc;
    private final Arquivos arquivos;
    private final Clock relogio;
    private final TransactionTemplate transacao;
    private final int lote;

    ApagarComprovantes(JdbcClient jdbc, Arquivos arquivos, Clock relogio, TransactionTemplate transacao,
            FeiraProperties propriedades) {
        this.jdbc = jdbc;
        this.arquivos = arquivos;
        this.relogio = relogio;
        this.transacao = transacao;
        this.lote = propriedades.rotinas().loteAnonimizacao();
    }

    private record Vencido(long lancamentoId, UUID arquivoId) {
    }

    /** Devolve quantos comprovantes foram apagados. */
    public int executar() {
        Timestamp agora = Timestamp.from(relogio.instant());
        int total = 0;
        int ultimoLote;
        do {
            Integer feitos = transacao.execute(status -> {
                List<Vencido> vencidos = jdbc.sql("""
                        SELECT id, comprovante_arquivo_id FROM lancamento
                        WHERE comprovante_arquivo_id IS NOT NULL AND comprovante_apagar_em <= :agora
                        ORDER BY comprovante_apagar_em, id
                        LIMIT :lote
                        FOR UPDATE SKIP LOCKED
                        """).param("agora", agora).param("lote", lote)
                        .query((rs, n) -> new Vencido(rs.getLong("id"),
                                rs.getObject("comprovante_arquivo_id", UUID.class)))
                        .list();
                if (vencidos.isEmpty()) {
                    return 0;
                }
                // Primeiro a referência, depois o arquivo: a chave estrangeira não deixa o contrário.
                jdbc.sql("""
                        UPDATE lancamento SET comprovante_arquivo_id = NULL, comprovante_apagar_em = NULL
                        WHERE id IN (:ids)
                        """).param("ids", vencidos.stream().map(Vencido::lancamentoId).toList()).update();
                vencidos.forEach(v -> arquivos.apagar(v.arquivoId()));
                return vencidos.size();
            });
            ultimoLote = feitos == null ? 0 : feitos;
            total += ultimoLote;
        } while (ultimoLote == lote);
        LOG.info("Comprovantes apagados: {}.", total);
        return total;
    }
}
