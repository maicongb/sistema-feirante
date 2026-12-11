package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Associado;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AssociadoRepository extends JpaRepository<Associado, Long> {

    boolean existsByTelefone(String telefone);

    boolean existsByTelefoneAndIdNot(String telefone, Long id);

    Optional<Associado> findByUsuarioId(Long usuarioId);

    @Query("select a.id from Associado a where a.visivelVitrine = true")
    List<Long> idsVisiveisNaVitrine();
}
