package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.service.ContasDaDiretoriaService;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RestController;

/** US-41 (F2-S1). Fica sob /admin/**, então só a Diretoria chega aqui. */
@RestController
@RequestMapping("/api/v1/admin/contas")
class ContasDaDiretoriaController {

    private final ContasDaDiretoriaService contas;

    ContasDaDiretoriaController(ContasDaDiretoriaService contas) {
        this.contas = contas;
    }

    record SenhaGeradaResposta(String senhaGerada) {
    }

    @GetMapping
    List<ContasDaDiretoriaService.Conta> listar(@AuthenticationPrincipal Jwt jwt) {
        return contas.listar(usuario(jwt));
    }

    @PostMapping
    ResponseEntity<ContasDaDiretoriaService.ContaCriada> criar(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody NovaContaRequisicao r) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(contas.criar(usuario(jwt), r.nome(), r.email(), r.senhaInicial()));
    }

    @PutMapping("/{id}/ativa")
    ResponseEntity<Void> definirAtiva(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody ContaAtivaRequisicao r) {
        contas.definirAtiva(usuario(jwt), id, r.ativa());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/senha")
    SenhaGeradaResposta redefinirSenha(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) RedefinirSenhaRequisicao r) {
        return new SenhaGeradaResposta(contas.redefinirSenha(usuario(jwt), id, r == null ? null : r.senhaInicial()));
    }

    private static long usuario(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
