package br.org.associacaofeirantes.associacao.api;

import java.time.LocalDate;
import java.util.List;

/**
 * O que a cobrança pode fazer com a situação de um associado. A associação implementa e a cobrança chama: quem
 * grava status, {@code inadimplente_desde}, visibilidade e histórico é a dona da coluna (AR-10).
 */
public interface SituacaoDoAssociado {

    /** Ids dos associados que o sistema pode reavaliar: todos que não estão suspensos (RN-STA-03). */
    List<Long> idsReavaliaveis();

    /**
     * Bloqueia a linha do associado até o fim da transação. Falso se não existe ou está suspenso, e então nada
     * deve ser aplicado.
     */
    boolean bloquear(long associadoId);

    /**
     * Grava o resultado: {@code inadimplenteDesde} nulo devolve {@code ativo}; preenchido marca
     * {@code inadimplente}. Só escreve (e só cria histórico) se algo mudou. Exige a linha já bloqueada.
     */
    Efeito aplicar(long associadoId, LocalDate inadimplenteDesde, boolean visivelNaVitrine);

    enum Efeito {
        NENHUM, FICOU_INADIMPLENTE, VOLTOU_ATIVO, MUDOU_VISIBILIDADE, MUDOU_DESDE
    }
}
