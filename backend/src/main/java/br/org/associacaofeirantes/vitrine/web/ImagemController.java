package br.org.associacaofeirantes.vitrine.web;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.vitrine.service.VitrineService;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Fotos da vitrine, sem login (F2-S3). Cache de 1 dia e ETag vêm do {@link CabecalhosPublicosConfig}; o limite por
 * IP, da regra própria das imagens. Id que não é UUID responde 404 igual a uma foto que não existe.
 */
@RestController
@RequestMapping("/api/v1/public/imagens")
class ImagemController {

    private final VitrineService servico;

    ImagemController(VitrineService servico) {
        this.servico = servico;
    }

    @GetMapping("/{id}")
    ResponseEntity<byte[]> grande(@PathVariable String id) {
        return jpeg(servico.imagem(uuid(id), Arquivos.Tamanho.GRANDE));
    }

    @GetMapping("/{id}/miniatura")
    ResponseEntity<byte[]> miniatura(@PathVariable String id) {
        return jpeg(servico.imagem(uuid(id), Arquivos.Tamanho.MINIATURA));
    }

    private static UUID uuid(String id) {
        try {
            return UUID.fromString(id);
        } catch (IllegalArgumentException e) {
            throw NegocioException.naoEncontrado("Foto não encontrada.");
        }
    }

    private static ResponseEntity<byte[]> jpeg(byte[] bytes) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).body(bytes);
    }
}
