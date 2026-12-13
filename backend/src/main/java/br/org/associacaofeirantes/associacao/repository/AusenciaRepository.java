package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Ausencia;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AusenciaRepository extends JpaRepository<Ausencia, Long> {

    List<Ausencia> findAllByAssociadoIdAndDataGreaterThanEqualOrderByDataAsc(Long associadoId, LocalDate desde);

    boolean existsByAssociadoIdAndData(Long associadoId, LocalDate data);

    List<Ausencia> findAllByData(LocalDate data);
}
