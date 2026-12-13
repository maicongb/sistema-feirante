package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.service.LugarService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Lugares da feira itinerante e mudanças por data (FI-S1). Fica sob /admin/**: só a Diretoria. */
@RestController
class LugarAdminController {

    private final LugarService servico;

    LugarAdminController(LugarService servico) {
        this.servico = servico;
    }

    record LugarRequisicao(
            @NotBlank(message = "Informe o nome do lugar.") @Size(max = 80, message = "Use até 80 letras.")
            String nome,
            @Size(max = 200, message = "Use até 200 letras.") String endereco,
            Boolean ativo) {
    }

    record LugarResposta(Long id, String nome, String endereco, boolean ativo, BigDecimal valorPorFeira) {
        static LugarResposta de(LocalFeira l) {
            return new LugarResposta(l.id(), l.nome(), l.endereco(), l.ativo(), l.valorPorFeira());
        }
    }

    /** FI-S5: vazio (nulo) volta a usar o valor por feira geral da configuração. */
    record ValorPorFeiraRequisicao(
            @DecimalMin(value = "0.01", message = "O valor precisa ser maior que zero.")
            @Digits(integer = 8, fraction = 2, message = "Use no máximo 2 casas depois da vírgula.")
            BigDecimal valorPorFeira) {
    }

    record MudancaRequisicao(LocalDate data, String tipo, Long localId,
            @Size(max = 120, message = "Use até 120 letras.") String motivo) {
    }

    record MudancaResposta(Long id, LocalDate data, int diaSemana, String tipo, Long localId, String localNome,
            String motivo) {
        static MudancaResposta de(FeiraDataExcecao e, Map<Long, LocalFeira> lugares) {
            LocalFeira l = e.localId() == null ? null : lugares.get(e.localId());
            return new MudancaResposta(e.id(), e.data(), e.data().getDayOfWeek().getValue(), e.tipo().name(),
                    e.localId(), l == null ? null : l.nome(), e.motivo());
        }
    }

    @GetMapping("/api/v1/admin/lugares")
    List<LugarResposta> listar() {
        return servico.listar().stream().map(LugarResposta::de).toList();
    }

    @PostMapping("/api/v1/admin/lugares")
    ResponseEntity<LugarResposta> criar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody LugarRequisicao r) {
        LocalFeira l = servico.criar(r.nome(), r.endereco(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(LugarResposta.de(l));
    }

    @PutMapping("/api/v1/admin/lugares/{id}")
    LugarResposta editar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody LugarRequisicao r) {
        return LugarResposta.de(servico.editar(id, r.nome(), r.endereco(), r.ativo(),
                Long.parseLong(jwt.getSubject())));
    }

    @PutMapping("/api/v1/admin/lugares/{id}/valor-por-feira")
    LugarResposta definirValorPorFeira(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody ValorPorFeiraRequisicao r) {
        return LugarResposta.de(servico.definirValorPorFeira(id, r.valorPorFeira(),
                Long.parseLong(jwt.getSubject())));
    }

    @GetMapping("/api/v1/admin/feira/excecoes")
    List<MudancaResposta> mudancas() {
        Map<Long, LocalFeira> lugares = servico.porId();
        return servico.mudancas().stream().map(e -> MudancaResposta.de(e, lugares)).toList();
    }

    @PostMapping("/api/v1/admin/feira/excecoes")
    ResponseEntity<MudancaResposta> criarMudanca(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody MudancaRequisicao r) {
        FeiraDataExcecao e = servico.criarMudanca(r.data(), r.tipo(), r.localId(), r.motivo(),
                Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(MudancaResposta.de(e, servico.porId()));
    }

    @DeleteMapping("/api/v1/admin/feira/excecoes/{id}")
    ResponseEntity<Void> removerMudanca(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.removerMudanca(id, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }
}
