package br.org.associacaofeirantes.comunicado.service;

import br.org.associacaofeirantes.associacao.api.ContatosDosAssociados;
import br.org.associacaofeirantes.associacao.api.ContatosDosAssociados.Contato;
import br.org.associacaofeirantes.comunicado.domain.SituacaoDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.VigenciaDoComunicado;
import br.org.associacaofeirantes.comunicado.domain.Visibilidade;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc;
import br.org.associacaofeirantes.comunicado.repository.ComunicadoJdbc.Linha;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * F2-S10 (US-52): quantos associados abriram um comunicado interno e quem ainda não abriu, com o telefone, para a
 * Diretoria chamar no WhatsApp. Só lê: nada é gravado ao abrir o painel (C-7).
 */
@Service
public class PainelDeLeitura {

    /** {@code lidos + naoLeram.size() == total}: a contagem e a lista saem da mesma fotografia do banco (P-1). */
    public record Painel(long comunicadoId, String titulo, SituacaoDoComunicado situacao, long lidos, long total,
            List<NaoLeu> naoLeram) {
    }

    /** Só o necessário para chamar: sem status, box, banca nem data (C-4, C-5). */
    public record NaoLeu(long associadoId, String nome, String telefone) {
    }

    private final ComunicadoJdbc repositorio;
    private final ContatosDosAssociados contatos;
    private final Clock relogio;

    PainelDeLeitura(ComunicadoJdbc repositorio, ContatosDosAssociados contatos, Clock relogio) {
        this.repositorio = repositorio;
        this.contatos = contatos;
        this.relogio = relogio;
    }

    /**
     * Interno em qualquer situação (C-3); público dá 409, porque o associado pode ter lido na vitrine sem entrar
     * (C-2). O total são todos os associados, de qualquer status (C-1), como na lista da S8.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Painel painel(long comunicadoId) {
        Linha c = repositorio.buscar(comunicadoId).orElseThrow(ComunicadoService::naoEncontrado);
        if (c.visibilidade() == Visibilidade.PUBLICO) {
            throw new NegocioException(HttpStatus.CONFLICT, "COMUNICADO_PUBLICO",
                    "O painel de leitura é só para comunicados internos.");
        }
        Set<Long> leitores = repositorio.leitores(comunicadoId);
        List<Contato> todos = contatos.todos();
        List<NaoLeu> naoLeram = todos.stream().filter(a -> !leitores.contains(a.id()))
                .map(a -> new NaoLeu(a.id(), a.nome(), a.telefone())).toList();
        return new Painel(c.id(), c.titulo(),
                VigenciaDoComunicado.situacao(c.ativo(), c.validoAte(), relogio.instant()),
                todos.size() - naoLeram.size(), todos.size(), naoLeram);
    }
}
