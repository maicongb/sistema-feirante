package br.org.associacaofeirantes.shared.erro;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

/** Escreve respostas application/problem+json fora do Spring MVC (filtros de segurança). */
public final class ErroHttp {

    private ErroHttp() {
    }

    /** Só aceita textos fixos do código (sem dado do usuário), por isso o JSON é montado direto. */
    public static void escrever(HttpServletResponse resposta, int status, String titulo, String detalhe,
            String codigo, String retryAfter) throws IOException {
        resposta.setStatus(status);
        resposta.setContentType("application/problem+json;charset=UTF-8");
        if (retryAfter != null) {
            resposta.setHeader("Retry-After", retryAfter);
        }
        String corpo = "{\"type\":\"about:blank\",\"title\":\"" + titulo + "\",\"status\":" + status
                + ",\"detail\":\"" + detalhe + "\",\"codigo\":\"" + codigo + "\"}";
        resposta.getOutputStream().write(corpo.getBytes(StandardCharsets.UTF_8));
    }
}
