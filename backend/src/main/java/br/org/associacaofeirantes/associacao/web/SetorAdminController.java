package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.Setor;
import br.org.associacaofeirantes.associacao.service.SetorBoxService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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
@RequestMapping("/api/v1/admin/setores")
class SetorAdminController {

    private final SetorBoxService servico;

    SetorAdminController(SetorBoxService servico) {
        this.servico = servico;
    }

    record SetorRequisicao(
            @NotBlank(message = "Informe o nome do setor.") @Size(max = 80, message = "Use até 80 letras.")
            String nome,
            @Min(value = 0, message = "Use um número de 0 a 999.") @Max(value = 999, message = "Use um número de 0 a 999.")
            Integer ordem,
            /** Só vale na criação: sem ele, o primeiro lugar ativo (FI-S2). */
            Long localId) {
    }

    record SetorResposta(Long id, String nome, int ordem, Long localId, String local) {
        static SetorResposta de(Setor s) {
            return new SetorResposta(s.id(), s.nome(), s.ordem(), s.local().id(), s.local().nome());
        }
    }

    @GetMapping
    List<SetorResposta> listar(@RequestParam(required = false) Long localId) {
        return servico.listarSetores(localId).stream().map(SetorResposta::de).toList();
    }

    @PostMapping
    ResponseEntity<SetorResposta> criar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SetorRequisicao r) {
        Setor s = servico.criarSetor(r.nome(), r.ordem(), r.localId(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(SetorResposta.de(s));
    }

    @PutMapping("/{id}")
    SetorResposta editar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody SetorRequisicao r) {
        return SetorResposta.de(servico.editarSetor(id, r.nome(), r.ordem(), Long.parseLong(jwt.getSubject())));
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> remover(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.removerSetor(id, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }
}
