package br.org.associacaofeirantes.associacao.api;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;

/** O que outros módulos podem saber de um associado: nome e situação, nunca o telefone. */
public interface DadosDoAssociado {

    Optional<Resumo> resumo(long associadoId);

    /** Nome de cada associado pedido (os que não existem ficam de fora). */
    Map<Long, String> nomes(Collection<Long> associadoIds);

    record Resumo(long id, String nome, boolean suspenso, boolean visivelNaVitrine) {
    }
}
