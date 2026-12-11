package br.org.associacaofeirantes.shared.erro;

import java.util.Map;
import org.springframework.http.HttpStatus;

/** Erro de negócio com código estável e mensagem em português simples. */
public class NegocioException extends RuntimeException {

    private final HttpStatus status;
    private final String codigo;
    private final Map<String, Object> extras;

    public NegocioException(HttpStatus status, String codigo, String mensagem) {
        this(status, codigo, mensagem, Map.of());
    }

    public NegocioException(HttpStatus status, String codigo, String mensagem, Map<String, Object> extras) {
        super(mensagem);
        this.status = status;
        this.codigo = codigo;
        this.extras = extras;
    }

    public HttpStatus status() {
        return status;
    }

    public String codigo() {
        return codigo;
    }

    public Map<String, Object> extras() {
        return extras;
    }

    public static NegocioException pinFraco() {
        return new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "PIN_FRACO",
                "PIN muito fácil. Use 6 números e evite sequências como 123456 ou números repetidos.");
    }

    /** Mesmo formato do erro de validação do corpo: 400 {@code VALIDACAO} com a mensagem do campo. */
    public static NegocioException campoInvalido(String campo, String mensagem) {
        return new NegocioException(HttpStatus.BAD_REQUEST, "VALIDACAO", "Confira os campos e tente de novo.",
                Map.of("campos", Map.of(campo, mensagem)));
    }

    public static NegocioException naoEncontrado(String mensagem) {
        return new NegocioException(HttpStatus.NOT_FOUND, "NAO_ENCONTRADO", mensagem);
    }
}
