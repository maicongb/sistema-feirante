package br.org.associacaofeirantes.associacao.api;

import java.util.List;

/**
 * Nome e telefone de cada associado, para a Diretoria chamar quem ainda não leu um comunicado (F2-S10, US-52).
 * Fica separada de {@link DadosDoAssociado}, que promete aos outros módulos nunca entregar o telefone; só o painel de
 * leitura da Diretoria usa esta.
 */
public interface ContatosDosAssociados {

    /** Todos os associados, de qualquer status, em ordem alfabética do nome (e pelo id, no empate). */
    List<Contato> todos();

    /** {@code telefone} como está guardado: {@code +55DDDNÚMERO}. */
    record Contato(long id, String nome, String telefone) {
    }
}
