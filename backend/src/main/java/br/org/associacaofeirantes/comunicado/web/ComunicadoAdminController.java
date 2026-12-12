package br.org.associacaofeirantes.comunicado.web;

import br.org.associacaofeirantes.comunicado.service.ComunicadoService;
import br.org.associacaofeirantes.comunicado.service.ComunicadoService.Admin;
import br.org.associacaofeirantes.comunicado.service.PainelDeLeitura;
import br.org.associacaofeirantes.comunicado.service.PainelDeLeitura.Painel;
import br.org.associacaofeirantes.shared.util.Pagina;
import java.time.LocalDate;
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

/**
 * Comunicados da Diretoria (US-20) e o painel de leitura (F2-S10, US-52). Todo o prefixo /admin é exclusivo da
 * Diretoria: o feirante recebe 403 no painel.
 */
@RestController
@RequestMapping("/api/v1/admin/comunicados")
class ComunicadoAdminController {

    /** As regras de campo (vazio, tamanho, público, data passada) ficam no serviço, num lugar só. */
    record Requisicao(String titulo, String texto, String visibilidade, LocalDate validoAte) {
    }

    private final ComunicadoService servico;
    private final PainelDeLeitura painel;

    ComunicadoAdminController(ComunicadoService servico, PainelDeLeitura painel) {
        this.servico = servico;
        this.painel = painel;
    }

    @PostMapping
    ResponseEntity<Admin> publicar(@AuthenticationPrincipal Jwt jwt, @RequestBody Requisicao r) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(servico.publicar(r.titulo(), r.texto(), r.visibilidade(), r.validoAte(), usuario(jwt)));
    }

    @GetMapping
    Pagina<Admin> listar(@RequestParam(required = false) String situacao,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return servico.listar(situacao, page, size);
    }

    /** F2-S10: "lido por N de M" e quem ainda não abriu. Só comunicado interno; público dá 409. */
    @GetMapping("/{id}/leitura")
    Painel leitura(@PathVariable long id) {
        return painel.painel(id);
    }

    @PutMapping("/{id}")
    Admin editar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, @RequestBody Requisicao r) {
        return servico.editar(id, r.titulo(), r.texto(), r.visibilidade(), r.validoAte(), usuario(jwt));
    }

    @DeleteMapping("/{id}")
    ResponseEntity<Void> retirar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.retirar(id, usuario(jwt));
        return ResponseEntity.noContent().build();
    }

    private static long usuario(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }
}
