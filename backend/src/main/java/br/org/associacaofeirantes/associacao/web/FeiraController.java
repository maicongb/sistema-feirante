package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.service.FeiraService;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dias de feira. A leitura pública mora aqui por enquanto (só dias ativos e a próxima feira); quando a
 * vitrine (S3) nascer, ela pode passar a servir este endereço.
 */
@RestController
class FeiraController {

    private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

    private final FeiraService servico;

    FeiraController(FeiraService servico) {
        this.servico = servico;
    }

    record DiaResposta(int diaSemana, String abertura, String fechamento, boolean ativo, Long localId) {
        static DiaResposta de(FeiraDia d) {
            return new DiaResposta(d.diaSemana(), d.abertura().format(HORA), d.fechamento().format(HORA), d.ativo(),
                    d.localId());
        }
    }

    /** Onde a feira acontece (FI-S1). O endereço pode faltar; a tela monta o link do mapa a partir dele. */
    record LocalPublico(String nome, String endereco) {
        static LocalPublico de(Long id, Map<Long, LocalFeira> lugares) {
            LocalFeira l = id == null ? null : lugares.get(id);
            return l == null ? null : new LocalPublico(l.nome(), l.endereco());
        }
    }

    record DiaPublico(int diaSemana, String abertura, String fechamento, LocalPublico local) {
        static DiaPublico de(FeiraDia d, Map<Long, LocalFeira> lugares) {
            return new DiaPublico(d.diaSemana(), d.abertura().format(HORA), d.fechamento().format(HORA),
                    LocalPublico.de(d.localId(), lugares));
        }
    }

    record ProximaFeiraResposta(LocalDate data, int diaSemana, String abertura, String fechamento,
            LocalPublico local) {
    }

    /** Data cancelada ({@code CANCELADA}) ou em outro lugar ({@code OUTRO_LOCAL}, com o lugar). */
    record MudancaPublica(LocalDate data, int diaSemana, String tipo, LocalPublico local) {
        static MudancaPublica de(FeiraDataExcecao e, Map<Long, LocalFeira> lugares) {
            return new MudancaPublica(e.data(), e.data().getDayOfWeek().getValue(), e.tipo().name(),
                    LocalPublico.de(e.localId(), lugares));
        }
    }

    /** Uma data com feira nos próximos dias, para a vitrine filtrar as bancas (FI-S4). */
    record DataPublica(LocalDate data, int diaSemana, String abertura, String fechamento, LocalPublico local) {
        static DataPublica de(FeiraService.DataDeFeira d, Map<Long, LocalFeira> lugares) {
            return new DataPublica(d.data(), d.dia().diaSemana(), d.dia().abertura().format(HORA),
                    d.dia().fechamento().format(HORA), LocalPublico.de(d.localId(), lugares));
        }
    }

    /** {@code proximaFeira} não vem quando nenhum dia está ativo. */
    record FeiraPublicaResposta(List<DiaPublico> dias, ProximaFeiraResposta proximaFeira,
            List<MudancaPublica> mudancas, List<DataPublica> datas) {
    }

    @GetMapping("/api/v1/admin/feira/dias")
    List<DiaResposta> listar() {
        return servico.listar().stream().map(DiaResposta::de).toList();
    }

    @PutMapping("/api/v1/admin/feira/dias")
    List<DiaResposta> substituir(@AuthenticationPrincipal Jwt jwt, @RequestBody List<FeiraService.DiaPedido> dias) {
        return servico.substituir(dias, Long.parseLong(jwt.getSubject())).stream().map(DiaResposta::de).toList();
    }

    @GetMapping("/api/v1/public/feira")
    FeiraPublicaResposta publica() {
        FeiraService.Publica p = servico.publica();
        Map<Long, LocalFeira> lugares = p.lugares();
        ProximaFeiraResposta proxima = p.proxima()
                .map(f -> new ProximaFeiraResposta(f.data(), f.dia().diaSemana(), f.dia().abertura().format(HORA),
                        f.dia().fechamento().format(HORA), LocalPublico.de(f.localId(), lugares)))
                .orElse(null);
        return new FeiraPublicaResposta(p.diasAtivos().stream().map(d -> DiaPublico.de(d, lugares)).toList(), proxima,
                p.mudancas().stream().map(m -> MudancaPublica.de(m, lugares)).toList(),
                p.datas().stream().map(d -> DataPublica.de(d, lugares)).toList());
    }
}
