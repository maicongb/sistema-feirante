package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.service.AssociadoService;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/associados")
class AssociadoAdminController {

    private final AssociadoService servico;

    AssociadoAdminController(AssociadoService servico) {
        this.servico = servico;
    }

    record NovoAssociadoRequisicao(
            @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 letras.") String nome,
            @NotBlank(message = "Informe o telefone.") @Size(max = 30, message = "Telefone inválido.")
            String telefone,
            @Pattern(regexp = "\\d{6}", message = "O PIN precisa ter 6 números.") String pinInicial) {
    }

    record NovoPinRequisicao(
            @Pattern(regexp = "\\d{6}", message = "O PIN precisa ter 6 números.") String pinNovo) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record AssociadoCriadoResposta(Long id, String nome, String telefone, String status, Instant criadoEm,
            String pinGerado) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record PinGeradoResposta(String pinGerado) {
    }

    record AssociadoResumo(Long id, String nome, String telefone, String status, Instant criadoEm) {
    }

    record PaginaResposta<T>(List<T> content, int page, int size, long totalElements) {
    }

    @PostMapping
    ResponseEntity<AssociadoCriadoResposta> cadastrar(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody NovoAssociadoRequisicao r) {
        AssociadoService.Cadastrado c = servico.cadastrar(r.nome(), r.telefone(), r.pinInicial(),
                Long.parseLong(jwt.getSubject()));
        Associado a = c.associado();
        return ResponseEntity.status(HttpStatus.CREATED).body(new AssociadoCriadoResposta(a.id(), a.nome(),
                a.telefone(), a.status().valor(), a.criadoEm(), c.pinGerado()));
    }

    @GetMapping
    PaginaResposta<AssociadoResumo> listar(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        var pagina = servico.listar(page, size);
        List<AssociadoResumo> itens = pagina.getContent().stream()
                .map(a -> new AssociadoResumo(a.id(), a.nome(), a.telefone(), a.status().valor(), a.criadoEm()))
                .toList();
        return new PaginaResposta<>(itens, pagina.getNumber(), pagina.getSize(), pagina.getTotalElements());
    }

    @PutMapping("/{id}/pin")
    ResponseEntity<PinGeradoResposta> redefinirPin(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) NovoPinRequisicao r) {
        String pinNovo = r == null ? null : r.pinNovo();
        String gerado = servico.redefinirPin(id, pinNovo, Long.parseLong(jwt.getSubject()));
        return gerado == null ? ResponseEntity.noContent().build()
                : ResponseEntity.ok(new PinGeradoResposta(gerado));
    }
}
