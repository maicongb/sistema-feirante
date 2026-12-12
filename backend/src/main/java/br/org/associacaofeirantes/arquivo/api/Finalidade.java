package br.org.associacaofeirantes.arquivo.api;

/** Para que serve o arquivo. A planta da feira entra com a fatia dela (F2-S11). */
public enum Finalidade {
    FOTO_PRODUTO, FOTO_BANCA,
    /** F2-S5: foto do associado na carteirinha. Só a Diretoria põe (DF-8); nunca é servida pela vitrine. */
    FOTO_ASSOCIADO,
    /** F2-S4: print do comprovante de pagamento. Guardado sem miniatura (C-7), apagado pela rotina da cobrança. */
    COMPROVANTE,
    /** F2-S6: PDF anexado a um comunicado. Só a Diretoria envia; sempre entregue como download (DF-10). */
    DOCUMENTO_MURAL
}
