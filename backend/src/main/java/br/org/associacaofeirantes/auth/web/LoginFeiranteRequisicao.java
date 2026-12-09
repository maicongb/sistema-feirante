package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginFeiranteRequisicao(
        @NotBlank(message = "Informe o telefone.") @Size(max = 30, message = "Telefone inválido.") String telefone,
        @NotBlank(message = "Informe o PIN.") @Size(max = 20, message = "PIN inválido.") String pin) {
}
