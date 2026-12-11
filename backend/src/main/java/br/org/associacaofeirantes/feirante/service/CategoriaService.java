package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.feirante.domain.Categoria;
import br.org.associacaofeirantes.feirante.repository.CategoriaRepository;
import br.org.associacaofeirantes.feirante.repository.ProdutoRepository;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Categorias da vitrine, mantidas pela Diretoria (US-37). Remover é desativar. */
@Service
public class CategoriaService {

    private final CategoriaRepository categorias;
    private final ProdutoRepository produtos;
    private final AuditoriaService auditoria;

    CategoriaService(CategoriaRepository categorias, ProdutoRepository produtos, AuditoriaService auditoria) {
        this.categorias = categorias;
        this.produtos = produtos;
        this.auditoria = auditoria;
    }

    public record CategoriaComUso(Categoria categoria, long produtosAtivos) {
    }

    @Transactional(readOnly = true)
    public List<CategoriaComUso> listar() {
        Map<Long, Long> uso = new HashMap<>();
        for (Object[] linha : produtos.contarAtivosPorCategoria()) {
            uso.put((Long) linha[0], (Long) linha[1]);
        }
        return categorias.listarEmOrdem().stream()
                .map(c -> new CategoriaComUso(c, uso.getOrDefault(c.id(), 0L)))
                .toList();
    }

    @Transactional
    public CategoriaComUso criar(String nome, long autorUsuarioId) {
        String nomeLimpo = nome.trim();
        int fim = categorias.maiorOrdem() + 1;
        Optional<Categoria> existente = categorias.findByNomeIgnoreCase(nomeLimpo);
        Categoria categoria;
        if (existente.isPresent()) {
            categoria = existente.get();
            if (categoria.ativa()) {
                throw categoriaRepetida();
            }
            categoria.reativar(nomeLimpo, fim);
        } else {
            categoria = Categoria.nova(nomeLimpo, fim);
        }
        categoria = categorias.saveAndFlush(categoria);
        auditoria.registrar("categoria", categoria.id(), "CATEGORIA_CRIADA", autorUsuarioId, Map.of());
        return new CategoriaComUso(categoria, produtos.countByCategoriaIdAndAtivoTrue(categoria.id()));
    }

    @Transactional
    public CategoriaComUso renomear(long categoriaId, String nome, long autorUsuarioId) {
        Categoria categoria = buscar(categoriaId);
        String nomeLimpo = nome.trim();
        if (categorias.existsByNomeIgnoreCaseAndIdNot(nomeLimpo, categoria.id())) {
            throw categoriaRepetida();
        }
        categoria.renomear(nomeLimpo);
        categorias.saveAndFlush(categoria);
        auditoria.registrar("categoria", categoria.id(), "CATEGORIA_ALTERADA", autorUsuarioId, Map.of());
        return new CategoriaComUso(categoria, produtos.countByCategoriaIdAndAtivoTrue(categoria.id()));
    }

    /** Categoria com produto ativo não sai: o feirante troca a categoria antes (US-37). */
    @Transactional
    public void desativar(long categoriaId, long autorUsuarioId) {
        Categoria categoria = buscar(categoriaId);
        if (!categoria.ativa()) {
            return;
        }
        long emUso = produtos.countByCategoriaIdAndAtivoTrue(categoria.id());
        if (emUso > 0) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "CATEGORIA_EM_USO",
                    "Esta categoria tem " + emUso + (emUso == 1 ? " produto" : " produtos")
                            + ". Peça aos feirantes para trocar a categoria desses produtos antes de remover.",
                    Map.of("produtosAtivos", emUso));
        }
        categoria.desativar();
        categorias.saveAndFlush(categoria);
        auditoria.registrar("categoria", categoria.id(), "CATEGORIA_DESATIVADA", autorUsuarioId, Map.of());
    }

    private Categoria buscar(long categoriaId) {
        return categorias.findById(categoriaId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Categoria não encontrada."));
    }

    private static NegocioException categoriaRepetida() {
        return new NegocioException(HttpStatus.CONFLICT, "CATEGORIA_JA_CADASTRADA", "Já existe uma categoria com esse nome.");
    }
}
