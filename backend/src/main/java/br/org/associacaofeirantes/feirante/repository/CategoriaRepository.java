package br.org.associacaofeirantes.feirante.repository;

import br.org.associacaofeirantes.feirante.domain.Categoria;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CategoriaRepository extends JpaRepository<Categoria, Long> {

    @Query("select c from Categoria c order by c.ordem, c.nome")
    List<Categoria> listarEmOrdem();

    @Query("select c from Categoria c where c.ativa = true order by c.ordem, c.nome")
    List<Categoria> ativasEmOrdem();

    Optional<Categoria> findByNomeIgnoreCase(String nome);

    boolean existsByNomeIgnoreCaseAndIdNot(String nome, Long id);

    @Query("select coalesce(max(c.ordem), 0) from Categoria c")
    int maiorOrdem();
}
