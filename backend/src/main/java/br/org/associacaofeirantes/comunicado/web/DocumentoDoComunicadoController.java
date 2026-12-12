package br.org.associacaofeirantes.comunicado.web;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.CorpoDoEnvio;
import br.org.associacaofeirantes.arquivo.api.ErrosDeDocumento;
import br.org.associacaofeirantes.comunicado.service.ComunicadoService.Admin;
import br.org.associacaofeirantes.comunicado.service.DocumentoDoComunicado;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Documento em PDF do comunicado (F2-S6, US-47). O corpo do envio é o próprio PDF, lido com o limite de
 * {@link Arquivos#LIMITE_DO_ENVIO_DE_DOCUMENTO}; só sobe com conexão, fora da fila de escrita (DF-7). As três leituras
 * entregam sempre como download, sem cache e sem que o navegador rode nada do arquivo (DF-10, ADR-16).
 */
@RestController
class DocumentoDoComunicadoController {

    /** Se algum navegador abrir o PDF mesmo assim, ele não roda script nem alcança a origem do app. */
    static final String CSP_DO_DOCUMENTO = "default-src 'none'; sandbox";

    private final DocumentoDoComunicado servico;

    DocumentoDoComunicadoController(DocumentoDoComunicado servico) {
        this.servico = servico;
    }

    @PutMapping("/api/v1/admin/comunicados/{id}/documento")
    Admin anexar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id, HttpServletRequest requisicao)
            throws IOException {
        byte[] corpo = CorpoDoEnvio.ler(requisicao.getInputStream(), requisicao.getContentLengthLong(),
                Arquivos.LIMITE_DO_ENVIO_DE_DOCUMENTO, ErrosDeDocumento::grandeDemais, ErrosDeDocumento::invalido);
        return servico.anexar(id, Long.parseLong(jwt.getSubject()), corpo);
    }

    @DeleteMapping("/api/v1/admin/comunicados/{id}/documento")
    Admin remover(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.remover(id, Long.parseLong(jwt.getSubject()));
    }

    @GetMapping("/api/v1/admin/comunicados/{id}/documento")
    ResponseEntity<byte[]> daDiretoria(@PathVariable long id) {
        return download(id, servico.daDiretoria(id));
    }

    /** O feirante baixa em qualquer status, como lê (PRD 2.2); o perfil já vem do prefixo /feirante. */
    @GetMapping("/api/v1/feirante/comunicados/{id}/documento")
    ResponseEntity<byte[]> doFeirante(@PathVariable long id) {
        return download(id, servico.doFeirante(id));
    }

    @GetMapping("/api/v1/public/comunicados/{id}/documento")
    ResponseEntity<byte[]> publico(@PathVariable long id) {
        return download(id, servico.publico(id));
    }

    /** C-1: o nome do arquivo é sempre {@code comunicado-{id}.pdf}; o nome original não é guardado. */
    static ResponseEntity<byte[]> download(long id, byte[] pdf) {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename("comunicado-" + id + ".pdf").build().toString())
                .header("Content-Security-Policy", CSP_DO_DOCUMENTO)
                .cacheControl(CacheControl.noStore())
                .body(pdf);
    }
}
