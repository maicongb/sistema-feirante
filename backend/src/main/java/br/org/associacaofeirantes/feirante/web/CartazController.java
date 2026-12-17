package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.feirante.service.CartazService;
import br.org.associacaofeirantes.feirante.service.CartazService.CartazDaBanca;
import br.org.associacaofeirantes.feirante.service.CartazService.Folha;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Cartaz da banca com QR Code (F2-S2, US-42): o do próprio feirante e os de todas as bancas para a Diretoria. */
@RestController
class CartazController {

    private final CartazService servico;

    CartazController(CartazService servico) {
        this.servico = servico;
    }

    /** {@code folhas}: uma por lugar, com os dias e os boxes de lá; {@code boxes} continua com todos. */
    record CartazResposta(long bancaId, String nome, List<BoxPublico> boxes, List<Folha> folhas,
            boolean visivelNaVitrine) {
        static CartazResposta de(CartazDaBanca c) {
            return new CartazResposta(c.bancaId(), c.nome(), c.boxes(), c.folhas(), c.visivelNaVitrine());
        }
    }

    @GetMapping("/api/v1/feirante/banca/cartaz")
    CartazResposta doFeirante(@AuthenticationPrincipal Jwt jwt) {
        return CartazResposta.de(servico.doFeirante(AssociadoDoToken.de(jwt)));
    }

    @GetMapping("/api/v1/admin/cartazes")
    List<CartazResposta> daDiretoria(@RequestParam(required = false) Long associadoId) {
        return servico.daDiretoria(associadoId).stream().map(CartazResposta::de).toList();
    }
}
