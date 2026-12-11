package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AssociadoRepository extends JpaRepository<Associado, Long> {

    boolean existsByTelefone(String telefone);

    boolean existsByTelefoneAndIdNot(String telefone, Long id);

    Page<Associado> findByStatus(StatusAssociado status, Pageable pagina);

    Page<Associado> findByIdIn(Collection<Long> ids, Pageable pagina);

    Page<Associado> findByIdInAndStatus(Collection<Long> ids, StatusAssociado status, Pageable pagina);

    Optional<Associado> findByUsuarioId(Long usuarioId);

    @Query("select a.id from Associado a where a.visivelVitrine = true")
    List<Long> idsVisiveisNaVitrine();
}
