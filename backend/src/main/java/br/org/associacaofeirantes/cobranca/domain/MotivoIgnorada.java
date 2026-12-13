package br.org.associacaofeirantes.cobranca.domain;

/** Por que um associado não recebeu mensalidade na geração. Cada associado cai em um só motivo. */
public enum MotivoIgnorada {
    SUSPENSO, JA_GERADA, SEM_BOX, ISENTO,
    /** FI-S5: na regra por dia, nenhuma data de feira do mês contou para o associado. */
    SEM_FEIRA_NO_MES
}
