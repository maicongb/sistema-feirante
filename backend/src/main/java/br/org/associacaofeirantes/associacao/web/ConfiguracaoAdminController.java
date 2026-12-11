package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Configuracao;
import br.org.associacaofeirantes.associacao.service.ConfiguracaoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** US-11: parâmetros de cobrança da associação. */
@RestController
@RequestMapping("/api/v1/admin/configuracao")
class ConfiguracaoAdminController {

    private final ConfiguracaoService servico;

    ConfiguracaoAdminController(ConfiguracaoService servico) {
        this.servico = servico;
    }

    record ConfiguracaoRequisicao(
            @DecimalMin(value = "0.01", message = "O valor precisa ser maior que zero.")
            @Digits(integer = 8, fraction = 2, message = "Use no máximo 2 casas depois da vírgula.")
            BigDecimal valorPadraoBox,
            @Min(value = 1, message = "O vencimento deve ser do dia 1 ao dia 28.")
            @Max(value = 28, message = "O vencimento deve ser do dia 1 ao dia 28.")
            Integer diaVencimento,
            @Min(value = 0, message = "A tolerância deve ser de 0 a 90 dias.")
            @Max(value = 90, message = "A tolerância deve ser de 0 a 90 dias.")
            Integer toleranciaDias,
            @Size(max = 77, message = "A chave Pix pode ter até 77 caracteres.") String chavePix,
            @Size(max = 30, message = "WhatsApp inválido.") String whatsappAssociacao,
            @Min(value = 1, message = "O limite deve ser de pelo menos 1.") Integer limiteReservasPendentes) {
    }

    record ConfiguracaoResposta(BigDecimal valorPadraoBox, Integer diaVencimento, int toleranciaDias,
            String chavePix, String whatsappAssociacao, int limiteReservasPendentes) {
        static ConfiguracaoResposta de(Configuracao c) {
            return new ConfiguracaoResposta(c.valorPadraoBox(), c.diaVencimento(), c.toleranciaDias(),
                    c.chavePix(), c.whatsappAssociacao(), c.limiteReservasPendentes());
        }
    }

    @GetMapping
    ConfiguracaoResposta ler() {
        return ConfiguracaoResposta.de(servico.atual());
    }

    @PutMapping
    ConfiguracaoResposta salvar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ConfiguracaoRequisicao r) {
        return ConfiguracaoResposta.de(servico.atualizar(new ConfiguracaoService.Alteracao(r.valorPadraoBox(),
                r.diaVencimento(), r.toleranciaDias(), r.chavePix(), r.whatsappAssociacao(),
                r.limiteReservasPendentes()), Long.parseLong(jwt.getSubject())));
    }
}
