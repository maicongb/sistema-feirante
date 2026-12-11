package br.org.associacaofeirantes.associacao.api;

/**
 * Recalcula a inadimplência a partir dos lançamentos. A cobrança implementa e a associação chama depois de mudar
 * o status pela Diretoria ou a tolerância. Sempre na transação de quem chama.
 */
public interface ReavaliadorDeInadimplencia {

    void reavaliar(long associadoId);

    /** Todos os não suspensos. */
    void reavaliarTodos();
}
