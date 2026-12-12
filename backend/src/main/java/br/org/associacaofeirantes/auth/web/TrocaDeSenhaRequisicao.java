package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** O tamanho fino (10 a 128) é da {@code PoliticaDeSenha}; aqui só um teto contra corpo exagerado. */
public record TrocaDeSenhaRequisicao(
        @NotBlank(message = "Informe a senha atual.") @Size(max = 600, message = "Senha inválida.") String senhaAtual,
        @NotBlank(message = "Informe a senha nova.") @Size(max = 600, message = "Senha inválida.") String senhaNova) {
}
