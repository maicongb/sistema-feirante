package br.org.associacaofeirantes.associacao.repository;

import br.org.associacaofeirantes.associacao.domain.Participacao;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ParticipacaoRepository extends JpaRepository<Participacao, Long> {

    List<Participacao> findAllByAssociadoIdOrderByDiaSemanaAscInicioAsc(Long associadoId);

    List<Participacao> findAllByAssociadoIdInOrderByDiaSemanaAscInicioAsc(Collection<Long> associadoIds);

    List<Participacao> findAllByAssociadoIdAndDiaSemana(Long associadoId, short diaSemana);
}
