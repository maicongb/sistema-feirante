package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.Ausencia;
import br.org.associacaofeirantes.associacao.service.DiasDaBancaService;
import br.org.associacaofeirantes.associacao.service.DiasDaBancaService.DiaDaBanca;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Dias da banca e "não vai nesta data" (FI-S3). Fica sob /admin/**: só a Diretoria marca (DD-3, DI-1). */
@RestController
@RequestMapping("/api/v1/admin/associados/{associadoId}")
class DiasDaBancaAdminController {

    private final DiasDaBancaService servico;

    DiasDaBancaAdminController(DiasDaBancaService servico) {
        this.servico = servico;
    }

    record DiaRequisicao(Integer diaSemana, LocalDate inicio) {
    }

    record FimRequisicao(LocalDate fim) {
    }

    record AusenciaRequisicao(LocalDate data) {
    }

    /** {@code local} é o lugar de costume daquele dia da semana; {@code diaAtivo} é falso se a feira deixou de ter o dia. */
    record DiaResposta(Long id, int diaSemana, LocalDate inicio, LocalDate fim, boolean diaAtivo, Long localId,
            String local) {
        static DiaResposta de(DiaDaBanca d) {
            return new DiaResposta(d.participacao().id(), d.participacao().diaSemana(), d.participacao().inicio(),
                    d.participacao().fim(), d.feiraDia() != null && d.feiraDia().ativo(),
                    d.local() == null ? null : d.local().id(), d.local() == null ? null : d.local().nome());
        }
    }

    record AusenciaResposta(Long id, LocalDate data, int diaSemana) {
        static AusenciaResposta de(Ausencia a) {
            return new AusenciaResposta(a.id(), a.data(), a.data().getDayOfWeek().getValue());
        }
    }

    @GetMapping("/participacoes")
    List<DiaResposta> participacoes(@PathVariable long associadoId) {
        return servico.participacoes(associadoId).stream().map(DiaResposta::de).toList();
    }

    @PostMapping("/participacoes")
    ResponseEntity<DiaResposta> marcarDia(@AuthenticationPrincipal Jwt jwt, @PathVariable long associadoId,
            @RequestBody DiaRequisicao r) {
        DiaDaBanca d = servico.marcarDia(associadoId, r.diaSemana(), r.inicio(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(DiaResposta.de(d));
    }

    @PutMapping("/participacoes/{participacaoId}/fim")
    DiaResposta encerrarDia(@AuthenticationPrincipal Jwt jwt, @PathVariable long associadoId,
            @PathVariable long participacaoId, @RequestBody FimRequisicao r) {
        return DiaResposta.de(servico.encerrarDia(associadoId, participacaoId, r.fim(),
                Long.parseLong(jwt.getSubject())));
    }

    /** Desfaz o encerramento (o fim some). Só enquanto o último dia não passou e o dia não foi marcado de novo. */
    @DeleteMapping("/participacoes/{participacaoId}/fim")
    DiaResposta reabrirDia(@AuthenticationPrincipal Jwt jwt, @PathVariable long associadoId,
            @PathVariable long participacaoId) {
        return DiaResposta.de(servico.reabrirDia(associadoId, participacaoId, Long.parseLong(jwt.getSubject())));
    }

    @GetMapping("/ausencias")
    List<AusenciaResposta> ausencias(@PathVariable long associadoId) {
        return servico.ausencias(associadoId).stream().map(AusenciaResposta::de).toList();
    }

    @PostMapping("/ausencias")
    ResponseEntity<AusenciaResposta> marcarAusencia(@AuthenticationPrincipal Jwt jwt, @PathVariable long associadoId,
            @RequestBody AusenciaRequisicao r) {
        Ausencia a = servico.marcarAusencia(associadoId, r.data(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(AusenciaResposta.de(a));
    }

    @DeleteMapping("/ausencias/{ausenciaId}")
    ResponseEntity<Void> apagarAusencia(@AuthenticationPrincipal Jwt jwt, @PathVariable long associadoId,
            @PathVariable long ausenciaId) {
        servico.apagarAusencia(associadoId, ausenciaId, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }
}
