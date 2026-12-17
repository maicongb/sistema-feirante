package br.org.associacaofeirantes.shared.aovivo;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Cabeçalhos de todo canal ao vivo: nada em cache e nenhum proxy segurando os bytes. */
public final class RespostaAoVivo {

    /** O nginx lê este cabeçalho e para de guardar a resposta, mesmo sem configuração própria do caminho. */
    private static final String SEM_BUFFER = "X-Accel-Buffering";

    /** Final do endereço de todo canal ao vivo; os filtros de ETag e de cache público deixam esses caminhos de fora. */
    public static final String SUFIXO_DO_CANAL = "/eventos";

    private RespostaAoVivo() {
    }

    public static ResponseEntity<SseEmitter> de(SseEmitter canal) {
        return ResponseEntity.ok().contentType(MediaType.TEXT_EVENT_STREAM).cacheControl(CacheControl.noStore())
                .header(SEM_BUFFER, "no").body(canal);
    }
}
