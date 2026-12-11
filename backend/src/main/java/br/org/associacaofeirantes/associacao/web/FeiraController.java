package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.service.FeiraService;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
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

    record DiaResposta(int diaSemana, String abertura, String fechamento, boolean ativo) {
        static DiaResposta de(FeiraDia d) {
            return new DiaResposta(d.diaSemana(), d.abertura().format(HORA), d.fechamento().format(HORA), d.ativo());
        }
    }

    record DiaPublico(int diaSemana, String abertura, String fechamento) {
        static DiaPublico de(FeiraDia d) {
            return new DiaPublico(d.diaSemana(), d.abertura().format(HORA), d.fechamento().format(HORA));
        }
    }

    record ProximaFeiraResposta(LocalDate data, int diaSemana, String abertura, String fechamento) {
    }

    /** {@code proximaFeira} não vem quando nenhum dia está ativo. */
    record FeiraPublicaResposta(List<DiaPublico> dias, ProximaFeiraResposta proximaFeira) {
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
        ProximaFeiraResposta proxima = p.proxima()
                .map(f -> new ProximaFeiraResposta(f.data(), f.dia().diaSemana(), f.dia().abertura().format(HORA),
                        f.dia().fechamento().format(HORA)))
                .orElse(null);
        return new FeiraPublicaResposta(p.diasAtivos().stream().map(DiaPublico::de).toList(), proxima);
    }
}
