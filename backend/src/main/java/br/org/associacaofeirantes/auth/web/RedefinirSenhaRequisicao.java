package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.Size;

/** Sem {@code senhaInicial}, o servidor gera a senha nova e a devolve uma vez. */
public record RedefinirSenhaRequisicao(@Size(max = 600, message = "Senha inválida.") String senhaInicial) {
}
