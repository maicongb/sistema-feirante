package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginDiretoriaRequisicao(
        @NotBlank(message = "Informe o e-mail.") @Size(max = 160, message = "E-mail inválido.") String email,
        @NotBlank(message = "Informe a senha.") @Size(max = 200, message = "Senha inválida.") String senha) {
}
