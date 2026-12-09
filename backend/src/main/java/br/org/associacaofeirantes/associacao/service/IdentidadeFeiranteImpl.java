package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.auth.api.IdentidadeFeirante;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class IdentidadeFeiranteImpl implements IdentidadeFeirante {

    private final AssociadoRepository associados;

    IdentidadeFeiranteImpl(AssociadoRepository associados) {
        this.associados = associados;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Long> associadoId(long usuarioId) {
        return associados.findByUsuarioId(usuarioId).map(Associado::id);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> nome(long usuarioId) {
        return associados.findByUsuarioId(usuarioId).map(Associado::nome);
    }
}
