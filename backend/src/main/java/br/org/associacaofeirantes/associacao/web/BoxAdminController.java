package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.service.SetorBoxService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/boxes")
class BoxAdminController {

    private final SetorBoxService servico;

    BoxAdminController(SetorBoxService servico) {
        this.servico = servico;
    }

    record BoxRequisicao(
            @NotBlank(message = "Informe o número do box.") @Size(max = 20, message = "Use até 20 caracteres.")
            String numero,
            @NotNull(message = "Escolha o setor.") Long setorId) {
    }

    record VinculoRequisicao(@NotNull(message = "Escolha o associado.") Long associadoId) {
    }

    record ValorRequisicao(
            @DecimalMin(value = "0.00", message = "O valor não pode ser negativo.")
            @Digits(integer = 8, fraction = 2, message = "Use no máximo 2 casas depois da vírgula.")
            BigDecimal valorIndividual) {
    }

    /** As duas coordenadas juntas, ou as duas nulas para apagar a posição. */
    record PosicaoRequisicao(
            @DecimalMin(value = "-90", message = "A latitude vai de -90 a 90.")
            @DecimalMax(value = "90", message = "A latitude vai de -90 a 90.")
            @Digits(integer = 2, fraction = 6, message = "Use no máximo 6 casas depois da vírgula.")
            BigDecimal latitude,
            @DecimalMin(value = "-180", message = "A longitude vai de -180 a 180.")
            @DecimalMax(value = "180", message = "A longitude vai de -180 a 180.")
            @Digits(integer = 3, fraction = 6, message = "Use no máximo 6 casas depois da vírgula.")
            BigDecimal longitude) {
    }

    record TitularResposta(Long id, String nome) {
    }

    /** {@code titular} só vem quando o box está vinculado. */
    record BoxResposta(Long id, String numero, Long setorId, String setor, Long localId, String local,
            BigDecimal valorIndividual, BigDecimal latitude, BigDecimal longitude, TitularResposta titular) {
        static BoxResposta de(SetorBoxService.BoxComTitular b) {
            TitularResposta titular = b.titular() == null ? null
                    : new TitularResposta(b.titular().id(), b.titular().nome());
            return new BoxResposta(b.box().id(), b.box().numero(), b.box().setor().id(), b.box().setor().nome(),
                    b.box().localId(), b.box().setor().local().nome(), b.box().valorIndividual(), b.box().latitude(), b.box().longitude(), titular);
        }
    }

    /** {@code livres=true} devolve só os boxes sem titular (para a tela de vincular); {@code localId}, só os do lugar. */
    @GetMapping
    List<BoxResposta> listar(@RequestParam(defaultValue = "false") boolean livres,
            @RequestParam(required = false) Long localId) {
        return servico.listarBoxes(localId).stream()
                .filter(b -> !livres || b.titular() == null)
                .map(BoxResposta::de).toList();
    }

    @PostMapping
    ResponseEntity<BoxResposta> criar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody BoxRequisicao r) {
        var b = servico.criarBox(r.numero(), r.setorId(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(BoxResposta.de(b));
    }

    @PutMapping("/{id}")
    BoxResposta editar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @Valid @RequestBody BoxRequisicao r) {
        return BoxResposta.de(servico.editarBox(id, r.numero(), r.setorId(), Long.parseLong(jwt.getSubject())));
    }

    /** Corpo vazio ou {@code valorIndividual} nulo volta o box ao valor padrão. */
    @PutMapping("/{id}/valor")
    BoxResposta alterarValor(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody ValorRequisicao r) {
        return BoxResposta.de(servico.alterarValor(id, r.valorIndividual(), Long.parseLong(jwt.getSubject())));
    }

    /** Posição do box no mapa. As duas coordenadas nulas apagam. A Diretoria mexe em qualquer box. */
    @PutMapping("/{id}/posicao")
    BoxResposta posicionar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody PosicaoRequisicao r) {
        return BoxResposta.de(servico.posicionar(id, r.latitude(), r.longitude(), null, Long.parseLong(jwt.getSubject())));
    }

    @PostMapping("/{id}/vinculo")
    ResponseEntity<BoxResposta> vincular(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody VinculoRequisicao r) {
        var b = servico.vincular(id, r.associadoId(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(BoxResposta.de(b));
    }

    @DeleteMapping("/{id}/vinculo")
    ResponseEntity<Void> desvincular(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.desvincular(id, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }
}
