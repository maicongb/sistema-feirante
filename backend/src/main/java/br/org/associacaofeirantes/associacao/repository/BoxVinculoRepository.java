package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BoxVinculoRepository extends JpaRepository<BoxVinculo, Long> {

    @Query("select v from BoxVinculo v join fetch v.associado where v.box.id = :boxId and v.fim is null")
    Optional<BoxVinculo> vigenteDoBox(@Param("boxId") Long boxId);

    /** Boxes vigentes do associado, na ordem da feira: setor e depois número. */
    @Query("""
            select v from BoxVinculo v join fetch v.box b join fetch b.setor s join fetch s.local l
            where v.associado.id = :associadoId and v.fim is null
            order by l.nome, s.ordem, s.nome, b.numero
            """)
    List<BoxVinculo> vigentesDoAssociado(@Param("associadoId") Long associadoId);

    /** Boxes vigentes dos associados pedidos, na ordem da feira (cartaz da banca, F2-S2). */
    @Query("""
            select v from BoxVinculo v join fetch v.associado a join fetch v.box b join fetch b.setor s join fetch s.local l
            where v.fim is null and a.id in :ids
            order by l.nome, s.ordem, s.nome, b.numero
            """)
    List<BoxVinculo> vigentesDosAssociados(@Param("ids") Collection<Long> ids);

    /** Boxes vigentes de quem aparece na vitrine, na ordem da feira. */
    @Query("""
            select v from BoxVinculo v join fetch v.associado a join fetch v.box b join fetch b.setor s join fetch s.local l
            where v.fim is null and a.visivelVitrine = true
            order by l.nome, s.ordem, s.nome, b.numero
            """)
    List<BoxVinculo> vigentesDeVisiveisNaVitrine();

    /** Boxes ativos com vínculo aberto, para a cobrança. */
    @Query("""
            select v from BoxVinculo v join fetch v.associado join fetch v.box b
            where v.fim is null and b.ativo = true
            order by b.numero
            """)
    List<BoxVinculo> vigentesDeBoxesAtivos();

    @Query("select v from BoxVinculo v join fetch v.associado where v.fim is null")
    List<BoxVinculo> todosVigentes();
}
