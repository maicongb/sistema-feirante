package br.org.associacaofeirantes.shared.erro;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Conta bloqueada por tentativas (423). */
public class BloqueioException extends NegocioException {

    private final long segundos;

    public BloqueioException(Instant bloqueadoAte, Instant agora) {
        super(HttpStatus.LOCKED, "CONTA_BLOQUEADA", mensagem(agora, bloqueadoAte),
                Map.of("bloqueadoAte", bloqueadoAte.toString()));
        this.segundos = Math.max(1, Duration.between(agora, bloqueadoAte).toSeconds());
    }

    public long retryAfterSegundos() {
        return segundos;
    }

    private static String mensagem(Instant agora, Instant ate) {
        long minutos = Math.max(1, (Duration.between(agora, ate).toSeconds() + 59) / 60);
        return "Muitas tentativas. Tente de novo em " + minutos + (minutos == 1 ? " minuto." : " minutos.");
    }
}
