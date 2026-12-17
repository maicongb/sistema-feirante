package br.org.associacaofeirantes.reserva.web;

import br.org.associacaofeirantes.reserva.service.AcompanhamentoDaReserva;
import br.org.associacaofeirantes.reserva.service.AcompanhamentoDaReserva.Situacao;
import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import br.org.associacaofeirantes.shared.aovivo.RespostaAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Página de acompanhamento da reserva (US-49, F2-S9), sem login. O limite por IP vem do filtro (regra
 * {@code CONSULTA_RESERVA}); a resposta é de uma pessoa e muda quando o feirante responde, então não fica em cache
 * nenhum (C-7).
 */
@RestController
@RequestMapping("/api/v1/public/reservas")
class AcompanhamentoPublicoController {

    private static final int ABAS_POR_RESERVA = 3;

    private final AcompanhamentoDaReserva servico;
    private final CanaisAoVivo canais;

    AcompanhamentoPublicoController(AcompanhamentoDaReserva servico, CanaisAoVivo canais) {
        this.servico = servico;
        this.canais = canais;
    }

    @GetMapping("/{codigo}")
    ResponseEntity<Situacao> consultar(@PathVariable String codigo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.consultar(codigo));
    }

    /**
     * Canal ao vivo de quem acompanha a reserva: avisa quando o feirante responde ou marca o pagamento, sem dado
     * nenhum; a tela busca de novo a situação. Só abre para um código que existe (404 como na consulta, e conta no
     * mesmo limite por IP). No máximo 3 abas por reserva (a mais antiga sai).
     */
    @GetMapping("/{codigo}/eventos")
    ResponseEntity<SseEmitter> eventos(@PathVariable String codigo) {
        Situacao situacao = servico.consultar(codigo);
        return RespostaAoVivo.de(canais.abrirSubstituindo(Topicos.reserva(situacao.codigo()), ABAS_POR_RESERVA));
    }
}
