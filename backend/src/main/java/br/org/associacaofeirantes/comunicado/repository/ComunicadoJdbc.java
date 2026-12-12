package br.org.associacaofeirantes.comunicado.repository;

import br.org.associacaofeirantes.comunicado.domain.SituacaoDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.Visibilidade;
import br.org.associacaofeirantes.shared.util.Pagina;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Acesso a {@code comunicado} e {@code comunicado_leitura}. A vigência é sempre condição da consulta. */
@Repository
public class ComunicadoJdbc {

    private static final String VIGENTE = "c.ativo AND (c.valido_ate IS NULL OR :agora < c.valido_ate)";

    /** F2-S6: o documento vem com o tamanho, lido da tabela {@code arquivo} sem trazer o conteúdo. */
    private static final String COLUNAS = "c.id, c.titulo, c.texto, c.visibilidade, c.publicado_em, c.valido_ate,"
            + " c.ativo, c.documento_arquivo_id,"
            + " (SELECT a.tamanho_bytes FROM arquivo a WHERE a.id = c.documento_arquivo_id) AS documento_bytes";

    public record Linha(long id, String titulo, String texto, Visibilidade visibilidade, Instant publicadoEm,
            Instant validoAte, boolean ativo, long leituras, boolean lido, UUID documentoId, Long documentoBytes) {
    }

    private final JdbcClient jdbc;

    ComunicadoJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static Linha linha(ResultSet rs, int n) throws SQLException {
        Timestamp validoAte = rs.getTimestamp("valido_ate");
        return new Linha(rs.getLong("id"), rs.getString("titulo"), rs.getString("texto"),
                Visibilidade.valueOf(rs.getString("visibilidade")), rs.getTimestamp("publicado_em").toInstant(),
                validoAte == null ? null : validoAte.toInstant(), rs.getBoolean("ativo"),
                hasColumn(rs, "leituras") ? rs.getLong("leituras") : 0,
                hasColumn(rs, "lido") && rs.getBoolean("lido"), rs.getObject("documento_arquivo_id", UUID.class),
                rs.getObject("documento_bytes") == null ? null : rs.getLong("documento_bytes"));
    }

    private static boolean hasColumn(ResultSet rs, String nome) throws SQLException {
        var meta = rs.getMetaData();
        for (int i = 1; i <= meta.getColumnCount(); i++) {
            if (nome.equalsIgnoreCase(meta.getColumnLabel(i))) {
                return true;
            }
        }
        return false;
    }

    public long inserir(String titulo, String texto, Visibilidade visibilidade, Instant publicadoEm,
            Instant validoAte, long autorUsuarioId) {
        return jdbc.sql("""
                INSERT INTO comunicado (titulo, texto, visibilidade, publicado_em, valido_ate, autor_usuario_id)
                VALUES (:titulo, :texto, :visibilidade, :publicadoEm, :validoAte, :autor) RETURNING id
                """)
                .param("titulo", titulo).param("texto", texto).param("visibilidade", visibilidade.name())
                .param("publicadoEm", Timestamp.from(publicadoEm))
                .param("validoAte", validoAte == null ? null : Timestamp.from(validoAte), Types.TIMESTAMP)
                .param("autor", autorUsuarioId).query(Long.class).single();
    }

    public Optional<Linha> buscar(long id) {
        return jdbc.sql("SELECT " + COLUNAS + ", (SELECT count(*) FROM comunicado_leitura l"
                + " WHERE l.comunicado_id = c.id) AS leituras FROM comunicado c WHERE c.id = :id")
                .param("id", id).query(ComunicadoJdbc::linha).optional();
    }

    public void atualizar(long id, String titulo, String texto, Visibilidade visibilidade, Instant validoAte) {
        jdbc.sql("UPDATE comunicado SET titulo = :titulo, texto = :texto, visibilidade = :visibilidade,"
                + " valido_ate = :validoAte WHERE id = :id")
                .param("titulo", titulo).param("texto", texto).param("visibilidade", visibilidade.name())
                .param("validoAte", validoAte == null ? null : Timestamp.from(validoAte), Types.TIMESTAMP)
                .param("id", id).update();
    }

    /** Retirar tira o documento junto (C-3); quem chama apaga o arquivo depois. */
    public void retirar(long id) {
        jdbc.sql("UPDATE comunicado SET ativo = false, documento_arquivo_id = NULL WHERE id = :id")
                .param("id", id).update();
    }

    /**
     * Trava a linha até o fim da transação: duas pessoas da Diretoria anexando ou retirando ao mesmo tempo esperam
     * uma a outra, e nenhum arquivo fica solto.
     */
    public Optional<Linha> bloquear(long id) {
        return jdbc.sql("SELECT " + COLUNAS + " FROM comunicado c WHERE c.id = :id FOR UPDATE OF c")
                .param("id", id).query(ComunicadoJdbc::linha).optional();
    }

    /** F2-S6: troca a referência do documento; nulo tira. */
    public void trocarDocumento(long id, UUID documento) {
        jdbc.sql("UPDATE comunicado SET documento_arquivo_id = :documento WHERE id = :id")
                .param("documento", documento, Types.OTHER).param("id", id).update();
    }

    /**
     * O documento de um comunicado vigente. Com {@code soPublico}, só de comunicado público: o filtro de quem pode
     * baixar está no SQL, como na lista pública.
     */
    public Optional<UUID> documentoVigente(long id, Instant agora, boolean soPublico) {
        return jdbc.sql("SELECT c.documento_arquivo_id FROM comunicado c WHERE c.id = :id AND "
                + "c.documento_arquivo_id IS NOT NULL AND " + VIGENTE
                + (soPublico ? " AND c.visibilidade = 'PUBLICO'" : ""))
                .param("id", id).param("agora", Timestamp.from(agora)).query(UUID.class).optional();
    }

    /** Lista da Diretoria, do mais recente ao mais antigo, com a contagem de leituras. Filtro nulo = todos. */
    public Pagina<Linha> listar(SituacaoDoComunicado filtro, Instant agora, int pagina, int tamanho) {
        String onde = filtro == null ? "TRUE" : switch (filtro) {
            case VIGENTE -> VIGENTE;
            case VENCIDO -> "c.ativo AND c.valido_ate IS NOT NULL AND :agora >= c.valido_ate";
            case RETIRADO -> "NOT c.ativo";
        };
        Timestamp agoraTs = Timestamp.from(agora);
        long total = jdbc.sql("SELECT count(*) FROM comunicado c WHERE " + onde)
                .param("agora", agoraTs).query(Long.class).single();
        List<Linha> itens = jdbc.sql("SELECT " + COLUNAS + ", (SELECT count(*) FROM comunicado_leitura l"
                + " WHERE l.comunicado_id = c.id) AS leituras FROM comunicado c WHERE " + onde
                + " ORDER BY c.publicado_em DESC, c.id DESC LIMIT :limite OFFSET :deslocamento")
                .param("agora", agoraTs).param("limite", tamanho).param("deslocamento", (long) pagina * tamanho)
                .query(ComunicadoJdbc::linha).list();
        return new Pagina<>(itens, pagina, tamanho, total);
    }

    /** Vigentes (internos e públicos) com a marca "lido" do associado. */
    public List<Linha> vigentesParaAssociado(long associadoId, Instant agora, int limite) {
        return jdbc.sql("SELECT " + COLUNAS + ", EXISTS (SELECT 1 FROM comunicado_leitura l"
                + " WHERE l.comunicado_id = c.id AND l.associado_id = :associado) AS lido"
                + " FROM comunicado c WHERE " + VIGENTE
                + " ORDER BY c.publicado_em DESC, c.id DESC LIMIT :limite")
                .param("associado", associadoId).param("agora", Timestamp.from(agora)).param("limite", limite)
                .query(ComunicadoJdbc::linha).list();
    }

    /** Só PUBLICO e vigentes: o filtro de visibilidade está no SQL, não na tela. */
    public List<Linha> publicosVigentes(Instant agora, int limite) {
        return jdbc.sql("SELECT " + COLUNAS + " FROM comunicado c WHERE c.visibilidade = 'PUBLICO' AND "
                + VIGENTE + " ORDER BY c.publicado_em DESC, c.id DESC LIMIT :limite")
                .param("agora", Timestamp.from(agora)).param("limite", limite).query(ComunicadoJdbc::linha).list();
    }

    public boolean vigente(long id, Instant agora) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM comunicado c WHERE c.id = :id AND " + VIGENTE + ")")
                .param("id", id).param("agora", Timestamp.from(agora)).query(Boolean.class).single();
    }

    /** F2-S10: os associados que abriram o comunicado (uma linha por associado, pela chave composta). */
    public Set<Long> leitores(long comunicadoId) {
        return new HashSet<>(jdbc.sql("SELECT associado_id FROM comunicado_leitura WHERE comunicado_id = :id")
                .param("id", comunicadoId).query(Long.class).list());
    }

    /** Idempotente: a segunda marca mantém a data da primeira (chave primária composta). */
    public void marcarLido(long comunicadoId, long associadoId, Instant agora) {
        jdbc.sql("INSERT INTO comunicado_leitura (comunicado_id, associado_id, lido_em)"
                + " VALUES (:comunicado, :associado, :lidoEm) ON CONFLICT DO NOTHING")
                .param("comunicado", comunicadoId).param("associado", associadoId)
                .param("lidoEm", Timestamp.from(agora)).update();
    }
}
