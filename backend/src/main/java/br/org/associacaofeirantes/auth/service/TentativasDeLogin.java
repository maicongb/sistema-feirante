package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.domain.Perfil;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;

/**
 * SEG-05: falhas de login contadas por par (login, origem), em memória (ADR-10). Cinco falhas seguidas do mesmo
 * IP (IPv6 pelo /64) bloqueiam esse par por 15 minutos; quem tenta de outro lugar, como o próprio feirante no
 * celular dele, segue entrando. Telefone que não existe conta igual ao que existe, então a resposta não diz quais
 * telefones têm conta.
 *
 * <p>Fica na memória do processo, como o limite por IP: reiniciar o backend zera as contagens, e o bloqueio por
 * conta no banco (com teto maior, {@link br.org.associacaofeirantes.auth.domain.Usuario#MAX_FALHAS_NO_LOGIN})
 * continua valendo para ataque de muitos IPs.
 */
@Component
public class TentativasDeLogin {

    static final int MAX_FALHAS = 5;
    static final Duration JANELA = Duration.ofMinutes(15);
    static final Duration BLOQUEIO = Duration.ofMinutes(15);
    /** Teto de pares guardados. Cheio, os mais velhos saem na limpeza; se ainda cheio, um par novo não é contado. */
    static final int MAXIMO_DE_PARES = 100_000;
    private static final long INTERVALO_DE_LIMPEZA_MS = 60_000;

    private record Registro(int falhas, Instant primeiraFalha, Instant bloqueadoAte) {
    }

    private final Clock relogio;
    private final ConcurrentHashMap<String, Registro> pares = new ConcurrentHashMap<>();
    private final AtomicLong proximaLimpeza;

    TentativasDeLogin(Clock relogio) {
        this.relogio = relogio;
        this.proximaLimpeza = new AtomicLong(relogio.millis() + INTERVALO_DE_LIMPEZA_MS);
    }

    /** Até quando este par está bloqueado, se estiver. */
    Optional<Instant> bloqueadoAte(Perfil perfil, String login, String origem) {
        Instant agora = relogio.instant();
        Registro r = pares.get(chave(perfil, login, origem));
        return r != null && r.bloqueadoAte() != null && r.bloqueadoAte().isAfter(agora)
                ? Optional.of(r.bloqueadoAte()) : Optional.empty();
    }

    void registrarFalha(Perfil perfil, String login, String origem) {
        Instant agora = relogio.instant();
        limparSeChegouAHora(agora);
        String chave = chave(perfil, login, origem);
        if (!pares.containsKey(chave) && pares.size() >= MAXIMO_DE_PARES) {
            return;
        }
        pares.compute(chave, (k, r) -> {
            Registro atual = r == null || vencido(r, agora) ? new Registro(0, agora, null) : r;
            int falhas = atual.falhas() + 1;
            return falhas >= MAX_FALHAS ? new Registro(0, agora, agora.plus(BLOQUEIO))
                    : new Registro(falhas, atual.primeiraFalha(), atual.bloqueadoAte());
        });
    }

    /** Entrou: o par começa do zero. */
    void registrarSucesso(Perfil perfil, String login, String origem) {
        pares.remove(chave(perfil, login, origem));
    }

    /** O PIN ou a senha mudou, ou o acesso voltou: nenhum bloqueio antigo desse login continua valendo. */
    void esquecer(Perfil perfil, String login) {
        String prefixo = perfil.name() + '\n' + login + '\n';
        pares.keySet().removeIf(k -> k.startsWith(prefixo));
    }

    /** Esquece todos os pares. Usado entre os testes de integração, que dividem o mesmo processo. */
    public void esquecerTodas() {
        pares.clear();
    }

    int paresContados() {
        return pares.size();
    }

    private void limparSeChegouAHora(Instant agora) {
        long prevista = proximaLimpeza.get();
        if (agora.toEpochMilli() < prevista
                || !proximaLimpeza.compareAndSet(prevista, agora.toEpochMilli() + INTERVALO_DE_LIMPEZA_MS)) {
            return;
        }
        pares.entrySet().removeIf(e -> vencido(e.getValue(), agora));
    }

    /** Sem bloqueio em vigor e com a primeira falha fora da janela: pode sair. */
    private static boolean vencido(Registro r, Instant agora) {
        boolean bloqueado = r.bloqueadoAte() != null && r.bloqueadoAte().isAfter(agora);
        return !bloqueado && !r.primeiraFalha().plus(JANELA).isAfter(agora);
    }

    private static String chave(Perfil perfil, String login, String origem) {
        return perfil.name() + '\n' + (login == null ? "" : login) + '\n' + (origem == null ? "" : origem);
    }
}
