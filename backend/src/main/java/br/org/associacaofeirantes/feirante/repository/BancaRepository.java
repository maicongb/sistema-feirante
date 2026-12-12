package br.org.associacaofeirantes.feirante.repository;

import br.org.associacaofeirantes.feirante.domain.Banca;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BancaRepository extends JpaRepository<Banca, Long> {

    Optional<Banca> findByAssociadoId(Long associadoId);

    /** Todas as bancas, por nome (cartazes da Diretoria, F2-S2). */
    List<Banca> findAllByOrderByNomeBuscaAscIdAsc();
}
