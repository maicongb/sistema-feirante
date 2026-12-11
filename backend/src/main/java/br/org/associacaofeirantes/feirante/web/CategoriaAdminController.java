package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.feirante.service.CategoriaService;
import br.org.associacaofeirantes.feirante.service.CategoriaService.CategoriaComUso;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/categorias")
class CategoriaAdminController {

    private final CategoriaService servico;

    CategoriaAdminController(CategoriaService servico) {
        this.servico = servico;
    }

    record CategoriaRequisicao(
            @NotBlank(message = "Informe o nome da categoria.") @Size(max = 40, message = "Use até 40 letras.")
            String nome) {
    }

    record CategoriaResposta(Long id, String nome, int ordem, boolean ativa, long produtosAtivos) {
        static CategoriaResposta de(CategoriaComUso c) {
            return new CategoriaResposta(c.categoria().id(), c.categoria().nome(), c.categoria().ordem(),
                    c.categoria().ativa(), c.produtosAtivos());
        }
    }

    @GetMapping
    List<CategoriaResposta> listar() {
        return servico.listar().stream().map(CategoriaResposta::de).toList();
    }

    @PostMapping
    ResponseEntity<CategoriaResposta> criar(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody CategoriaRequisicao r) {
        CategoriaComUso c = servico.criar(r.nome(), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.status(HttpStatus.CREATED).body(CategoriaResposta.de(c));
    }

    @PutMapping("/{id}")
    CategoriaResposta renomear(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody CategoriaRequisicao r) {
        return CategoriaResposta.de(servico.renomear(id, r.nome(), Long.parseLong(jwt.getSubject())));
    }

    /** Desativa: produtos antigos continuam apontando para ela. */
    @DeleteMapping("/{id}")
    ResponseEntity<Void> desativar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.desativar(id, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }
}
