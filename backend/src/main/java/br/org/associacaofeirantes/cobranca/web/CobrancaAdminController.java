package br.org.associacaofeirantes.cobranca.web;

import br.org.associacaofeirantes.cobranca.domain.FormaPagamento;
import br.org.associacaofeirantes.cobranca.service.GeracaoMensalidades;
import br.org.associacaofeirantes.cobranca.service.LancamentoService;
import br.org.associacaofeirantes.cobranca.service.LancamentoService.FiltroEstado;
import br.org.associacaofeirantes.cobranca.service.LancamentoService.Lancamento;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Pagina;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Cobrança da Diretoria (US-13 a US-15). Todo o prefixo /admin é exclusivo da Diretoria. */
@RestController
@RequestMapping("/api/v1/admin")
class CobrancaAdminController {

    private final GeracaoMensalidades geracao;
    private final LancamentoService lancamentos;

    CobrancaAdminController(GeracaoMensalidades geracao, LancamentoService lancamentos) {
        this.geracao = geracao;
        this.lancamentos = lancamentos;
    }

    record GeracaoRequisicao(@NotBlank(message = "Escolha o mês.") String competencia) {
    }

    record AvulsaRequisicao(
            @NotNull(message = "Escolha o associado.") Long associadoId,
            @NotBlank(message = "Informe a descrição.") @Size(max = 120, message = "Use até 120 letras.")
            String descricao,
            @NotNull(message = "Informe o valor.")
            @DecimalMin(value = "0.01", message = "O valor precisa ser maior que zero.")
            @Digits(integer = 8, fraction = 2, message = "Use no máximo 2 casas depois da vírgula.")
            BigDecimal valor,
            @NotNull(message = "Informe o vencimento.") LocalDate vencimento) {
    }

    record BaixaRequisicao(
            @NotNull(message = "Informe a data do pagamento.") LocalDate dataPagamento,
            @NotBlank(message = "Escolha a forma de pagamento.") String forma,
            @Size(max = 300, message = "Use até 300 letras.") String observacao) {
    }

    record MotivoRequisicao(@Size(max = 200, message = "Use até 200 letras.") String motivo) {
    }

    @GetMapping("/mensalidades/previa")
    GeracaoMensalidades.Previa previa(@RequestParam String competencia) {
        return geracao.previa(competencia);
    }

    /** FI-S5 (DI-3): mensalidades já geradas de um mês, para o aviso ao cancelar uma data de feira. */
    @GetMapping("/mensalidades/da-competencia")
    LancamentoService.MensalidadesDaCompetencia daCompetencia(@RequestParam String competencia) {
        return lancamentos.daCompetencia(competencia);
    }

    @PostMapping("/mensalidades/geracao")
    GeracaoMensalidades.Resultado gerar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody GeracaoRequisicao r) {
        return geracao.gerar(r.competencia(), Long.parseLong(jwt.getSubject()));
    }

    @PostMapping("/lancamentos")
    ResponseEntity<Lancamento> criarAvulsa(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody AvulsaRequisicao r) {
        Lancamento l = lancamentos.criarAvulsa(r.associadoId(), r.descricao(), r.valor(), r.vencimento(),
                Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(l);
    }

    @GetMapping("/lancamentos")
    Pagina<Lancamento> listar(@RequestParam(required = false) Long associadoId,
            @RequestParam(required = false) String estado, @RequestParam(required = false) String competencia,
            @RequestParam(defaultValue = "false") boolean pagamentoInformado,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return lancamentos.listar(associadoId, filtro(estado), competencia, pagamentoInformado, page, size);
    }

    @PostMapping("/lancamentos/{id}/baixa")
    Lancamento baixa(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody BaixaRequisicao r) {
        FormaPagamento forma = Arrays.stream(FormaPagamento.values()).filter(f -> f.name().equals(r.forma()))
                .findFirst().orElseThrow(() -> NegocioException.campoInvalido("forma",
                        "Escolha Pix, dinheiro, boleto ou outro."));
        return lancamentos.darBaixa(id, r.dataPagamento(), forma, r.observacao(), Long.parseLong(jwt.getSubject()));
    }

    @PostMapping("/lancamentos/{id}/estorno")
    Lancamento estorno(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) MotivoRequisicao r) {
        return lancamentos.estornar(id, r == null ? null : r.motivo(), Long.parseLong(jwt.getSubject()));
    }

    @PostMapping("/lancamentos/{id}/cancelamento")
    Lancamento cancelamento(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) MotivoRequisicao r) {
        return lancamentos.cancelar(id, r == null ? null : r.motivo(), Long.parseLong(jwt.getSubject()));
    }

    private static FiltroEstado filtro(String estado) {
        if (estado == null || estado.isBlank()) {
            return null;
        }
        return Arrays.stream(FiltroEstado.values()).filter(f -> f.name().equals(estado)).findFirst()
                .orElseThrow(() -> NegocioException.campoInvalido("estado",
                        "Escolha em aberto, vencido, pago ou cancelado."));
    }
}
