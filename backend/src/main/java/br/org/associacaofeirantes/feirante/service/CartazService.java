package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.feirante.domain.Banca;
import br.org.associacaofeirantes.feirante.repository.BancaRepository;
import br.org.associacaofeirantes.feirante.repository.ProdutoRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cartaz da banca com QR Code (F2-S2, US-42). Só leitura: o que vai no papel é o que a página pública da banca já
 * mostra (nome, box e setor), mais se ela aparece na vitrine agora. Nome e telefone do associado não saem daqui.
 */
@Service
public class CartazService {

    private final BancaService bancas;
    private final BancaRepository repositorio;
    private final ProdutoRepository produtos;
    private final DadosDoAssociado associados;

    CartazService(BancaService bancas, BancaRepository repositorio, ProdutoRepository produtos,
            DadosDoAssociado associados) {
        this.bancas = bancas;
        this.repositorio = repositorio;
        this.produtos = produtos;
        this.associados = associados;
    }

    public record CartazDaBanca(long bancaId, String nome, List<BoxPublico> boxes, boolean visivelNaVitrine) {
    }

    /** O cartaz do próprio feirante. Cria a banca na primeira abertura, como "Minha banca" (D-2). */
    @Transactional
    public CartazDaBanca doFeirante(long associadoId) {
        BancaService.BancaDoFeirante b = bancas.minhaBanca(associadoId);
        List<BoxPublico> boxes = associados.boxesComSetor(List.of(associadoId)).getOrDefault(associadoId, List.of());
        return new CartazDaBanca(b.banca().id(), b.banca().nome(), boxes, b.motivoOculta() == null);
    }

    /**
     * Cartazes das bancas que já existem, por nome (C-2: a Diretoria não cria banca). Com {@code associadoId}, só a
     * banca daquele associado; lista vazia se ele ainda não abriu "Minha banca".
     */
    @Transactional(readOnly = true)
    public List<CartazDaBanca> daDiretoria(Long associadoId) {
        List<Banca> lista = associadoId == null ? repositorio.findAllByOrderByNomeBuscaAscIdAsc()
                : repositorio.findByAssociadoId(associadoId).map(List::of).orElse(List.of());
        if (lista.isEmpty()) {
            return List.of();
        }
        List<Long> donos = lista.stream().map(Banca::associadoId).toList();
        Map<Long, List<BoxPublico>> boxes = associados.boxesComSetor(donos);
        Set<Long> comProduto = new HashSet<>(produtos.bancasComProdutoAtivo(lista.stream().map(Banca::id).toList()));
        return lista.stream()
                .map(b -> new CartazDaBanca(b.id(), b.nome(), boxes.getOrDefault(b.associadoId(), List.of()),
                        comProduto.contains(b.id()) && visivel(b.associadoId())))
                .toList();
    }

    private boolean visivel(long associadoId) {
        return associados.resumo(associadoId).map(DadosDoAssociado.Resumo::visivelNaVitrine).orElse(false);
    }
}
