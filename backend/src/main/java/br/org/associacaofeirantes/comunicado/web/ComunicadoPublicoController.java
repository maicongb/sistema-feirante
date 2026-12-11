package br.org.associacaofeirantes.comunicado.web;

import br.org.associacaofeirantes.comunicado.service.ComunicadoService;
import br.org.associacaofeirantes.comunicado.service.ComunicadoService.Publico;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Avisos da feira na vitrine (US-22): só PUBLICO e vigentes, sem login. */
@RestController
@RequestMapping("/api/v1/public/comunicados")
class ComunicadoPublicoController {

    private final ComunicadoService servico;

    ComunicadoPublicoController(ComunicadoService servico) {
        this.servico = servico;
    }

    @GetMapping
    List<Publico> listar() {
        return servico.publicos();
    }
}
