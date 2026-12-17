package br.org.associacaofeirantes.vitrine.web;

import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.CategoriaPublica;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoDaBanca;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoPublico;
import br.org.associacaofeirantes.shared.util.Pagina;
import br.org.associacaofeirantes.vitrine.service.VitrineService;
import br.org.associacaofeirantes.vitrine.service.VitrineService.BancaCompleta;
import br.org.associacaofeirantes.vitrine.service.VitrineService.BancaResumo;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Leituras públicas da vitrine, sem login. Cabeçalhos de cache e limite por IP vêm dos filtros. */
@RestController
@RequestMapping("/api/v1/public")
class VitrineController {

    private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

    private final VitrineService servico;

    VitrineController(VitrineService servico) {
        this.servico = servico;
    }

    /** {@code latitude} e {@code longitude}: a posição do box no mapa, só quando o feirante informou. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record BoxResposta(String numero, String setor, String local, BigDecimal latitude, BigDecimal longitude) {
        static List<BoxResposta> de(List<BoxPublico> boxes) {
            return boxes == null ? List.of()
                    : boxes.stream().map(b -> new BoxResposta(b.numero(), b.setor(), b.local(), b.latitude(),
                            b.longitude())).toList();
        }
    }

    record BancaResumoResposta(long id, String nome, String descricao, List<BoxResposta> boxes, UUID fotoId) {
        static BancaResumoResposta de(BancaResumo b) {
            return new BancaResumoResposta(b.id(), b.nome(), b.descricao(), BoxResposta.de(b.boxes()), b.fotoId());
        }
    }

    /** {@code preco} e {@code unidade}: os dois ou nenhum; a tela escreve "R$ 8,50 o kg" (etapa 2 do Pix). */
    record ProdutoDaBancaResposta(long id, String nome, String categoria, String descricaoCurta, String precoInfo,
            BigDecimal preco, String unidade, boolean disponivel, UUID fotoId) {
        static ProdutoDaBancaResposta de(ProdutoDaBanca p) {
            return new ProdutoDaBancaResposta(p.id(), p.nome(), p.categoria(), p.descricaoCurta(), p.precoInfo(),
                    p.preco(), p.unidade() == null ? null : p.unidade().name(), p.disponivel(), p.fotoId());
        }
    }

    /** Onde fica o lugar: o endereço pode faltar (a tela monta o link do mapa a partir dele). */
    record LocalResposta(String nome, String endereco) {
        static LocalResposta de(String nome, String endereco) {
            return nome == null ? null : new LocalResposta(nome, endereco);
        }
    }

    /** Um dia da banca na semana (FI-S4): o lugar de costume e os boxes dela lá. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record OndeResposta(int diaSemana, LocalResposta local, List<BoxResposta> boxes, LocalDate desde,
            LocalDate ate) {
        static OndeResposta de(VitrineService.Onde o) {
            return new OndeResposta(o.dia().diaSemana(), LocalResposta.de(o.dia().localNome(), o.dia().localEndereco()),
                    BoxResposta.de(o.boxes()), o.dia().desde(), o.dia().ate());
        }
    }

    /** A próxima data da banca na feira, com o lugar e os horários. */
    record ProximaDataResposta(LocalDate data, int diaSemana, String abertura, String fechamento,
            LocalResposta local) {
    }

    /** {@code proximaData} não vem quando a banca não tem feira aberta pela frente. */
    record BancaResposta(long id, String nome, String descricao, List<BoxResposta> boxes, String whatsappComercial,
            List<ProdutoDaBancaResposta> produtos, boolean aceitaReserva, UUID fotoId, List<OndeResposta> onde,
            ProximaDataResposta proximaData) {
        static BancaResposta de(BancaCompleta b) {
            ProximaDataResposta proxima = b.proximaData()
                    .map(d -> new ProximaDataResposta(d.data(), d.data().getDayOfWeek().getValue(),
                            d.abertura().format(HORA), d.fechamento().format(HORA),
                            LocalResposta.de(d.localNome(), d.localEndereco())))
                    .orElse(null);
            return new BancaResposta(b.id(), b.nome(), b.descricao(), BoxResposta.de(b.boxes()), b.whatsappComercial(),
                    b.produtos().stream().map(ProdutoDaBancaResposta::de).toList(), b.aceitaReserva(), b.fotoId(),
                    b.onde().stream().map(OndeResposta::de).toList(), proxima);
        }
    }

    record BancaDoProduto(long id, String nome) {
    }

    record ProdutoResposta(long id, String nome, String categoria, String precoInfo, BigDecimal preco,
            String unidade, boolean disponivel, BancaDoProduto banca, UUID fotoId) {
        static ProdutoResposta de(ProdutoPublico p) {
            return new ProdutoResposta(p.id(), p.nome(), p.categoria(), p.precoInfo(), p.preco(),
                    p.unidade() == null ? null : p.unidade().name(), p.disponivel(),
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

    /** {@code data} (FI-S4): só as bancas que estão na feira nessa data. */
    @GetMapping("/bancas")
    Pagina<BancaResumoResposta> bancas(@RequestParam(required = false) String q,
            @RequestParam(required = false) Long categoriaId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate data,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return servico.bancas(q, categoriaId, data, page, size).mapear(BancaResumoResposta::de);
    }

    @GetMapping("/bancas/{id}")
    BancaResposta banca(@PathVariable long id) {
        return BancaResposta.de(servico.banca(id));
    }

    @GetMapping("/produtos")
    Pagina<ProdutoResposta> produtos(@RequestParam(required = false) String q,
            @RequestParam(required = false) Long categoriaId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate data,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return servico.produtos(q, categoriaId, data, page, size).mapear(ProdutoResposta::de);
    }
}
