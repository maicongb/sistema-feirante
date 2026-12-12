package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.Finalidade;
import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Comprovante do "Informar pagamento" (F2-S4, US-45 e US-46, RN-ARQ-06). O feirante envia, troca, remove e vê o
 * comprovante dos próprios lançamentos enquanto estão em aberto; a Diretoria vê o de qualquer lançamento. Nunca há
 * endereço público: o arquivo só sai por estas leituras, com {@code no-store}.
 */
@Service
public class Comprovantes {

    /** Quanto tempo o comprovante fica depois da baixa ou do cancelamento (DF-9). Fixo de propósito (C-5). */
    public static final Duration RETENCAO = Duration.ofDays(90);

    private final JdbcClient jdbc;
    private final Arquivos arquivos;
    private final Clock relogio;

    Comprovantes(JdbcClient jdbc, Arquivos arquivos, Clock relogio) {
        this.jdbc = jdbc;
        this.arquivos = arquivos;
        this.relogio = relogio;
    }

    /** Resposta do envio e da remoção: o comprovante atual (nulo sem) e a marca de "pagamento informado". */
    public record Situacao(UUID comprovanteId, Instant informadoEm) {
    }

    private record Linha(String estado, UUID comprovanteId, Instant informadoEm) {
    }

    /**
     * Regrava e guarda o print, troca a referência, apaga o anterior e marca "pagamento informado" se ainda não
     * estava (C-1). Tudo na mesma transação: imagem recusada não muda nada.
     */
    @Transactional
    public Situacao enviar(long associadoId, long usuarioId, long lancamentoId, byte[] imagem) {
        Linha l = bloquearDoAssociado(associadoId, lancamentoId);
        exigirEmAberto(l, "Esta cobrança já foi paga. Não precisa enviar o comprovante.",
                "Esta cobrança foi cancelada. Não precisa enviar o comprovante.");
        UUID novo = arquivos.guardarFoto(Finalidade.COMPROVANTE, imagem, usuarioId);
        Instant agora = relogio.instant();
        Instant informadoEm = l.informadoEm() == null ? agora : l.informadoEm();
        jdbc.sql("""
                UPDATE lancamento
                SET comprovante_arquivo_id = :arquivo, pagamento_informado_em = :informado, atualizado_em = :agora
                WHERE id = :id
                """)
                .param("arquivo", novo).param("informado", Timestamp.from(informadoEm))
                .param("agora", Timestamp.from(agora)).param("id", lancamentoId).update();
        if (l.comprovanteId() != null) {
            arquivos.apagar(l.comprovanteId());
        }
        return new Situacao(novo, informadoEm);
    }

    /** Só em aberto. Não desfaz o "pagamento informado". Sem comprovante, responde igual. */
    @Transactional
    public Situacao remover(long associadoId, long lancamentoId) {
        Linha l = bloquearDoAssociado(associadoId, lancamentoId);
        String conferida = "Esta cobrança já foi conferida. O comprovante não pode mais ser mudado.";
        exigirEmAberto(l, conferida, conferida);
        if (l.comprovanteId() != null) {
            jdbc.sql("""
                    UPDATE lancamento SET comprovante_arquivo_id = NULL, atualizado_em = :agora WHERE id = :id
                    """).param("agora", Timestamp.from(relogio.instant())).param("id", lancamentoId).update();
            arquivos.apagar(l.comprovanteId());
        }
        return new Situacao(null, l.informadoEm());
    }

    /** O comprovante de um lançamento do próprio associado, em qualquer estado, enquanto existir. */
    @Transactional(readOnly = true)
    public byte[] doFeirante(long associadoId, long lancamentoId) {
        return imagem(jdbc.sql("""
                SELECT comprovante_arquivo_id FROM lancamento WHERE id = :id AND associado_id = :associado
                """).param("id", lancamentoId).param("associado", associadoId).query((rs, n) -> rs.getObject(1, UUID.class)).list());
    }

    @Transactional(readOnly = true)
    public byte[] daDiretoria(long lancamentoId) {
        return imagem(jdbc.sql("SELECT comprovante_arquivo_id FROM lancamento WHERE id = :id")
                .param("id", lancamentoId).query((rs, n) -> rs.getObject(1, UUID.class)).list());
    }

    /** A lista tem zero linhas (lançamento não achado) ou uma, com o id ou nulo (sem comprovante). */
    private byte[] imagem(List<UUID> referencia) {
        return referencia.stream().filter(Objects::nonNull).findFirst().flatMap(id -> arquivos.imagem(id, Arquivos.Tamanho.GRANDE))
                .orElseThrow(() -> NegocioException.naoEncontrado("Comprovante não encontrado."));
    }

    private Linha bloquearDoAssociado(long associadoId, long lancamentoId) {
        return jdbc.sql("""
                SELECT estado, comprovante_arquivo_id, pagamento_informado_em
                FROM lancamento WHERE id = :id AND associado_id = :associado FOR UPDATE
                """).param("id", lancamentoId).param("associado", associadoId)
                .query((rs, n) -> {
                    Timestamp informado = rs.getTimestamp("pagamento_informado_em");
                    return new Linha(rs.getString("estado"), rs.getObject("comprovante_arquivo_id", UUID.class),
                            informado == null ? null : informado.toInstant());
                })
                .optional()
                .orElseThrow(() -> NegocioException.naoEncontrado("Lançamento não encontrado."));
    }

    private static void exigirEmAberto(Linha l, String sePago, String seCancelado) {
        if (l.estado().equals(EstadoLancamento.PAGO.name())) {
            throw new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_JA_PAGO", sePago);
        }
        if (!l.estado().equals(EstadoLancamento.EM_ABERTO.name())) {
            throw new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_ESTADO_INCOMPATIVEL", seCancelado);
        }
    }
}
