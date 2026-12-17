package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.push.EnvioDePush;
import br.org.associacaofeirantes.shared.push.InscricoesDePush;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Aviso de reserva nova no celular do feirante (com o app fechado). Cada aparelho se inscreve com o endereço e as
 * chaves que o navegador entrega; o servidor só aceita endereços de serviços de push conhecidos. O associado vem do
 * token.
 */
@RestController
@RequestMapping("/api/v1/feirante/push")
class PushController {

    private final InscricoesDePush inscricoes;
    private final EnvioDePush envio;

    PushController(InscricoesDePush inscricoes, EnvioDePush envio) {
        this.inscricoes = inscricoes;
        this.envio = envio;
    }

    record Chaves(@NotBlank @Size(max = 130) String p256dh, @NotBlank @Size(max = 40) String auth) {
    }

    record InscricaoRequisicao(@NotBlank @Size(max = 500) String endpoint, @NotNull @Valid Chaves chaves) {
    }

    record RemocaoRequisicao(@NotBlank @Size(max = 500) String endpoint) {
    }

    record ChaveResposta(String chavePublica) {
    }

    record TesteResposta(int aparelhos) {
    }

    /** A chave pública do servidor, que o navegador pede para criar a inscrição. 404 se o aviso está desligado. */
    @GetMapping("/chave")
    ChaveResposta chave() {
        if (!envio.ligado()) {
            throw NegocioException.naoEncontrado("Os avisos no celular não estão ligados neste servidor.");
        }
        return new ChaveResposta(envio.chavePublica());
    }

    @PutMapping("/inscricao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void inscrever(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody InscricaoRequisicao r) {
        if (!envio.ligado()) {
            throw NegocioException.naoEncontrado("Os avisos no celular não estão ligados neste servidor.");
        }
        inscricoes.guardar(AssociadoDoToken.de(jwt), r.endpoint(), r.chaves().p256dh(), r.chaves().auth());
    }

    /** POST e não DELETE: o endereço vai no corpo, e nem todo proxy repassa corpo de DELETE. */
    @PostMapping("/inscricao/remocao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remover(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody RemocaoRequisicao r) {
        inscricoes.apagar(AssociadoDoToken.de(jwt), r.endpoint());
    }

    @PostMapping("/teste")
    TesteResposta testar(@AuthenticationPrincipal Jwt jwt) {
        return new TesteResposta(envio.testar(AssociadoDoToken.de(jwt)));
    }
}
