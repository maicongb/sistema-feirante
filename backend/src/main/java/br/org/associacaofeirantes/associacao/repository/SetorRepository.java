package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Setor;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SetorRepository extends JpaRepository<Setor, Long> {

    @Query("select s from Setor s join fetch s.local l order by l.nome, s.ordem, s.nome")
    List<Setor> listarEmOrdem();

    @Query("select s from Setor s join fetch s.local l where l.id = :localId order by s.ordem, s.nome")
    List<Setor> listarDoLugar(@Param("localId") Long localId);

    @Query("select s from Setor s join fetch s.local where s.id = :id")
    Optional<Setor> buscar(@Param("id") Long id);

    /** Nome único por lugar (FI-S2). */
    boolean existsByLocalIdAndNomeIgnoreCase(Long localId, String nome);

    boolean existsByLocalIdAndNomeIgnoreCaseAndIdNot(Long localId, String nome, Long id);
}
