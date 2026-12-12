package br.org.associacaofeirantes.arquivo.api;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import org.springframework.http.HttpStatus;

/** As duas recusas do documento do mural (F2-S6, RN-ARQ-03), com mensagem simples. */
public final class ErrosDeDocumento {

    private ErrosDeDocumento() {
    }

    public static NegocioException invalido() {
        return new NegocioException(HttpStatus.BAD_REQUEST, "DOCUMENTO_INVALIDO",
                "Esse arquivo não é um PDF. Escolha um arquivo PDF.");
    }

    public static NegocioException grandeDemais() {
        return new NegocioException(HttpStatus.CONTENT_TOO_LARGE, "DOCUMENTO_GRANDE_DEMAIS",
                "O documento passa de 5 MB. Escolha um PDF menor.");
    }
}
