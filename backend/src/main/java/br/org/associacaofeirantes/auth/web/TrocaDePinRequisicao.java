package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record TrocaDePinRequisicao(
        @NotBlank(message = "Informe o PIN atual.") @Size(max = 20, message = "PIN inválido.") String pinAtual,
        @NotBlank(message = "Informe o novo PIN.")
        @Pattern(regexp = "\\d{6}", message = "O PIN precisa ter 6 números.") String pinNovo) {
}
