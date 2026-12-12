package br.org.associacaofeirantes.associacao.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** O que outros módulos podem saber de um associado: nome e situação, nunca o telefone. */
public interface DadosDoAssociado {

    Optional<Resumo> resumo(long associadoId);

    /** Nome de cada associado pedido (os que não existem ficam de fora). */
    Map<Long, String> nomes(Collection<Long> associadoIds);

    /** Números dos boxes vigentes do associado, na ordem da feira. */
    List<String> boxes(long associadoId);

    /**
     * Boxes vigentes de cada associado pedido, com o setor, na ordem da feira (F2-S2, cartaz da banca). Não olha a
     * visibilidade na vitrine; quem não tem box fica com lista vazia e quem não existe fica de fora.
     */
    Map<Long, List<DiretorioPublico.BoxPublico>> boxesComSetor(Collection<Long> associadoIds);

    /**
     * Quem está com status {@code inadimplente} ou {@code suspenso} hoje (F2-S7, resumo do mês). Sem ordem garantida;
     * quem chama ordena. Nunca o telefone.
     */
    List<Resumo> inadimplentesESuspensos();

    record Resumo(long id, String nome, boolean suspenso, boolean visivelNaVitrine, String status,
            LocalDate inadimplenteDesde) {
    }
}
