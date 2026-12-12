package br.org.associacaofeirantes.auth.web;

import jakarta.validation.constraints.NotNull;

public record ContaAtivaRequisicao(@NotNull(message = "Informe se a conta fica ativa.") Boolean ativa) {
}
