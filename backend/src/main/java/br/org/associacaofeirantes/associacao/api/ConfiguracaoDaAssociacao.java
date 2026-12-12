package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;

/** Configuração única da associação, lida pelos outros módulos (cobrança). Só leitura. */
public interface ConfiguracaoDaAssociacao {

    Configuracao atual();

    /**
     * Campos que a Diretoria ainda não preencheu vêm nulos. A tolerância tem padrão de 15 dias. Nome do recebedor e
     * cidade (F2-S8) servem só ao Pix Copia e Cola com valor.
     */
    record Configuracao(BigDecimal valorPadraoBox, Integer diaVencimento, int toleranciaDias, String chavePix,
            String whatsappAssociacao, int limiteReservasPendentes, String pixNomeRecebedor, String pixCidade) {
    }
}
