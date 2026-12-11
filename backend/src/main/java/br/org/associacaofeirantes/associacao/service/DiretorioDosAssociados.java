package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.BoxVinculoRepository;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implementa a interface pública da associação para o catálogo e a vitrine. */
@Service
class DiretorioDosAssociados implements DadosDoAssociado, DiretorioPublico {

    private final AssociadoRepository associados;
    private final BoxVinculoRepository vinculos;

    DiretorioDosAssociados(AssociadoRepository associados, BoxVinculoRepository vinculos) {
        this.associados = associados;
        this.vinculos = vinculos;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Resumo> resumo(long associadoId) {
        return associados.findById(associadoId).map(DiretorioDosAssociados::resumoDe);
    }

    private static Resumo resumoDe(Associado a) {
        return new Resumo(a.id(), a.nome(), a.status() == StatusAssociado.SUSPENSO, a.visivelVitrine());
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<BoxPublico>> visiveis() {
        Map<Long, List<BoxPublico>> resultado = new LinkedHashMap<>();
        associados.idsVisiveisNaVitrine().forEach(id -> resultado.put(id, new ArrayList<>()));
        for (BoxVinculo v : vinculos.vigentesDeVisiveisNaVitrine()) {
            List<BoxPublico> boxes = resultado.get(v.associado().id());
            if (boxes != null) {
                boxes.add(new BoxPublico(v.box().numero(), v.box().setor().nome()));
            }
        }
        return resultado;
    }
}
