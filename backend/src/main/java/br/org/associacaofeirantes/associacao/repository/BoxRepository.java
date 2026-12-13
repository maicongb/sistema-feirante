package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Box;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BoxRepository extends JpaRepository<Box, Long> {

    @Query("select b from Box b join fetch b.setor s join fetch s.local l order by l.nome, s.ordem, s.nome, b.numero")
    List<Box> listarEmOrdem();

    /** Número único por lugar (FI-S2). */
    boolean existsByLocalIdAndNumeroIgnoreCase(Long localId, String numero);

    boolean existsByLocalIdAndNumeroIgnoreCaseAndIdNot(Long localId, String numero, Long id);

    boolean existsBySetorId(Long setorId);

    /** Trava o box: dois pedidos de vínculo ao mesmo tempo não passam juntos pela checagem. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Box b join fetch b.setor s join fetch s.local where b.id = :id")
    Optional<Box> buscarParaAtualizar(@Param("id") Long id);
}
