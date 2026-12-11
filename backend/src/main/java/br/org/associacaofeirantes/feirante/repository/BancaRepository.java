package br.org.associacaofeirantes.feirante.repository;

import br.org.associacaofeirantes.feirante.domain.Banca;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BancaRepository extends JpaRepository<Banca, Long> {

    Optional<Banca> findByAssociadoId(Long associadoId);
}
