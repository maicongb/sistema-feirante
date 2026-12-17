package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.associacao.api.AgendaDasBancas.DiaDaBanca;
import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.feirante.domain.Banca;
import br.org.associacaofeirantes.feirante.repository.BancaRepository;
import br.org.associacaofeirantes.feirante.repository.ProdutoRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cartaz da banca com QR Code (F2-S2, US-42). Só leitura: o que vai no papel é o que a página pública da banca já
 * mostra (nome, box e setor), mais se ela aparece na vitrine agora. Nome e telefone do associado não saem daqui.
 * Uma folha por lugar (docs/plano-cartaz-varios-lugares.md): cada folha leva só os dias e os boxes daquele lugar.
 */
@Service
public class CartazService {

    private final BancaService bancas;
    private final BancaRepository repositorio;
    private final ProdutoRepository produtos;
    private final DadosDoAssociado associados;
    private final AgendaDasBancas agenda;

    CartazService(BancaService bancas, BancaRepository repositorio, ProdutoRepository produtos,
            DadosDoAssociado associados, AgendaDasBancas agenda) {
        this.bancas = bancas;
        this.repositorio = repositorio;
        this.produtos = produtos;
        this.associados = associados;
        this.agenda = agenda;
    }

    /** {@code boxes}: todos os boxes, de todos os lugares (como antes). {@code folhas}: uma por lugar. */
    public record CartazDaBanca(long bancaId, String nome, List<BoxPublico> boxes, List<Folha> folhas,
            boolean visivelNaVitrine) {
    }

    /**
     * Uma folha do cartaz: o lugar, os dias da banca lá e os boxes dela lá. {@code local} vazio só quando a banca não
     * tem box nem dia (uma folha só, como antes) ou quando o dia da semana não tem lugar.
     */
    public record Folha(String local, List<Dia> dias, List<BoxPublico> boxes) {
    }

    /** {@code desde}: só quando o dia começa depois de hoje. {@code ate}: quando tem data para acabar. */
    public record Dia(int diaSemana, LocalDate desde, LocalDate ate) {
    }

    /**
     * Agrupa por lugar, na ordem da semana do primeiro dia de cada lugar; lugares só com box vêm depois, na ordem dos
     * boxes. Sem box nem dia, uma folha sem lugar.
     */
    static List<Folha> folhas(List<DiaDaBanca> dias, List<BoxPublico> boxes) {
        Set<String> lugares = new LinkedHashSet<>();
        dias.forEach(d -> lugares.add(d.localNome()));
        boxes.forEach(b -> lugares.add(b.local()));
        if (lugares.isEmpty()) {
            return List.of(new Folha(null, List.of(), List.of()));
        }
        List<Folha> resultado = new ArrayList<>();
        for (String lugar : lugares) {
            List<Dia> daqui = dias.stream().filter(d -> Objects.equals(d.localNome(), lugar))
                    .map(d -> new Dia(d.diaSemana(), d.desde(), d.ate())).toList();
            List<BoxPublico> boxesDaqui = boxes.stream().filter(b -> Objects.equals(b.local(), lugar)).toList();
            resultado.add(new Folha(lugar, daqui, boxesDaqui));
        }
        return List.copyOf(resultado);
    }

    /** O cartaz do próprio feirante. Cria a banca na primeira abertura, como "Minha banca" (D-2). */
    @Transactional
    public CartazDaBanca doFeirante(long associadoId) {
        BancaService.BancaDoFeirante b = bancas.minhaBanca(associadoId);
        List<BoxPublico> boxes = associados.boxesComSetor(List.of(associadoId)).getOrDefault(associadoId, List.of());
        return new CartazDaBanca(b.banca().id(), b.banca().nome(), boxes, folhas(agenda.dias(associadoId), boxes),
                b.motivoOculta() == null);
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
        Map<Long, List<DiaDaBanca>> dias = agenda.dias(donos);
        Set<Long> comProduto = new HashSet<>(produtos.bancasComProdutoAtivo(lista.stream().map(Banca::id).toList()));
        return lista.stream()
                .map(b -> {
                    List<BoxPublico> dele = boxes.getOrDefault(b.associadoId(), List.of());
                    return new CartazDaBanca(b.id(), b.nome(), dele,
                            folhas(dias.getOrDefault(b.associadoId(), List.of()), dele),
                            comProduto.contains(b.id()) && visivel(b.associadoId()));
                })
                .toList();
    }

    private boolean visivel(long associadoId) {
        return associados.resumo(associadoId).map(DadosDoAssociado.Resumo::visivelNaVitrine).orElse(false);
    }
}
