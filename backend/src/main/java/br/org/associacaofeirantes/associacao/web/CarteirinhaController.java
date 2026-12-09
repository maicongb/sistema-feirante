package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.service.AssociadoService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** INV-4: o associado vem sempre do token. Não existe parâmetro de id. */
@RestController
@RequestMapping("/api/v1/feirante/carteirinha")
class CarteirinhaController {

    private final AssociadoService servico;

    CarteirinhaController(AssociadoService servico) {
        this.servico = servico;
    }

    /** A lista existe e vem vazia na S1. A S2 a preenche sem mudar o contrato. */
    record BoxResposta(String numero, String setor) {
    }

    record CarteirinhaResposta(String nome, String telefone, String status, List<BoxResposta> boxes,
            Instant atualizadoEm) {
    }

    @GetMapping
    CarteirinhaResposta carteirinha(@AuthenticationPrincipal Jwt jwt) {
        Object claim = jwt.getClaim("associadoId");
        if (!(claim instanceof Number associadoId)) {
            throw new NegocioException(HttpStatus.NOT_FOUND, "NAO_ENCONTRADO", "Carteirinha não encontrada.");
        }
        Associado a = servico.carteirinha(associadoId.longValue());
        return new CarteirinhaResposta(a.nome(), a.telefone(), a.status().valor(), List.of(),
                servico.relogio().instant());
    }
}
