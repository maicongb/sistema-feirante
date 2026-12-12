package br.org.associacaofeirantes.feirante.repository;

import br.org.associacaofeirantes.feirante.domain.Produto;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProdutoRepository extends JpaRepository<Produto, Long> {

    /** Produtos ativos da banca: disponíveis primeiro, depois por nome. */
    @Query("""
            select p from Produto p join fetch p.categoria
            where p.bancaId = :bancaId and p.ativo = true
            order by p.disponivel desc, p.nomeBusca, p.id
            """)
    List<Produto> ativosDaBanca(@Param("bancaId") Long bancaId);

    @Query("select p from Produto p join fetch p.categoria where p.id = :id and p.bancaId = :bancaId and p.ativo = true")
    Optional<Produto> ativoDaBanca(@Param("id") Long id, @Param("bancaId") Long bancaId);

    boolean existsByBancaIdAndNomeBuscaAndAtivoTrue(Long bancaId, String nomeBusca);

    boolean existsByBancaIdAndNomeBuscaAndAtivoTrueAndIdNot(Long bancaId, String nomeBusca, Long id);

    boolean existsByBancaIdAndAtivoTrue(Long bancaId);

    /** Ids, entre os pedidos, das bancas com pelo menos um produto ativo (cartazes da Diretoria, F2-S2). */
    @Query("select distinct p.bancaId from Produto p where p.bancaId in :bancaIds and p.ativo = true")
    List<Long> bancasComProdutoAtivo(@Param("bancaIds") Collection<Long> bancaIds);

    long countByCategoriaIdAndAtivoTrue(Long categoriaId);

    /** Pares {@code [categoriaId, total]} de produtos ativos. */
    @Query("select p.categoria.id, count(p) from Produto p where p.ativo = true group by p.categoria.id")
    List<Object[]> contarAtivosPorCategoria();
}
