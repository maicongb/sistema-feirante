package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.feirante.service.BancaService;
import br.org.associacaofeirantes.feirante.service.BancaService.BancaDoFeirante;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/feirante/banca")
class BancaController {

    private final BancaService servico;

    BancaController(BancaService servico) {
        this.servico = servico;
    }

    record BancaRequisicao(
            @NotBlank(message = "Informe o nome da banca.") @Size(max = 60, message = "Use até 60 letras.")
            String nome,
            @Size(max = 300, message = "Use até 300 letras.") String descricao,
            @Size(max = 30, message = "Número inválido. Use DDD e número.") String whatsappComercial) {
    }

    record BancaResposta(Long id, String nome, String descricao, String whatsappComercial, boolean visivelNaVitrine,
            String motivoOculta, boolean primeiraAbertura, UUID fotoId) {
        static BancaResposta de(BancaDoFeirante b) {
            return new BancaResposta(b.banca().id(), b.banca().nome(), b.banca().descricao(),
                    b.banca().whatsappComercial(), b.motivoOculta() == null,
                    b.motivoOculta() == null ? null : b.motivoOculta().name(), !b.banca().revisada(),
                    b.banca().fotoArquivoId());
        }
    }

    /** Cria a banca na primeira chamada (D-2). */
    @GetMapping
    BancaResposta minhaBanca(@AuthenticationPrincipal Jwt jwt) {
        return BancaResposta.de(servico.minhaBanca(AssociadoDoToken.de(jwt)));
    }

    @PutMapping
    BancaResposta alterar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody BancaRequisicao r) {
        return BancaResposta.de(servico.alterarBanca(AssociadoDoToken.de(jwt), r.nome(), r.descricao(),
                r.whatsappComercial()));
    }
}
