package br.org.associacaofeirantes.associacao.api;

import java.util.Optional;

/** O que outros módulos podem saber de um associado: nome e situação, nunca o telefone. */
public interface DadosDoAssociado {

    Optional<Resumo> resumo(long associadoId);

    record Resumo(long id, String nome, boolean suspenso, boolean visivelNaVitrine) {
    }
}
