package br.org.associacaofeirantes.cobranca.web;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.CorpoDoEnvio;
import br.org.associacaofeirantes.cobranca.service.Comprovantes;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import org.springframework.http.CacheControl;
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
 * Comprovante do "Informar pagamento" (F2-S4, US-45 e US-46). O corpo do envio é a própria imagem, lido com o limite
 * de {@link Arquivos#LIMITE_DO_ENVIO_DE_FOTO}; só sobe com conexão, fora da fila de escrita (DF-7). As leituras
 * nunca ficam em cache: o comprovante pode ter dado bancário de quem pagou.
 */
@RestController
class ComprovanteController {

    private final Comprovantes servico;

    ComprovanteController(Comprovantes servico) {
        this.servico = servico;
    }

    @PutMapping("/api/v1/feirante/lancamentos/{id}/comprovante")
    Comprovantes.Situacao enviar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            HttpServletRequest requisicao) throws IOException {
        byte[] corpo = CorpoDoEnvio.ler(requisicao.getInputStream(), requisicao.getContentLengthLong(),
                Arquivos.LIMITE_DO_ENVIO_DE_FOTO);
        return servico.enviar(associadoDo(jwt), Long.parseLong(jwt.getSubject()), id, corpo);
    }

    @DeleteMapping("/api/v1/feirante/lancamentos/{id}/comprovante")
    Comprovantes.Situacao remover(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.remover(associadoDo(jwt), id);
    }

    @GetMapping("/api/v1/feirante/lancamentos/{id}/comprovante")
    ResponseEntity<byte[]> doFeirante(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return imagem(servico.doFeirante(associadoDo(jwt), id));
    }

    @GetMapping("/api/v1/admin/lancamentos/{id}/comprovante")
    ResponseEntity<byte[]> daDiretoria(@PathVariable long id) {
        return imagem(servico.daDiretoria(id));
    }

    private static ResponseEntity<byte[]> imagem(byte[] bytes) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(bytes);
    }

    /** O associado vem sempre do token, nunca da URL nem do corpo (Arquitetura 4.1). */
    private static long associadoDo(Jwt jwt) {
        if (!(jwt.getClaim("associadoId") instanceof Number associadoId)) {
            throw NegocioException.naoEncontrado("Cadastro não encontrado.");
        }
        return associadoId.longValue();
    }
}
