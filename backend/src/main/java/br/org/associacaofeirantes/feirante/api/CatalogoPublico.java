package br.org.associacaofeirantes.feirante.api;

import br.org.associacaofeirantes.shared.util.Pagina;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * Leituras do catálogo para a vitrine. Quem decide quais associados aparecem é a associação: a vitrine passa
 * esses ids e aqui só entram bancas deles que tenham produto ativo (D-2, RN-STA-05).
 */
public interface CatalogoPublico {

    List<CategoriaPublica> categoriasAtivas();

    /** {@code termo} já vem validado; nulo quando não há busca. Ordem por nome. */
    Pagina<BancaPublica> bancas(Collection<Long> associadosVisiveis, String termo, Long categoriaId, int page,
            int size);

    Optional<BancaDetalhada> banca(long bancaId, Collection<Long> associadosVisiveis);

    /** Disponíveis primeiro, depois por nome. */
    Pagina<ProdutoPublico> produtos(Collection<Long> associadosVisiveis, String termo, Long categoriaId, int page,
            int size);

    record CategoriaPublica(long id, String nome) {
    }

    record BancaPublica(long id, long associadoId, String nome, String descricao) {
    }

    record BancaDetalhada(long id, long associadoId, String nome, String descricao, String whatsappComercial,
            List<ProdutoDaBanca> produtos) {
    }

    record ProdutoDaBanca(long id, String nome, String categoria, String descricaoCurta, String precoInfo,
            boolean disponivel) {
    }

    record ProdutoPublico(long id, String nome, String categoria, String precoInfo, boolean disponivel,
            long bancaId, String bancaNome) {
    }
}
