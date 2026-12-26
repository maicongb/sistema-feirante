package br.org.associacaofeirantes.shared.ratelimit;

import br.org.associacaofeirantes.shared.erro.ErroHttp;
import br.org.associacaofeirantes.shared.web.CaminhoDaRequisicao;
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
import java.util.function.Predicate;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Limite por IP, em memória (ADR-10): janela deslizante de 1 minuto. Serve várias regras, cada uma com o seu
 * contador: o login (além do bloqueio por conta), as leituras públicas da vitrine (Arquitetura 4.4), as fotos da
 * vitrine (F2-S3), a reserva pública e a consulta da reserva pelo código (F2-S9).
 * O IP só vem de X-Forwarded-For quando a conexão é de um proxy confiável.
 *
 * <p>A memória fica limitada: um IP sem tentativas dentro da janela sai do mapa na limpeza periódica
 * (no máximo uma vez por minuto, feita pela própria requisição), e o mapa tem um teto de IPs.
 * Com o teto cheio, um IP novo do login recebe 429 até a próxima limpeza, para o login não ficar sem contagem
 * durante um ataque distribuído; nas outras regras ele passa sem ser contado, para ninguém tirar a vitrine do ar
 * enchendo o mapa (SEG-06). IPs que já estão sendo contados seguem normalmente. IPv6 conta pelo /64
 * ({@link IpDoCliente}).
 */
public class LimitePorIpFilter extends OncePerRequestFilter {

    static final long JANELA_MS = 60_000;
    /** SEG-06: a regra de 1 hora da reserva também limpa a cada minuto, não de hora em hora. */
    static final long INTERVALO_MAXIMO_DE_LIMPEZA_MS = 60_000;
    static final int MAXIMO_DE_IPS_PADRAO = 50_000;

    /** Quais requisições cada regra conta e o que diz ao bloquear. */
    enum Regra {
        LOGIN(r -> "POST".equals(r.getMethod()) && caminho(r).startsWith("/api/v1/auth/")
                && caminho(r).endsWith("/login"),
                "Muitas tentativas. Aguarde um pouco e tente de novo."),
        /**
         * A checagem de conexão ({@code /public/saude}) fica de fora: o app a chama repetidamente. As fotos também:
         * têm a regra delas.
         */
        LEITURA_PUBLICA(r -> "GET".equals(r.getMethod()) && caminho(r).startsWith("/api/v1/public/")
                && !caminho(r).equals("/api/v1/public/saude")
                && !caminho(r).startsWith("/api/v1/public/imagens/"),
                "Muitas consultas seguidas. Aguarde um pouco e tente de novo."),
        /** Fotos da vitrine (F2-S3): uma página pede muitas de uma vez, então o limite é maior e separado. */
        IMAGEM(r -> "GET".equals(r.getMethod()) && caminho(r).startsWith("/api/v1/public/imagens/"),
                "Muitas consultas seguidas. Aguarde um pouco e tente de novo."),
        /** Criação de reserva pública (Arquitetura 4.4): 5 por minuto e 20 por hora, uma instância para cada janela. */
        RESERVA(r -> "POST".equals(r.getMethod())
                && caminho(r).matches("/api/v1/public/bancas/[0-9]+/reservas"),
                "Muitas reservas seguidas. Tente mais tarde."),
        /**
         * Consulta da reserva pelo código (F2-S9): conta todo código, existente ou não, antes de ir ao banco, para quem
         * tenta códigos em sequência parar logo (pronto 2). Contador próprio: não gasta o limite da criação.
         */
        CONSULTA_RESERVA(r -> "GET".equals(r.getMethod()) && caminho(r).startsWith("/api/v1/public/reservas/"),
                "Muitas consultas seguidas. Aguarde um minuto e tente de novo.");

        private final Predicate<HttpServletRequest> alvo;
        private final String mensagem;

        Regra(Predicate<HttpServletRequest> alvo, String mensagem) {
            this.alvo = alvo;
            this.mensagem = mensagem;
        }

        /**
         * AUD-01: o caminho decodificado, o mesmo que o Spring usa para rotear. Com o caminho cru, uma letra em código
         * percentual ({@code /api/v1/%61uth/...}) chegava ao login sem passar pela contagem.
         */
        private static String caminho(HttpServletRequest r) {
            return CaminhoDaRequisicao.de(r);
        }
    }

    private final Clock relogio;
    private final Regra regra;
    private final long janelaMs;
    private final int limite;
    private final int maximoDeIps;
    private final List<String> proxiesConfiaveis;
    private final ConcurrentHashMap<String, Deque<Long>> acessos = new ConcurrentHashMap<>();
    private final AtomicLong proximaLimpeza;
    private final long intervaloDeLimpezaMs;

    public static LimitePorIpFilter paraLogin(Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis) {
        return new LimitePorIpFilter(Regra.LOGIN, relogio, limitePorMinuto, proxiesConfiaveis, MAXIMO_DE_IPS_PADRAO);
    }

    public static LimitePorIpFilter paraLeiturasPublicas(Clock relogio, int limitePorMinuto,
            List<String> proxiesConfiaveis) {
        return new LimitePorIpFilter(Regra.LEITURA_PUBLICA, relogio, limitePorMinuto, proxiesConfiaveis,
                MAXIMO_DE_IPS_PADRAO);
    }

    public static LimitePorIpFilter paraImagens(Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis) {
        return new LimitePorIpFilter(Regra.IMAGEM, relogio, limitePorMinuto, proxiesConfiaveis, MAXIMO_DE_IPS_PADRAO);
    }

    /** Reserva pública: {@code limite} requisições por IP dentro de {@code janela}. */
    public static LimitePorIpFilter paraReservas(Clock relogio, int limite, java.time.Duration janela,
            List<String> proxiesConfiaveis) {
        return new LimitePorIpFilter(Regra.RESERVA, relogio, limite, janela.toMillis(), proxiesConfiaveis,
                MAXIMO_DE_IPS_PADRAO);
    }

    /** Consulta da reserva pelo código (F2-S9): {@code limitePorMinuto} por IP. */
    public static LimitePorIpFilter paraConsultasDeReserva(Clock relogio, int limitePorMinuto,
            List<String> proxiesConfiaveis) {
        return new LimitePorIpFilter(Regra.CONSULTA_RESERVA, relogio, limitePorMinuto, proxiesConfiaveis,
                MAXIMO_DE_IPS_PADRAO);
    }

    LimitePorIpFilter(Regra regra, Clock relogio, int limitePorMinuto, List<String> proxiesConfiaveis,
            int maximoDeIps) {
        this(regra, relogio, limitePorMinuto, JANELA_MS, proxiesConfiaveis, maximoDeIps);
    }

    LimitePorIpFilter(Regra regra, Clock relogio, int limitePorMinuto, long janelaMs,
            List<String> proxiesConfiaveis, int maximoDeIps) {
        this.regra = regra;
        this.janelaMs = janelaMs;
        this.relogio = relogio;
        this.limite = limitePorMinuto;
        this.proxiesConfiaveis = proxiesConfiaveis;
        this.maximoDeIps = maximoDeIps;
        this.intervaloDeLimpezaMs = Math.min(janelaMs, INTERVALO_MAXIMO_DE_LIMPEZA_MS);
        this.proximaLimpeza = new AtomicLong(relogio.millis() + intervaloDeLimpezaMs);
    }

    /** Cada regra marca a requisição com o seu nome; sem isso a segunda instância se acharia já aplicada. */
    @Override
    protected String getAlreadyFilteredAttributeName() {
        return LimitePorIpFilter.class.getName() + "." + regra.name() + "." + janelaMs + ALREADY_FILTERED_SUFFIX;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !regra.alvo.test(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        long agora = relogio.millis();
        limparSeChegouAHora(agora);

        String ip = ipDoCliente(request);
        if (!acessos.containsKey(ip) && acessos.size() >= maximoDeIps) {
            if (regra == Regra.LOGIN) {
                responderLimite(response, Math.max(1, (proximaLimpeza.get() - agora + 999) / 1000));
            } else {
                chain.doFilter(request, response);
            }
            return;
        }

        long[] esperaMs = {0};
        // compute é atômico por chave: a contagem não se perde se a limpeza remover o IP ao mesmo tempo.
        acessos.compute(ip, (chave, fila) -> {
            Deque<Long> atual = fila == null ? new ArrayDeque<>() : fila;
            descartarVencidos(atual, agora, janelaMs);
            if (atual.size() >= limite) {
                esperaMs[0] = janelaMs - (agora - atual.peekFirst());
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

    /** Tira do mapa os IPs sem tentativas na janela. Roda no máximo uma vez por minuto (ou por janela, se menor). */
    private void limparSeChegouAHora(long agora) {
        long prevista = proximaLimpeza.get();
        // Relógio que voltou (ajuste de hora no servidor, ou o relógio dos testes) também dispara a limpeza.
        boolean relogioVoltou = prevista - agora > intervaloDeLimpezaMs;
        if ((agora < prevista && !relogioVoltou)
                || !proximaLimpeza.compareAndSet(prevista, agora + intervaloDeLimpezaMs)) {
            return;
        }
        for (String ip : acessos.keySet()) {
            acessos.computeIfPresent(ip, (chave, fila) -> {
                descartarVencidos(fila, agora, janelaMs);
                return fila.isEmpty() ? null : fila;
            });
        }
    }

    private static void descartarVencidos(Deque<Long> fila, long agora, long janelaMs) {
        // Tentativas marcadas "no futuro" só existem se o relógio voltou; sem isso elas nunca venceriam.
        if (!fila.isEmpty() && fila.peekLast() > agora) {
            fila.clear();
            return;
        }
        while (!fila.isEmpty() && agora - fila.peekFirst() >= janelaMs) {
            fila.pollFirst();
        }
    }

    private void responderLimite(HttpServletResponse response, long esperaSegundos) throws IOException {
        ErroHttp.escrever(response, 429, "Too Many Requests", regra.mensagem, "LIMITE_DE_REQUISICOES",
                String.valueOf(esperaSegundos));
    }

    /** Quantos IPs estão sendo contados agora. Usado nos testes. */
    int ipsContados() {
        return acessos.size();
    }

    String ipDoCliente(HttpServletRequest request) {
        return IpDoCliente.de(request, proxiesConfiaveis);
    }
}
