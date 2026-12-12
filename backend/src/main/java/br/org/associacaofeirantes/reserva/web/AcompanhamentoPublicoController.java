package br.org.associacaofeirantes.reserva.web;

import br.org.associacaofeirantes.reserva.service.AcompanhamentoDaReserva;
import br.org.associacaofeirantes.reserva.service.AcompanhamentoDaReserva.Situacao;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Página de acompanhamento da reserva (US-49, F2-S9), sem login. O limite por IP vem do filtro (regra
 * {@code CONSULTA_RESERVA}); a resposta é de uma pessoa e muda quando o feirante responde, então não fica em cache
 * nenhum (C-7).
 */
@RestController
@RequestMapping("/api/v1/public/reservas")
class AcompanhamentoPublicoController {

    private final AcompanhamentoDaReserva servico;

    AcompanhamentoPublicoController(AcompanhamentoDaReserva servico) {
        this.servico = servico;
    }

    @GetMapping("/{codigo}")
    ResponseEntity<Situacao> consultar(@PathVariable String codigo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.consultar(codigo));
    }
}
