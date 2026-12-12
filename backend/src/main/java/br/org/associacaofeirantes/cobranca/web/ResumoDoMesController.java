package br.org.associacaofeirantes.cobranca.web;

import br.org.associacaofeirantes.cobranca.service.ResumoDoMes;
import java.nio.charset.StandardCharsets;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Resumo do mês e planilha para o contador (F2-S7, US-50 e US-51). Fica sob /admin, só a Diretoria chega aqui. */
@RestController
@RequestMapping("/api/v1/admin/resumo-do-mes")
class ResumoDoMesController {

    static final MediaType CSV = new MediaType("text", "csv", StandardCharsets.UTF_8);

    private final ResumoDoMes servico;

    ResumoDoMesController(ResumoDoMes servico) {
        this.servico = servico;
    }

    @GetMapping
    ResumoDoMes.Resumo resumo(@RequestParam(required = false) String competencia) {
        return servico.resumo(competencia);
    }

    /** Sempre como download, com o nome {@code cobranca-AAAA-MM.csv}, e nunca guardado em cache. */
    @GetMapping("/planilha")
    ResponseEntity<byte[]> planilha(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) String competencia) {
        ResumoDoMes.Planilha p = servico.planilha(competencia, Long.parseLong(jwt.getSubject()));
        return ResponseEntity.ok()
                .contentType(CSV)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(p.nomeDoArquivo()).build().toString())
                .cacheControl(CacheControl.noStore())
                .body(p.conteudo());
    }
}
