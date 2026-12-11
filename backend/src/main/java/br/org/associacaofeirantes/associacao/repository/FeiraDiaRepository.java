package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeiraDiaRepository extends JpaRepository<FeiraDia, Long> {

    List<FeiraDia> findAllByOrderByDiaSemanaAsc();
}
