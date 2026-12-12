package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Sem {@code senhaInicial}, o servidor gera a senha e a devolve uma vez. */
public record NovaContaRequisicao(
        @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 caracteres.") String nome,
        @NotBlank(message = "Informe o e-mail.") @Email(message = "E-mail inválido.")
        @Size(max = 160, message = "E-mail inválido.") String email,
        @Size(max = 600, message = "Senha inválida.") String senhaInicial) {

    /** Espaços nas pontas do e-mail não contam, como no login. */
    public NovaContaRequisicao {
        email = email == null ? null : email.strip();
    }
}
