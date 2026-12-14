package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.feirante.api.CatalogoPublico;
import br.org.associacaofeirantes.shared.util.Pagina;
import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import br.org.associacaofeirantes.shared.util.Unidade;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Consultas da vitrine em SQL direto: só leitura, com busca "contém" servida pelo índice trigram (ADR-11). */
@Service
class CatalogoPublicoJdbc implements CatalogoPublico {

    private final JdbcClient jdbc;

    CatalogoPublicoJdbc(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional(readOnly = true)
    public List<CategoriaPublica> categoriasAtivas() {
        return jdbc.sql("SELECT id, nome FROM categoria WHERE ativa ORDER BY ordem, nome")
                .query((rs, i) -> new CategoriaPublica(rs.getLong("id"), rs.getString("nome")))
                .list();
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<BancaPublica> bancas(Collection<Long> associadosVisiveis, String termo, Long categoriaId,
            int page, int size) {
        if (associadosVisiveis.isEmpty()) {
            return new Pagina<>(List.of(), page, size, 0);
        }
        String filtro = """
                FROM banca b
                WHERE b.associado_id IN (:visiveis)
                  AND EXISTS (SELECT 1 FROM produto p WHERE p.banca_id = b.id AND p.ativo
                              AND (CAST(:categoria AS bigint) IS NULL OR p.categoria_id = :categoria))
                  AND (CAST(:termo AS varchar) IS NULL OR b.nome_busca LIKE :termo ESCAPE '\\')
                """;
        String padrao = padrao(termo);
        long total = jdbc.sql("SELECT count(*) " + filtro)
                .param("visiveis", associadosVisiveis).param("categoria", categoriaId).param("termo", padrao)
                .query(Long.class).single();
        List<BancaPublica> itens = jdbc.sql("SELECT b.id, b.associado_id, b.nome, b.descricao, b.foto_arquivo_id " + filtro
                        + " ORDER BY b.nome_busca, b.id LIMIT :limite OFFSET :inicio")
                .param("visiveis", associadosVisiveis).param("categoria", categoriaId).param("termo", padrao)
                .param("limite", size).param("inicio", (long) page * size)
                .query((rs, i) -> new BancaPublica(rs.getLong("id"), rs.getLong("associado_id"), rs.getString("nome"),
                        rs.getString("descricao"), rs.getObject("foto_arquivo_id", UUID.class)))
                .list();
        return new Pagina<>(itens, page, size, total);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<BancaDetalhada> banca(long bancaId, Collection<Long> associadosVisiveis) {
        if (associadosVisiveis.isEmpty()) {
            return Optional.empty();
        }
        List<ProdutoDaBanca> produtos = jdbc.sql("""
                        SELECT p.id, p.nome, c.nome AS categoria, p.descricao_curta, p.preco_info, p.preco,
                               p.unidade, p.disponivel, p.foto_arquivo_id
                        FROM produto p JOIN categoria c ON c.id = p.categoria_id
                        WHERE p.banca_id = :banca AND p.ativo
                        ORDER BY p.disponivel DESC, p.nome_busca, p.id
                        """)
                .param("banca", bancaId)
                .query((rs, i) -> new ProdutoDaBanca(rs.getLong("id"), rs.getString("nome"), rs.getString("categoria"),
                        rs.getString("descricao_curta"), rs.getString("preco_info"), rs.getBigDecimal("preco"),
                        unidade(rs.getString("unidade")), rs.getBoolean("disponivel"),
                        rs.getObject("foto_arquivo_id", UUID.class)))
                .list();
        if (produtos.isEmpty()) {
            return Optional.empty();
        }
        return jdbc.sql("""
                        SELECT id, associado_id, nome, descricao, whatsapp_comercial, foto_arquivo_id FROM banca
                        WHERE id = :banca AND associado_id IN (:visiveis)
                        """)
                .param("banca", bancaId).param("visiveis", associadosVisiveis)
                .query((rs, i) -> new BancaDetalhada(rs.getLong("id"), rs.getLong("associado_id"), rs.getString("nome"),
                        rs.getString("descricao"), rs.getString("whatsapp_comercial"), produtos,
                        rs.getObject("foto_arquivo_id", UUID.class)))
                .optional();
    }

    @Override
    @Transactional(readOnly = true)
    public Pagina<ProdutoPublico> produtos(Collection<Long> associadosVisiveis, String termo, Long categoriaId,
            int page, int size) {
        if (associadosVisiveis.isEmpty()) {
            return new Pagina<>(List.of(), page, size, 0);
        }
        String filtro = """
                FROM produto p
                JOIN banca b ON b.id = p.banca_id
                JOIN categoria c ON c.id = p.categoria_id
                WHERE p.ativo AND b.associado_id IN (:visiveis)
                  AND (CAST(:categoria AS bigint) IS NULL OR p.categoria_id = :categoria)
                  AND (CAST(:termo AS varchar) IS NULL OR p.nome_busca LIKE :termo ESCAPE '\\')
                """;
        String padrao = padrao(termo);
        long total = jdbc.sql("SELECT count(*) " + filtro)
                .param("visiveis", associadosVisiveis).param("categoria", categoriaId).param("termo", padrao)
                .query(Long.class).single();
        List<ProdutoPublico> itens = jdbc.sql("""
                        SELECT p.id, p.nome, c.nome AS categoria, p.preco_info, p.preco, p.unidade, p.disponivel,
                               b.id AS banca_id, b.nome AS banca_nome, p.foto_arquivo_id
                        """ + filtro + " ORDER BY p.disponivel DESC, p.nome_busca, p.id LIMIT :limite OFFSET :inicio")
                .param("visiveis", associadosVisiveis).param("categoria", categoriaId).param("termo", padrao)
                .param("limite", size).param("inicio", (long) page * size)
                .query((rs, i) -> new ProdutoPublico(rs.getLong("id"), rs.getString("nome"), rs.getString("categoria"),
                        rs.getString("preco_info"), rs.getBigDecimal("preco"), unidade(rs.getString("unidade")),
                        rs.getBoolean("disponivel"), rs.getLong("banca_id"),
                        rs.getString("banca_nome"), rs.getObject("foto_arquivo_id", UUID.class)))
                .list();
        return new Pagina<>(itens, page, size, total);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean fotoPublica(UUID arquivoId, Collection<Long> associadosVisiveis) {
        if (associadosVisiveis.isEmpty()) {
            return false;
        }
        return jdbc.sql("""
                        SELECT EXISTS (
                            SELECT 1 FROM banca b
                            WHERE b.foto_arquivo_id = :arquivo AND b.associado_id IN (:visiveis)
                              AND EXISTS (SELECT 1 FROM produto p WHERE p.banca_id = b.id AND p.ativo)
                            UNION ALL
                            SELECT 1 FROM produto p JOIN banca b ON b.id = p.banca_id
                            WHERE p.foto_arquivo_id = :arquivo AND p.ativo AND b.associado_id IN (:visiveis))
                        """)
                .param("arquivo", arquivoId).param("visiveis", associadosVisiveis)
                .query(Boolean.class).single();
    }

    private static String padrao(String termo) {
        return termo == null ? null : TextoDeBusca.padraoContem(TextoDeBusca.normalizar(termo));
    }

    private static Unidade unidade(String texto) {
        return texto == null ? null : Unidade.valueOf(texto);
    }
}
