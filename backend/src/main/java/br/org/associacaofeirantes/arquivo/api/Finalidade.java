package br.org.associacaofeirantes.arquivo.api;

/** Para que serve o arquivo. As outras finalidades da tabela entram com as fatias delas (F2-S6, S11). */
public enum Finalidade {
    FOTO_PRODUTO, FOTO_BANCA,
    /** F2-S5: foto do associado na carteirinha. Só a Diretoria põe (DF-8); nunca é servida pela vitrine. */
    FOTO_ASSOCIADO,
    /** F2-S4: print do comprovante de pagamento. Guardado sem miniatura (C-7), apagado pela rotina da cobrança. */
    COMPROVANTE
}
