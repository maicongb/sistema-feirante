package br.org.associacaofeirantes.vitrine.web;

import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.CategoriaPublica;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoDaBanca;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoPublico;
import br.org.associacaofeirantes.shared.util.Pagina;
import br.org.associacaofeirantes.vitrine.service.VitrineService;
import br.org.associacaofeirantes.vitrine.service.VitrineService.BancaCompleta;
import br.org.associacaofeirantes.vitrine.service.VitrineService.BancaResumo;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Leituras públicas da vitrine, sem login. Cabeçalhos de cache e limite por IP vêm dos filtros. */
@RestController
@RequestMapping("/api/v1/public")
class VitrineController {

    private final VitrineService servico;

    VitrineController(VitrineService servico) {
        this.servico = servico;
    }

    record BoxResposta(String numero, String setor, String local) {
        static List<BoxResposta> de(List<BoxPublico> boxes) {
            return boxes == null ? List.of()
                    : boxes.stream().map(b -> new BoxResposta(b.numero(), b.setor(), b.local())).toList();
        }
    }

    record BancaResumoResposta(long id, String nome, String descricao, List<BoxResposta> boxes, UUID fotoId) {
        static BancaResumoResposta de(BancaResumo b) {
            return new BancaResumoResposta(b.id(), b.nome(), b.descricao(), BoxResposta.de(b.boxes()), b.fotoId());
        }
    }

    record ProdutoDaBancaResposta(long id, String nome, String categoria, String descricaoCurta, String precoInfo,
            boolean disponivel, UUID fotoId) {
        static ProdutoDaBancaResposta de(ProdutoDaBanca p) {
            return new ProdutoDaBancaResposta(p.id(), p.nome(), p.categoria(), p.descricaoCurta(), p.precoInfo(),
                    p.disponivel(), p.fotoId());
        }
    }

    record BancaResposta(long id, String nome, String descricao, List<BoxResposta> boxes, String whatsappComercial,
            List<ProdutoDaBancaResposta> produtos, boolean aceitaReserva, UUID fotoId) {
        static BancaResposta de(BancaCompleta b) {
            return new BancaResposta(b.id(), b.nome(), b.descricao(), BoxResposta.de(b.boxes()), b.whatsappComercial(),
                    b.produtos().stream().map(ProdutoDaBancaResposta::de).toList(), b.aceitaReserva(), b.fotoId());
        }
    }

    record BancaDoProduto(long id, String nome) {
    }

    record ProdutoResposta(long id, String nome, String categoria, String precoInfo, boolean disponivel,
            BancaDoProduto banca, UUID fotoId) {
        static ProdutoResposta de(ProdutoPublico p) {
            return new ProdutoResposta(p.id(), p.nome(), p.categoria(), p.precoInfo(), p.disponivel(),
                    new BancaDoProduto(p.bancaId(), p.bancaNome()), p.fotoId());
        }
    }

    record CategoriaResposta(long id, String nome) {
    }

    @GetMapping("/categorias")
    List<CategoriaResposta> categorias() {
        return servico.categorias().stream().map((CategoriaPublica c) -> new CategoriaResposta(c.id(), c.nome()))
                .toList();
    }

    @GetMapping("/bancas")
    Pagina<BancaResumoResposta> bancas(@RequestParam(required = false) String q,
            @RequestParam(required = false) Long categoriaId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return servico.bancas(q, categoriaId, page, size).mapear(BancaResumoResposta::de);
    }

    @GetMapping("/bancas/{id}")
    BancaResposta banca(@PathVariable long id) {
        return BancaResposta.de(servico.banca(id));
    }

    @GetMapping("/produtos")
    Pagina<ProdutoResposta> produtos(@RequestParam(required = false) String q,
            @RequestParam(required = false) Long categoriaId, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return servico.produtos(q, categoriaId, page, size).mapear(ProdutoResposta::de);
    }
}
