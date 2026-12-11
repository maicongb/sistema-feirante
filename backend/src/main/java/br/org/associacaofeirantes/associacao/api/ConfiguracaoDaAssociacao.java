package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;

/** Configuração única da associação, lida pelos outros módulos (cobrança). Só leitura. */
public interface ConfiguracaoDaAssociacao {

    Configuracao atual();

    /** Campos que a Diretoria ainda não preencheu vêm nulos. A tolerância tem padrão de 15 dias. */
    record Configuracao(BigDecimal valorPadraoBox, Integer diaVencimento, int toleranciaDias, String chavePix,
            String whatsappAssociacao, int limiteReservasPendentes) {
    }
}
