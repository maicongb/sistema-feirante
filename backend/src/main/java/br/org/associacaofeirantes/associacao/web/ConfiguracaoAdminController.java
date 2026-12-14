package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Configuracao;
import br.org.associacaofeirantes.associacao.service.ConfiguracaoService;
import br.org.associacaofeirantes.shared.util.ChavePix;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** US-11: parâmetros de cobrança da associação. Desde a F2-S8, também o nome do recebedor e a cidade do Pix com valor. */
@RestController
@RequestMapping("/api/v1/admin/configuracao")
class ConfiguracaoAdminController {

    private final ConfiguracaoService servico;

    ConfiguracaoAdminController(ConfiguracaoService servico) {
        this.servico = servico;
    }

    /** Campo desconhecido é ignorado: um app antigo ainda manda {@code arredondarParaBaixo}, tirado em 13/12/2026. */
    @JsonIgnoreProperties(ignoreUnknown = true)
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
            @Min(value = 1, message = "O limite deve ser de pelo menos 1.") Integer limiteReservasPendentes,
            @Size(max = 100, message = "O nome do recebedor pode ter até 25 caracteres.") String pixNomeRecebedor,
            @Size(max = 100, message = "A cidade pode ter até 15 caracteres.") String pixCidade,
            @Size(max = 20, message = "Escolha a regra de cobrança.") String regraCobranca,
            @DecimalMin(value = "0.01", message = "O valor precisa ser maior que zero.")
            @Digits(integer = 8, fraction = 2, message = "Use no máximo 2 casas depois da vírgula.")
            BigDecimal valorPorFeira,
            @Size(max = 200, message = "Senha inválida.") String senhaAtual) {
    }

    record ConfiguracaoResposta(BigDecimal valorPadraoBox, Integer diaVencimento, int toleranciaDias,
            String chavePix, String whatsappAssociacao, int limiteReservasPendentes, String pixNomeRecebedor,
            String pixCidade, PixComValor pixComValor, String regraCobranca, BigDecimal valorPorFeira) {
        static ConfiguracaoResposta de(Configuracao c) {
            return new ConfiguracaoResposta(c.valorPadraoBox(), c.diaVencimento(), c.toleranciaDias(),
                    c.chavePix(), c.whatsappAssociacao(), c.limiteReservasPendentes(), c.pixNomeRecebedor(),
                    c.pixCidade(), PixComValor.de(c), c.regraCobranca().name(), c.valorPorFeira());
        }
    }

    /**
     * F2-S8 (C-11): se o Pix Copia e Cola com valor está ligado e, se está, como a chave vai dentro do código. As
     * pendências são {@code SEM_CHAVE}, {@code CHAVE_NAO_RECONHECIDA}, {@code SEM_NOME} e {@code SEM_CIDADE}.
     */
    record PixComValor(boolean ativo, ChavePix.Tipo tipoChave, String chaveNoCodigo, List<String> pendencias) {
        static PixComValor de(Configuracao c) {
            List<String> pendencias = new ArrayList<>();
            var chave = ChavePix.reconhecer(c.chavePix());
            if (c.chavePix() == null) {
                pendencias.add("SEM_CHAVE");
            } else if (chave.isEmpty()) {
                pendencias.add("CHAVE_NAO_RECONHECIDA");
            }
            if (c.pixNomeRecebedor() == null) {
                pendencias.add("SEM_NOME");
            }
            if (c.pixCidade() == null) {
                pendencias.add("SEM_CIDADE");
            }
            return new PixComValor(pendencias.isEmpty(), chave.map(ChavePix.Reconhecida::tipo).orElse(null),
                    chave.map(ChavePix.Reconhecida::valor).orElse(null), List.copyOf(pendencias));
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
                r.limiteReservasPendentes(), r.pixNomeRecebedor(), r.pixCidade(), r.regraCobranca(),
                r.valorPorFeira(), r.senhaAtual()), Long.parseLong(jwt.getSubject())));
    }

    record MudancaSensivelResposta(java.time.Instant quando, List<String> campos) {
    }

    /** SEG-02: mudanças recentes no destino do Pix ou no WhatsApp, para o aviso em todas as telas da Diretoria. */
    @GetMapping("/mudancas-recentes")
    List<MudancaSensivelResposta> mudancasRecentes() {
        return servico.mudancasSensiveisRecentes().stream()
                .map(m -> new MudancaSensivelResposta(m.quando(), m.campos())).toList();
    }
}
