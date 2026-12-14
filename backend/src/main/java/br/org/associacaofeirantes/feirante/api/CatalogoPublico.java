package br.org.associacaofeirantes.feirante.api;

import br.org.associacaofeirantes.shared.util.Pagina;
import br.org.associacaofeirantes.shared.util.Unidade;
import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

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

    /**
     * Se a foto é pública agora (F2-S3, RN-ARQ-04): é a foto de uma banca com produto ativo, ou de um produto ativo,
     * e o dono está entre os visíveis. Não diz se o arquivo existe.
     */
    boolean fotoPublica(UUID arquivoId, Collection<Long> associadosVisiveis);

    record CategoriaPublica(long id, String nome) {
    }

    record BancaPublica(long id, long associadoId, String nome, String descricao, UUID fotoId) {
    }

    record BancaDetalhada(long id, long associadoId, String nome, String descricao, String whatsappComercial,
            List<ProdutoDaBanca> produtos, UUID fotoId) {
    }

    /** {@code preco} e {@code unidade}: os dois ou nenhum (etapa 2 do Pix da banca). */
    record ProdutoDaBanca(long id, String nome, String categoria, String descricaoCurta, String precoInfo,
            BigDecimal preco, Unidade unidade, boolean disponivel, UUID fotoId) {
    }

    record ProdutoPublico(long id, String nome, String categoria, String precoInfo, BigDecimal preco,
            Unidade unidade, boolean disponivel, long bancaId, String bancaNome, UUID fotoId) {
    }
}
