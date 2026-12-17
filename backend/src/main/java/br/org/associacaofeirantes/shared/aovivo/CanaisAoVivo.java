package br.org.associacaofeirantes.shared.aovivo;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import jakarta.annotation.PreDestroy;
import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Canais SSE abertos, em memória (reservas e vitrine ao vivo). O canal só avisa; a tela busca de novo pelo endereço
 * de sempre, então nada de pessoal passa por aqui e a autorização de leitura é a que já existe.
 *
 * <p>Limites contra abuso, porque os canais públicos são anônimos: o feirante tem poucos canais, quem acompanha uma
 * reserva também, e a vitrine tem teto por IP e teto geral (acima disso, 503 e o app volta a consultar de tempos em
 * tempos). Cada canal fecha sozinho após {@link #VALIDADE}; o app reconecta (para o feirante, isso renova o token).
 * Um batimento a cada {@link #BATIMENTO} mantém o 4G e os proxies de pé e revela quem sumiu.
 *
 * <p>A memória é de um servidor só. Com mais de uma instância do backend, trocar este registro por Redis, RabbitMQ
 * ou {@code LISTEN} do PostgreSQL (docs/reservas-ao-vivo.md).
 */
@Component
public class CanaisAoVivo {

    private static final Logger LOG = LoggerFactory.getLogger(CanaisAoVivo.class);

    public static final Duration VALIDADE = Duration.ofMinutes(5);
    static final Duration BATIMENTO = Duration.ofSeconds(25);
    static final Duration JANELA_DE_JUNCAO = Duration.ofSeconds(1);
    /** Teto de todos os canais juntos, seja qual for o tópico. */
    static final int TETO_TOTAL = 2_000;

    private record Canal(String topico, String ip, SseEmitter emissor) {
    }

    private final Map<String, ConcurrentLinkedDeque<Canal>> porTopico = new ConcurrentHashMap<>();
    /** Janelas de junção abertas: a chave diz se chegou outro aviso enquanto a janela estava aberta. */
    private final Map<String, AtomicBoolean> janelas = new HashMap<>();
    private final ExecutorService envios = Executors.newVirtualThreadPerTaskExecutor();
    private final ScheduledExecutorService relogio = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "canais-ao-vivo");
        t.setDaemon(true);
        return t;
    });

    public CanaisAoVivo() {
        relogio.scheduleWithFixedDelay(this::batimento, BATIMENTO.toSeconds(), BATIMENTO.toSeconds(),
                TimeUnit.SECONDS);
    }

    /**
     * Abre um canal e, se o tópico já tem {@code maximo}, fecha o mais antigo (o feirante que abriu o app em outro
     * aparelho, o cliente que reabriu o link).
     */
    public SseEmitter abrirSubstituindo(String topico, int maximo) {
        List<Canal> sobrando = new ArrayList<>();
        SseEmitter emissor;
        synchronized (this) {
            garantirEspacoTotal();
            ConcurrentLinkedDeque<Canal> canais = porTopico.computeIfAbsent(topico, t -> new ConcurrentLinkedDeque<>());
            while (canais.size() >= maximo) {
                Canal antigo = canais.pollFirst();
                if (antigo == null) {
                    break;
                }
                sobrando.add(antigo);
            }
            emissor = novo(topico, null, canais);
        }
        sobrando.forEach(c -> fechar(c.emissor()));
        return emissor;
    }

    /**
     * Abre um canal anônimo com teto: no máximo {@code tetoDoTopico} no tópico e {@code maximoPorIp} por IP. Acima
     * disso responde 503 e não derruba quem já está conectado.
     */
    public SseEmitter abrirComTeto(String topico, int tetoDoTopico, String ip, int maximoPorIp) {
        synchronized (this) {
            garantirEspacoTotal();
            ConcurrentLinkedDeque<Canal> canais = porTopico.computeIfAbsent(topico, t -> new ConcurrentLinkedDeque<>());
            long doIp = canais.stream().filter(c -> c.ip() != null && c.ip().equals(ip)).count();
            if (canais.size() >= tetoDoTopico || doIp >= maximoPorIp) {
                throw esgotado();
            }
            return novo(topico, ip, canais);
        }
    }

    private SseEmitter novo(String topico, String ip, ConcurrentLinkedDeque<Canal> canais) {
        SseEmitter emissor = new SseEmitter(VALIDADE.toMillis());
        Canal canal = new Canal(topico, ip, emissor);
        Runnable sair = () -> remover(canal);
        emissor.onCompletion(sair);
        emissor.onTimeout(emissor::complete);
        emissor.onError(e -> sair.run());
        canais.addLast(canal);
        // Abre o canal na hora: os cabeçalhos seguem pelos proxies e o app sabe que está conectado.
        envios.execute(() -> enviar(canal, SseEmitter.event().name("aberto").data("{}")));
        return emissor;
    }

    private void garantirEspacoTotal() {
        if (total() >= TETO_TOTAL) {
            throw esgotado();
        }
    }

    private static NegocioException esgotado() {
        return new NegocioException(HttpStatus.SERVICE_UNAVAILABLE, "AO_VIVO_INDISPONIVEL",
                "Muita gente conectada agora. A tela continua se atualizando de tempos em tempos.");
    }

    /** Quantos canais estão abertos, no tópico dado ou no total. */
    public int total() {
        return porTopico.values().stream().mapToInt(ConcurrentLinkedDeque::size).sum();
    }

    public int total(String topico) {
        ConcurrentLinkedDeque<Canal> canais = porTopico.get(topico);
        return canais == null ? 0 : canais.size();
    }

    /** Entrega o aviso depois do commit da transação que o publicou (ou na hora, se não havia transação). */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void aoAvisar(AvisoAoVivo aviso) {
        if (aviso.chaveDeJuncao() == null) {
            avisar(aviso);
        } else {
            avisarJuntando(aviso);
        }
    }

    /** Manda o aviso a todos os canais do tópico, sem segurar a thread de quem gravou. */
    public void avisar(AvisoAoVivo aviso) {
        ConcurrentLinkedDeque<Canal> canais = porTopico.get(aviso.topico());
        if (canais == null) {
            return;
        }
        for (Canal canal : canais) {
            envios.execute(() -> enviar(canal, SseEmitter.event().name(aviso.evento()).data(aviso.dados())));
        }
    }

    /**
     * O primeiro aviso sai na hora; os que chegam durante a janela viram um só, no fim dela. Assim o feirante que
     * zera dez produtos seguidos não faz centenas de telas buscarem dez vezes.
     */
    private void avisarJuntando(AvisoAoVivo aviso) {
        synchronized (janelas) {
            AtomicBoolean chegouOutro = janelas.get(aviso.chaveDeJuncao());
            if (chegouOutro != null) {
                chegouOutro.set(true);
                return;
            }
            janelas.put(aviso.chaveDeJuncao(), new AtomicBoolean(false));
        }
        avisar(aviso);
        relogio.schedule(() -> fecharJanela(aviso), JANELA_DE_JUNCAO.toMillis(), TimeUnit.MILLISECONDS);
    }

    private void fecharJanela(AvisoAoVivo aviso) {
        boolean repetir;
        synchronized (janelas) {
            AtomicBoolean chegouOutro = janelas.get(aviso.chaveDeJuncao());
            repetir = chegouOutro != null && chegouOutro.getAndSet(false);
            if (!repetir) {
                janelas.remove(aviso.chaveDeJuncao());
            }
        }
        if (repetir) {
            avisar(aviso);
            relogio.schedule(() -> fecharJanela(aviso), JANELA_DE_JUNCAO.toMillis(), TimeUnit.MILLISECONDS);
        }
    }

    /** Comentário SSE a todos os canais: não gera evento na tela, só mantém a conexão e acha quem desconectou. */
    void batimento() {
        for (ConcurrentLinkedDeque<Canal> canais : porTopico.values()) {
            for (Canal canal : canais) {
                envios.execute(() -> enviar(canal, SseEmitter.event().comment("ping")));
            }
        }
    }

    private void enviar(Canal canal, SseEmitter.SseEventBuilder evento) {
        try {
            canal.emissor().send(evento);
        } catch (IOException | IllegalStateException e) {
            // Cliente que foi embora: o canal sai do registro e a conexão fecha.
            remover(canal);
            try {
                canal.emissor().complete();
            } catch (RuntimeException ignorada) {
                LOG.trace("Canal já fechado.", ignorada);
            }
        }
    }

    /** Com o mesmo cadeado de quem abre: o tópico vazio não some do mapa no instante em que alguém entra nele. */
    private synchronized void remover(Canal canal) {
        ConcurrentLinkedDeque<Canal> canais = porTopico.get(canal.topico());
        if (canais != null) {
            canais.remove(canal);
            if (canais.isEmpty()) {
                porTopico.remove(canal.topico(), canais);
            }
        }
    }

    private void fechar(SseEmitter emissor) {
        try {
            emissor.complete();
        } catch (RuntimeException e) {
            LOG.trace("Canal já fechado.", e);
        }
    }

    /** Fecha todos os canais e esquece o registro (desligamento do servidor; os testes também limpam por aqui). */
    public void fecharTodos() {
        List<Canal> abertos = new ArrayList<>();
        synchronized (this) {
            porTopico.values().forEach(abertos::addAll);
            porTopico.clear();
        }
        abertos.forEach(c -> fechar(c.emissor()));
    }

    @PreDestroy
    void encerrar() {
        relogio.shutdownNow();
        fecharTodos();
        envios.shutdownNow();
    }
}
