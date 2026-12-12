package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.CorpoDoEnvio;
import br.org.associacaofeirantes.feirante.service.BancaService;
import br.org.associacaofeirantes.feirante.web.BancaController.BancaResposta;
import br.org.associacaofeirantes.feirante.web.ProdutoController.ProdutoResposta;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.Optional;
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
 * Foto do produto e da banca do próprio feirante (US-43, US-44). O corpo é a própria imagem, lido com o limite de
 * {@link Arquivos#LIMITE_DO_ENVIO_DE_FOTO}; o tipo é conferido pelo conteúdo, não pelo {@code Content-Type}. A foto
 * só sobe com conexão: não passa pela fila de escrita do aparelho (DF-7).
 */
@RestController
class FotoController {

    private final BancaService servico;

    FotoController(BancaService servico) {
        this.servico = servico;
    }

    @PutMapping("/api/v1/feirante/produtos/{id}/foto")
    ProdutoResposta colocarNoProduto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            HttpServletRequest requisicao) throws IOException {
        byte[] corpo = corpo(requisicao);
        return ProdutoResposta.de(servico.colocarFotoDoProduto(AssociadoDoToken.de(jwt), usuario(jwt), id, corpo));
    }

    @DeleteMapping("/api/v1/feirante/produtos/{id}/foto")
    ProdutoResposta removerDoProduto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return ProdutoResposta.de(servico.removerFotoDoProduto(AssociadoDoToken.de(jwt), id));
    }

    /** Miniatura, para a prévia na tela do produto. */
    @GetMapping("/api/v1/feirante/produtos/{id}/foto")
    ResponseEntity<byte[]> doProduto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return imagem(servico.fotoDoProduto(AssociadoDoToken.de(jwt), id));
    }

    @PutMapping("/api/v1/feirante/banca/foto")
    BancaResposta colocarNaBanca(@AuthenticationPrincipal Jwt jwt, HttpServletRequest requisicao)
            throws IOException {
        byte[] corpo = corpo(requisicao);
        return BancaResposta.de(servico.colocarFotoDaBanca(AssociadoDoToken.de(jwt), usuario(jwt), corpo));
    }

    @DeleteMapping("/api/v1/feirante/banca/foto")
    BancaResposta removerDaBanca(@AuthenticationPrincipal Jwt jwt) {
        return BancaResposta.de(servico.removerFotoDaBanca(AssociadoDoToken.de(jwt)));
    }

    @GetMapping("/api/v1/feirante/banca/foto")
    ResponseEntity<byte[]> daBanca(@AuthenticationPrincipal Jwt jwt) {
        return imagem(servico.fotoDaBanca(AssociadoDoToken.de(jwt)));
    }

    private static byte[] corpo(HttpServletRequest requisicao) throws IOException {
        return CorpoDoEnvio.ler(requisicao.getInputStream(), requisicao.getContentLengthLong(),
                Arquivos.LIMITE_DO_ENVIO_DE_FOTO);
    }

    private static long usuario(Jwt jwt) {
        return Long.parseLong(jwt.getSubject());
    }

    private static ResponseEntity<byte[]> imagem(Optional<byte[]> foto) {
        byte[] bytes = foto.orElseThrow(() -> NegocioException.naoEncontrado("Foto não encontrada."));
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(bytes);
    }
}
