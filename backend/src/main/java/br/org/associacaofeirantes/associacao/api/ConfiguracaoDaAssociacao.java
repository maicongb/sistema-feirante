package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;

/** Configuração única da associação, lida pelos outros módulos (cobrança). Só leitura. */
public interface ConfiguracaoDaAssociacao {

    Configuracao atual();

    /**
     * Campos que a Diretoria ainda não preencheu vêm nulos. A tolerância tem padrão de 15 dias. Nome do recebedor e
     * cidade (F2-S8) servem só ao Pix Copia e Cola com valor. Regra e valor por feira (FI-S5) dizem como a
     * mensalidade é calculada; o total é sempre o valor exato, sem arredondar (pedido do usuário em 13/12/2026).
     */
    record Configuracao(BigDecimal valorPadraoBox, Integer diaVencimento, int toleranciaDias, String chavePix,
            String whatsappAssociacao, int limiteReservasPendentes, String pixNomeRecebedor, String pixCidade,
            Regra regraCobranca, BigDecimal valorPorFeira) {
    }

    /**
     * FI-S5: como a mensalidade é calculada. {@code MENSAL_POR_BOX} é a regra de antes (soma dos boxes);
     * {@code POR_DIA} cobra o valor por feira de cada data do mês em que a banca estava marcada para ir;
     * {@code POR_DIA_E_LOCAL} é igual, com o valor próprio de cada lugar quando ele tem um.
     */
    enum Regra {
        MENSAL_POR_BOX, POR_DIA, POR_DIA_E_LOCAL;

        public boolean porDia() {
            return this != MENSAL_POR_BOX;
        }
    }
}
