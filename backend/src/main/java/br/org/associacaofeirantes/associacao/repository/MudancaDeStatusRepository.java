package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.MudancaDeStatus;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MudancaDeStatusRepository extends JpaRepository<MudancaDeStatus, Long> {

    List<MudancaDeStatus> findByAssociadoIdOrderByCriadoEmDescIdDesc(Long associadoId);
}
