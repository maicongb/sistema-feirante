package br.org.associacaofeirantes.arquivo.api;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import org.springframework.http.HttpStatus;

/** As duas recusas da foto, com mensagem simples (critério 2 da F2-S3). */
public final class ErrosDeFoto {

    private ErrosDeFoto() {
    }

    public static NegocioException invalida() {
        return new NegocioException(HttpStatus.BAD_REQUEST, "FOTO_INVALIDA",
                "Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG.");
    }

    public static NegocioException grandeDemais() {
        return new NegocioException(HttpStatus.CONTENT_TOO_LARGE, "FOTO_GRANDE_DEMAIS",
                "A foto é grande demais. Escolha outra foto.");
    }
}
