package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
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
    private final ApplicationEventPublisher eventos;

    CicloDeVidaDaReserva(JdbcClient jdbc, Clock relogio, TransactionTemplate transacao, FeiraProperties propriedades,
            ApplicationEventPublisher eventos) {
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.transacao = transacao;
        this.lote = propriedades.rotinas().loteAnonimizacao();
        this.eventos = eventos;
    }

    public record Expiracao(int expiradas, int encerradas) {
    }

    /** `PENDENTE` vencida vira `EXPIRADA`; `CONFIRMADA` vencida e não concluída vira `ENCERRADA`. */
    public Expiracao expirar() {
        Expiracao resultado = transacao.execute(status -> {
            Timestamp agora = Timestamp.from(relogio.instant());
            int expiradas = mudar("EXPIRADA", "PENDENTE", agora);
            int encerradas = mudar("ENCERRADA", "CONFIRMADA", agora);
            return new Expiracao(expiradas, encerradas);
        });
        LOG.info("Expiração de reservas: {} expiradas, {} encerradas.", resultado.expiradas(), resultado.encerradas());
        return resultado;
    }

    /**
     * Passa as reservas vencidas de {@code de} para {@code para} e avisa a banca e o cliente de cada uma (o aviso sai
     * depois do commit e não leva dado pessoal). Devolve quantas mudaram.
     */
    private int mudar(String para, String de, Timestamp agora) {
        var mudadas = jdbc.sql("""
                UPDATE reserva r SET estado = '%s', atualizado_em = :agora
                WHERE r.estado = '%s' AND r.fechamento_em <= :agora
                RETURNING r.codigo, (SELECT b.associado_id FROM banca b WHERE b.id = r.banca_id) AS associado_id
                """.formatted(para, de)).param("agora", agora)
                .query((rs, i) -> new Object[] {rs.getString("codigo").trim(), rs.getLong("associado_id")}).list();
        for (Object[] m : mudadas) {
            AvisosDeReserva.mudou(eventos, (Long) m[1], (String) m[0]);
        }
        return mudadas.size();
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
