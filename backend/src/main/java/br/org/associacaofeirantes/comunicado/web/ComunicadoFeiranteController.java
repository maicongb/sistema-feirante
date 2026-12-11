package br.org.associacaofeirantes.comunicado.web;

import br.org.associacaofeirantes.comunicado.service.ComunicadoService;
import br.org.associacaofeirantes.comunicado.service.ComunicadoService.DoFeirante;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** O feirante lê os comunicados (US-21). Funciona em qualquer status, inclusive suspenso (PRD 2.2). */
@RestController
@RequestMapping("/api/v1/feirante/comunicados")
class ComunicadoFeiranteController {

    private final ComunicadoService servico;

    ComunicadoFeiranteController(ComunicadoService servico) {
        this.servico = servico;
    }

    @GetMapping
    List<DoFeirante> listar(@AuthenticationPrincipal Jwt jwt) {
        return servico.doFeirante(associadoDo(jwt));
    }

    @PostMapping("/{id}/leitura")
    ResponseEntity<Void> marcarLido(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.marcarLido(id, associadoDo(jwt));
        return ResponseEntity.noContent().build();
    }

    /** O associado vem sempre do token, nunca da URL nem do corpo (Arquitetura 4.1). */
    private static long associadoDo(Jwt jwt) {
        if (!(jwt.getClaim("associadoId") instanceof Number associadoId)) {
            throw NegocioException.naoEncontrado("Cadastro não encontrado.");
        }
        return associadoId.longValue();
    }
}
