package br.org.associacaofeirantes.associacao.api;

import java.util.List;
import java.util.Map;

/** Quem pode aparecer na vitrine (RN-STA-05) e onde fica na feira. Só dados públicos. */
public interface DiretorioPublico {

    /** Associados com {@code visivel_vitrine} e os boxes vigentes de cada um (lista vazia se não tem box). */
    Map<Long, List<BoxPublico>> visiveis();

    /** {@code local}: o lugar da feira onde fica o box (FI-S2). */
    record BoxPublico(String numero, String setor, String local) {
    }
}
