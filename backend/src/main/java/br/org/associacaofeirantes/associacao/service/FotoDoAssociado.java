package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.Finalidade;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Foto do associado na carteirinha (F2-S5, US-07, DF-8). Só a Diretoria põe, troca e remove; o feirante vê só a
 * própria, pela carteirinha. Nunca há endereço público: a foto só sai por estas leituras, com {@code no-store}, e
 * sempre na miniatura (C-2), que é o que fica no aparelho do feirante.
 */
@Service
public class FotoDoAssociado {

    private final AssociadoRepository associados;
    private final Arquivos arquivos;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    FotoDoAssociado(AssociadoRepository associados, Arquivos arquivos, AuditoriaService auditoria, Clock relogio) {
        this.associados = associados;
        this.arquivos = arquivos;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /**
     * Regrava e guarda a foto, troca a referência e apaga a anterior, tudo na mesma transação: imagem recusada não
     * muda nada. A auditoria guarda quem pôs, sem nada da imagem (C-4).
     */
    @Transactional
    public void colocar(long associadoId, long usuarioId, byte[] imagem) {
        Associado associado = bloquear(associadoId);
        UUID nova = arquivos.guardarFoto(Finalidade.FOTO_ASSOCIADO, imagem, usuarioId);
        UUID antiga = associado.trocarFoto(nova, relogio.instant());
        associados.saveAndFlush(associado);
        apagarSeHouver(antiga);
        auditoria.registrar("associado", associado.id(), "FOTO_COLOCADA", usuarioId,
                Map.of("troca", antiga != null));
    }

    /** Sem foto, responde igual e não registra nada. */
    @Transactional
    public void remover(long associadoId, long usuarioId) {
        Associado associado = bloquear(associadoId);
        if (associado.fotoArquivoId() == null) {
            return;
        }
        UUID antiga = associado.trocarFoto(null, relogio.instant());
        associados.saveAndFlush(associado);
        apagarSeHouver(antiga);
        auditoria.registrar("associado", associado.id(), "FOTO_REMOVIDA", usuarioId, Map.of());
    }

    /** A foto de qualquer associado, para a ficha da Diretoria. */
    @Transactional(readOnly = true)
    public byte[] daDiretoria(long associadoId) {
        return miniatura(buscar(associadoId));
    }

    /** A foto do próprio associado (o id vem do token, INV-4), para a carteirinha. */
    @Transactional(readOnly = true)
    public byte[] doFeirante(long associadoId) {
        return miniatura(associados.findById(associadoId)
                .orElseThrow(FotoDoAssociado::fotoNaoEncontrada));
    }

    private byte[] miniatura(Associado associado) {
        return Optional.ofNullable(associado.fotoArquivoId())
                .flatMap(id -> arquivos.imagem(id, Arquivos.Tamanho.MINIATURA))
                .orElseThrow(FotoDoAssociado::fotoNaoEncontrada);
    }

    /** Depois do {@code saveAndFlush}: a referência já saiu, então a chave estrangeira deixa apagar. */
    private void apagarSeHouver(UUID arquivo) {
        if (arquivo != null) {
            arquivos.apagar(arquivo);
        }
    }

    /** Duas pessoas da Diretoria trocando a foto ao mesmo tempo: uma espera a outra, e nenhum arquivo fica solto. */
    private Associado bloquear(long associadoId) {
        return associados.bloquearPorId(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
    }

    private Associado buscar(long associadoId) {
        return associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
    }

    private static NegocioException fotoNaoEncontrada() {
        return NegocioException.naoEncontrado("Foto não encontrada.");
    }
}
