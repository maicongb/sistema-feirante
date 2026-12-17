package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/** Quem pode aparecer na vitrine (RN-STA-05) e onde fica na feira. Só dados públicos. */
public interface DiretorioPublico {

    /** Associados com {@code visivel_vitrine} e os boxes vigentes de cada um (lista vazia se não tem box). */
    Map<Long, List<BoxPublico>> visiveis();

    /**
     * {@code local}: o lugar da feira onde fica o box (FI-S2). {@code latitude} e {@code longitude}: a posição do box
     * no mapa, nulas quando ninguém informou. É dado do ponto comercial, não da pessoa.
     */
    record BoxPublico(String numero, String setor, String local, BigDecimal latitude, BigDecimal longitude) {
    }
}
