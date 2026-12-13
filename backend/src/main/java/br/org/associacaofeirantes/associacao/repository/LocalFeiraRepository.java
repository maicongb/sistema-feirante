package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface LocalFeiraRepository extends JpaRepository<LocalFeira, Long> {

    @Query("SELECT l FROM LocalFeira l ORDER BY l.ativo DESC, lower(l.nome)")
    List<LocalFeira> listarEmOrdem();

    boolean existsByNomeIgnoreCase(String nome);

    boolean existsByNomeIgnoreCaseAndIdNot(String nome, Long id);

    /** O lugar usado quando um pedido antigo não diz o lugar: o primeiro ativo, pela ordem de criação. */
    Optional<LocalFeira> findFirstByAtivoTrueOrderByIdAsc();
}
