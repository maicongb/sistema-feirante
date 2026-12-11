package br.org.associacaofeirantes.shared.ratelimit;

import br.org.associacaofeirantes.shared.erro.ErroHttp;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Limite por IP nas rotas de login, em memória (ADR-10): janela deslizante de 1 minuto.
 * Vem além do bloqueio por conta. O IP só vem de X-Forwarded-For quando a conexão é de um proxy confiável.
 *
 * <p>A memória fica limitada: um IP sem tentativas dentro da janela sai do mapa na limpeza periódica
 * (no máximo uma vez por janela, feita pela própria requisição), e o mapa tem um teto de IPs.
 * Com o teto cheio, um IP novo recebe 429 até a próxima limpeza, para o login não ficar sem contagem
 * durante um ataque distribuído. IPs que já estão sendo contados seguem normalmente.
 */
public class LimiteDeLoginFilter extends OncePerRequestFilter {

    static final long JANELA_MS = 60_000;
    static final int MAXIMO_DE_IPS_PADRAO = 50_000;

    private final Clock relogio;
    private final int limite;
    private final int maximoDeIps;
    private final List<String> proxiesConfiaveis;
    private final ConcurrentHashMap<String, Deque<Long>> acessos = new ConcurrentHashMap<>();
    private final AtomicLong proximaLimpeza;

    public LimiteDeLoginFilter(Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis) {
        this(relogio, limitePorMinuto, proxiesConfiaveis, MAXIMO_DE_IPS_PADRAO);
    }

    LimiteDeLoginFilter(Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis, int maximoDeIps) {
        this.relogio = relogio;
        this.limite = limitePorMinuto;
        this.proxiesConfiaveis = proxiesConfiaveis;
        this.maximoDeIps = maximoDeIps;
        this.proximaLimpeza = new AtomicLong(relogio.millis() + JANELA_MS);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String caminho = request.getRequestURI();
        return !("POST".equals(request.getMethod())
                && caminho.startsWith("/api/v1/auth/") && caminho.endsWith("/login"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long agora = relogio.millis();
        limparSeChegouAHora(agora);

        String ip = ipDoCliente(request);
        if (!acessos.containsKey(ip) && acessos.size() >= maximoDeIps) {
            responderLimite(response, Math.max(1, (proximaLimpeza.get() - agora + 999) / 1000));
            return;
        }

        long[] esperaMs = {0};
        // compute é atômico por chave: a contagem não se perde se a limpeza remover o IP ao mesmo tempo.
        acessos.compute(ip, (chave, fila) -> {
            Deque<Long> atual = fila == null ? new ArrayDeque<>() : fila;
            descartarVencidos(atual, agora);
            if (atual.size() >= limite) {
                esperaMs[0] = JANELA_MS - (agora - atual.peekFirst());
            } else {
                atual.addLast(agora);
            }
            return atual.isEmpty() ? null : atual;
        });

        if (esperaMs[0] > 0) {
            responderLimite(response, Math.max(1, (esperaMs[0] + 999) / 1000));
            return;
        }
        chain.doFilter(request, response);
    }

    /** Tira do mapa os IPs sem tentativas na janela. Roda no máximo uma vez por janela. */
    private void limparSeChegouAHora(long agora) {
        long prevista = proximaLimpeza.get();
        if (agora < prevista || !proximaLimpeza.compareAndSet(prevista, agora + JANELA_MS)) {
            return;
        }
        for (String ip : acessos.keySet()) {
            acessos.computeIfPresent(ip, (chave, fila) -> {
                descartarVencidos(fila, agora);
                return fila.isEmpty() ? null : fila;
            });
        }
    }

    private static void descartarVencidos(Deque<Long> fila, long agora) {
        while (!fila.isEmpty() && agora - fila.peekFirst() >= JANELA_MS) {
            fila.pollFirst();
        }
    }

    private static void responderLimite(HttpServletResponse response, long esperaSegundos) throws IOException {
        ErroHttp.escrever(response, 429, "Too Many Requests",
                "Muitas tentativas. Aguarde um pouco e tente de novo.", "LIMITE_DE_REQUISICOES",
                String.valueOf(esperaSegundos));
    }

    /** Quantos IPs estão sendo contados agora. Usado nos testes. */
    int ipsContados() {
        return acessos.size();
    }

    String ipDoCliente(HttpServletRequest request) {
        String remoto = request.getRemoteAddr();
        String encaminhado = request.getHeader("X-Forwarded-For");
        if (encaminhado != null && !encaminhado.isBlank() && proxiesConfiaveis.contains(remoto)) {
            return encaminhado.split(",")[0].trim();
        }
        return remoto;
    }
}
