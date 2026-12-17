package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.BoxesParaCobranca;
import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.Box;
import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.BoxVinculoRepository;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implementa a interface pública da associação para o catálogo e a vitrine. */
@Service
class DiretorioDosAssociados implements DadosDoAssociado, DiretorioPublico, BoxesParaCobranca {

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
        return new Resumo(a.id(), a.nome(), a.status() == StatusAssociado.SUSPENSO, a.visivelVitrine(),
                a.status().valor(), a.inadimplenteDesde());
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> boxes(long associadoId) {
        return vinculos.vigentesDoAssociado(associadoId).stream().map(v -> v.box().numero()).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<BoxPublico>> boxesComSetor(Collection<Long> associadoIds) {
        Map<Long, List<BoxPublico>> resultado = new LinkedHashMap<>();
        if (associadoIds.isEmpty()) {
            return resultado;
        }
        associados.findAllById(associadoIds).forEach(a -> resultado.put(a.id(), new ArrayList<>()));
        for (BoxVinculo v : vinculos.vigentesDosAssociados(associadoIds)) {
            List<BoxPublico> boxes = resultado.get(v.associado().id());
            if (boxes != null) {
                boxes.add(publico(v.box()));
            }
        }
        return resultado;
    }

    @Override
    @Transactional(readOnly = true)
    public List<Resumo> inadimplentesESuspensos() {
        return associados.findByStatusIn(List.of(StatusAssociado.INADIMPLENTE, StatusAssociado.SUSPENSO)).stream()
                .map(DiretorioDosAssociados::resumoDe).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, String> nomes(Collection<Long> associadoIds) {
        Map<Long, String> nomes = new LinkedHashMap<>();
        associados.findAllById(associadoIds).forEach(a -> nomes.put(a.id(), a.nome()));
        return nomes;
    }

    @Override
    @Transactional(readOnly = true)
    public List<AssociadoParaCobranca> todos() {
        Map<Long, List<BoxCobravel>> boxes = new LinkedHashMap<>();
        for (BoxVinculo v : vinculos.vigentesDeBoxesAtivos()) {
            boxes.computeIfAbsent(v.associado().id(), k -> new ArrayList<>())
                    .add(new BoxCobravel(v.box().numero(), v.box().valorIndividual()));
        }
        return associados.findAll().stream()
                .map(a -> new AssociadoParaCobranca(a.id(), a.status() == StatusAssociado.SUSPENSO,
                        boxes.getOrDefault(a.id(), List.of())))
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<BoxPublico>> visiveis() {
        Map<Long, List<BoxPublico>> resultado = new LinkedHashMap<>();
        associados.idsVisiveisNaVitrine().forEach(id -> resultado.put(id, new ArrayList<>()));
        for (BoxVinculo v : vinculos.vigentesDeVisiveisNaVitrine()) {
            List<BoxPublico> boxes = resultado.get(v.associado().id());
            if (boxes != null) {
                boxes.add(publico(v.box()));
            }
        }
        return resultado;
    }

    private static BoxPublico publico(Box b) {
        return new BoxPublico(b.numero(), b.setor().nome(), b.setor().local().nome(), b.latitude(), b.longitude());
    }
}
