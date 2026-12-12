package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AssociadoRepository extends JpaRepository<Associado, Long> {

    boolean existsByTelefone(String telefone);

    boolean existsByTelefoneAndIdNot(String telefone, Long id);

    Page<Associado> findByStatus(StatusAssociado status, Pageable pagina);

    Page<Associado> findByIdIn(Collection<Long> ids, Pageable pagina);

    Page<Associado> findByIdInAndStatus(Collection<Long> ids, StatusAssociado status, Pageable pagina);

    Optional<Associado> findByUsuarioId(Long usuarioId);

    /** F2-S7: inadimplentes e suspensos de hoje. */
    List<Associado> findByStatusIn(Collection<StatusAssociado> status);

    @Query("select a.id from Associado a where a.visivelVitrine = true")
    List<Long> idsVisiveisNaVitrine();

    /** Bloqueia a linha (FOR UPDATE) para a reavaliação da inadimplência. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Associado a where a.id = :id")
    Optional<Associado> bloquearPorId(@Param("id") Long id);

    @Query("select a.id from Associado a where a.status <> :status order by a.id")
    List<Long> idsDiferentesDe(@Param("status") StatusAssociado status);
}
