package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeiraDataExcecaoRepository extends JpaRepository<FeiraDataExcecao, Long> {

    List<FeiraDataExcecao> findAllByDataBetweenOrderByDataAsc(LocalDate de, LocalDate ate);

    List<FeiraDataExcecao> findAllByDataGreaterThanEqualOrderByDataAsc(LocalDate de);

    Optional<FeiraDataExcecao> findByData(LocalDate data);

    boolean existsByData(LocalDate data);

    boolean existsByLocalId(Long localId);
}
