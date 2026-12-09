package br.org.associacaofeirantes.associacao.domain;

import java.util.Arrays;

/** Gravado em minúsculas, como no CHECK da tabela. */
public enum StatusAssociado {
    ATIVO("ativo"),
    INADIMPLENTE("inadimplente"),
    SUSPENSO("suspenso");

    private final String valor;

    StatusAssociado(String valor) {
        this.valor = valor;
    }

    public String valor() {
        return valor;
    }

    public static StatusAssociado deValor(String valor) {
        return Arrays.stream(values()).filter(s -> s.valor.equals(valor)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Status desconhecido"));
    }
}
