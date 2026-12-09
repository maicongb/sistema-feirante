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
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Limite por IP nas rotas de login, em memória (ADR-10): janela deslizante de 1 minuto.
 * Vem além do bloqueio por conta. O IP só vem de X-Forwarded-For quando a conexão é de um proxy confiável.
 */
public class LimiteDeLoginFilter extends OncePerRequestFilter {

    private static final long JANELA_MS = 60_000;

    private final Clock relogio;
    private final int limite;
    private final List<String> proxiesConfiaveis;
    private final Map<String, Deque<Long>> acessos = new ConcurrentHashMap<>();

    public LimiteDeLoginFilter(Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis) {
        this.relogio = relogio;
        this.limite = limitePorMinuto;
        this.proxiesConfiaveis = proxiesConfiaveis;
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
        Deque<Long> fila = acessos.computeIfAbsent(ipDoCliente(request), k -> new ArrayDeque<>());
        long esperaSegundos = 0;
        boolean excedeu;
        synchronized (fila) {
            while (!fila.isEmpty() && agora - fila.peekFirst() >= JANELA_MS) {
                fila.pollFirst();
            }
            excedeu = fila.size() >= limite;
            if (excedeu) {
                esperaSegundos = Math.max(1, (JANELA_MS - (agora - fila.peekFirst()) + 999) / 1000);
            } else {
                fila.addLast(agora);
            }
        }
        if (excedeu) {
            ErroHttp.escrever(response, 429, "Too Many Requests",
                    "Muitas tentativas. Aguarde um pouco e tente de novo.", "LIMITE_DE_REQUISICOES",
                    String.valueOf(esperaSegundos));
            return;
        }
        chain.doFilter(request, response);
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
