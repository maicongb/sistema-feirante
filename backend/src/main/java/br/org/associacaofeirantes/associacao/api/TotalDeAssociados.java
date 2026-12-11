package br.org.associacaofeirantes.associacao.api;

/**
 * Quantos associados têm acesso ao aplicativo (qualquer status, inclusive suspenso). A associação define a
 * interface para os comunicados mostrarem "lido por N de M" sem depender dos internos dela (AR-10).
 */
public interface TotalDeAssociados {

    long total();
}
