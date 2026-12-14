package br.org.associacaofeirantes.reserva.web;

import br.org.associacaofeirantes.reserva.domain.AcaoDoFeirante;
import br.org.associacaofeirantes.reserva.service.ReservaFeiranteService;
import br.org.associacaofeirantes.reserva.service.ReservaFeiranteService.Reserva;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Reservas da banca do feirante logado (US-32, US-34). */
@RestController
@RequestMapping("/api/v1/feirante/reservas")
class ReservaFeiranteController {

    private final ReservaFeiranteService servico;

    ReservaFeiranteController(ReservaFeiranteService servico) {
        this.servico = servico;
    }

    @GetMapping
    List<Reserva> listar(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String estado,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate diaFeira) {
        return servico.listar(AssociadoDoToken.de(jwt), estado, diaFeira);
    }

    @GetMapping("/{id}")
    Reserva detalhe(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.detalhe(AssociadoDoToken.de(jwt), id);
    }

    @PostMapping("/{id}/confirmacao")
    Reserva confirmar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.responder(AssociadoDoToken.de(jwt), id, AcaoDoFeirante.CONFIRMAR);
    }

    @PostMapping("/{id}/recusa")
    Reserva recusar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.responder(AssociadoDoToken.de(jwt), id, AcaoDoFeirante.RECUSAR);
    }

    @PostMapping("/{id}/conclusao")
    Reserva concluir(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.responder(AssociadoDoToken.de(jwt), id, AcaoDoFeirante.CONCLUIR);
    }

    /** {@code valor} nulo tira o valor. */
    record ValorRequisicao(BigDecimal valor) {
    }

    /** Pix da banca: o valor que o cliente vai pagar, com desconto se o feirante quiser. */
    @PutMapping("/{id}/valor")
    Reserva definirValor(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @RequestBody ValorRequisicao r) {
        return servico.definirValor(AssociadoDoToken.de(jwt), id, r.valor());
    }

    /** Pix da banca: o feirante conferiu o extrato e marca a reserva como paga. */
    @PostMapping("/{id}/pagamento")
    Reserva marcarPaga(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.marcarPagamento(AssociadoDoToken.de(jwt), id, true);
    }

    /** Desfaz a marca de paga (toque errado). */
    @DeleteMapping("/{id}/pagamento")
    Reserva desfazerPaga(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.marcarPagamento(AssociadoDoToken.de(jwt), id, false);
    }
}
