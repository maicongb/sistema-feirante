package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Fim da vida da reserva (S5): expiração ao fechar a feira (US-33) e anonimização aos 30 dias (US-36).
 * As duas operações só atualizam linhas que ainda estão no estado de partida, então repetir é seguro
 * (Arquitetura 3.3). Os instantes são comparados com o relógio injetável, sem depender de fuso.
 */
@Service
public class CicloDeVidaDaReserva {

    private static final Logger LOG = LoggerFactory.getLogger(CicloDeVidaDaReserva.class);

    /** Prazo de retenção do nome, telefone e observação do cliente (RN-RES-10), contado de `criado_em`. */
    public static final Duration RETENCAO = Duration.ofDays(30);
    /** Substitui o resumo do pedido, que embute nome e telefone, quando a reserva é anonimizada (Q-1). */
    static final String HASH_APAGADO = "0".repeat(64);

    private final JdbcClient jdbc;
    private final Clock relogio;
    private final TransactionTemplate transacao;
    private final int lote;

    CicloDeVidaDaReserva(JdbcClient jdbc, Clock relogio, TransactionTemplate transacao, FeiraProperties propriedades) {
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.transacao = transacao;
        this.lote = propriedades.rotinas().loteAnonimizacao();
    }

    public record Expiracao(int expiradas, int encerradas) {
    }

    /** `PENDENTE` vencida vira `EXPIRADA`; `CONFIRMADA` vencida e não concluída vira `ENCERRADA`. */
    public Expiracao expirar() {
        Expiracao resultado = transacao.execute(status -> {
            Timestamp agora = Timestamp.from(relogio.instant());
            int expiradas = jdbc.sql("""
                    UPDATE reserva SET estado = 'EXPIRADA', atualizado_em = :agora
                    WHERE estado = 'PENDENTE' AND fechamento_em <= :agora
                    """).param("agora", agora).update();
            int encerradas = jdbc.sql("""
                    UPDATE reserva SET estado = 'ENCERRADA', atualizado_em = :agora
                    WHERE estado = 'CONFIRMADA' AND fechamento_em <= :agora
                    """).param("agora", agora).update();
            return new Expiracao(expiradas, encerradas);
        });
        LOG.info("Expiração de reservas: {} expiradas, {} encerradas.", resultado.expiradas(), resultado.encerradas());
        return resultado;
    }

    /**
     * Apaga nome, telefone e observação das reservas criadas há mais de 30 dias, em lotes, cada um na sua
     * transação. Itens, estado e datas ficam. Devolve quantas reservas foram anonimizadas.
     */
    public int anonimizar() {
        Instant agora = relogio.instant();
        Timestamp limite = Timestamp.from(agora.minus(RETENCAO));
        int total = 0;
        int ultimoLote;
        do {
            Integer feitas = transacao.execute(status -> jdbc.sql("""
                    UPDATE reserva
                    SET cliente_nome = NULL, cliente_telefone = NULL, observacao = NULL,
                        hash_requisicao = :hash, anonimizado_em = :agora
                    WHERE id IN (
                        SELECT id FROM reserva
                        WHERE anonimizado_em IS NULL AND criado_em < :limite
                        ORDER BY criado_em, id
                        LIMIT :lote
                        FOR UPDATE SKIP LOCKED)
                    """)
                    .param("hash", HASH_APAGADO).param("agora", Timestamp.from(agora))
                    .param("limite", limite).param("lote", lote).update());
            ultimoLote = feitas == null ? 0 : feitas;
            total += ultimoLote;
        } while (ultimoLote == lote);
        LOG.info("Anonimização de reservas: {} anonimizadas.", total);
        return total;
    }
}
