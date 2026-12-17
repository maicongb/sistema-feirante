package br.org.associacaofeirantes.shared.push;

import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Avisa o feirante no celular quando chega reserva nova e o app está fechado. O push é só um aviso: a reserva já está
 * gravada, então nenhuma falha aqui volta para quem reservou. O texto é sempre o mesmo, sem nome, telefone nem item,
 * porque ele passa pelos serviços de push do Google e da Apple.
 *
 * <p>Não envia quando o feirante tem o app aberto (canal ao vivo aberto): ali a tela toca o som. Reservas que chegam
 * em sequência viram uma notificação só ("3 reservas novas"): a primeira sai na hora e as que vierem em
 * {@link #JANELA} saem juntas no fim dela.
 */
@Component
public class EnvioDePush {

    private static final Logger LOG = LoggerFactory.getLogger(EnvioDePush.class);
    static final Duration JANELA = Duration.ofSeconds(10);
    private static final Duration ENTRE_TESTES = Duration.ofSeconds(10);

    private final InscricoesDePush inscricoes;
    private final EnviadorDePush enviador;
    private final CanaisAoVivo canais;
    private final FeiraProperties.Push configuracao;
    /** Janela aberta de cada feirante: quantas reservas chegaram depois do primeiro aviso. */
    private static final class Janela {
        int chegaram;
    }

    private final Map<Long, Janela> janelas = new HashMap<>();
    private final Map<Long, Long> ultimoTeste = new ConcurrentHashMap<>();
    private final ExecutorService envios = Executors.newVirtualThreadPerTaskExecutor();
    private final ScheduledExecutorService relogio = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "envio-de-push");
        t.setDaemon(true);
        return t;
    });

    EnvioDePush(InscricoesDePush inscricoes, EnviadorDePush enviador, CanaisAoVivo canais,
            FeiraProperties propriedades) {
        this.inscricoes = inscricoes;
        this.enviador = enviador;
        this.canais = canais;
        this.configuracao = propriedades.push();
    }

    @PostConstruct
    void conferirAsChaves() {
        if (configuracao.ligado() && !CifraWebPush.parValido(configuracao.chavePublica(), configuracao.chavePrivada())) {
            throw new IllegalStateException(
                    "As chaves do aviso no celular (FEIRA_PUSH_CHAVE_PUBLICA e FEIRA_PUSH_CHAVE_PRIVADA) não formam um par.");
        }
    }

    public boolean ligado() {
        return configuracao.ligado();
    }

    public String chavePublica() {
        return configuracao.chavePublica();
    }

    /** Entrega o pedido depois do commit da transação que gravou a reserva. */
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void aoAvisar(AvisoDePush aviso) {
        if (!ligado()) {
            return;
        }
        Janela janela;
        synchronized (janelas) {
            Janela aberta = janelas.get(aviso.associadoId());
            if (aberta != null) {
                aberta.chegaram++;
                return;
            }
            janela = new Janela();
            janelas.put(aviso.associadoId(), janela);
        }
        enviarSeOAppEstiverFechado(aviso.associadoId(), 1);
        agendarFechamento(aviso.associadoId(), janela);
    }

    private void agendarFechamento(long associadoId, Janela janela) {
        relogio.schedule(() -> fecharJanela(associadoId, janela), JANELA.toMillis(), TimeUnit.MILLISECONDS);
    }

    private void fecharJanela(long associadoId, Janela janela) {
        int chegaram;
        synchronized (janelas) {
            if (janelas.get(associadoId) != janela) {
                return; // janela já descartada
            }
            chegaram = janela.chegaram;
            if (chegaram == 0) {
                janelas.remove(associadoId);
                return;
            }
            janela.chegaram = 0;
        }
        enviarSeOAppEstiverFechado(associadoId, chegaram);
        agendarFechamento(associadoId, janela);
    }

    /** Só para os testes: ids de associado se repetem entre testes, e a janela de um não pode vazar para o outro. */
    void esquecerJanelas() {
        synchronized (janelas) {
            janelas.clear();
        }
        ultimoTeste.clear();
    }

    private void enviarSeOAppEstiverFechado(long associadoId, int reservas) {
        if (canais.total(Topicos.feirante(associadoId)) > 0) {
            return; // o app está aberto e avisa com som e vibração
        }
        envios.execute(() -> enviar(associadoId, mensagem(reservas)));
    }

    /**
     * Aviso de teste, pedido pelo próprio feirante para conferir que chega. Vai mesmo com o app aberto. Devolve
     * quantos aparelhos receberam o pedido.
     */
    public int testar(long associadoId) {
        if (!ligado()) {
            throw NegocioException.naoEncontrado("Os avisos no celular não estão ligados neste servidor.");
        }
        long agora = System.currentTimeMillis();
        Long antes = ultimoTeste.get(associadoId);
        if (antes != null && agora - antes < ENTRE_TESTES.toMillis()) {
            throw new NegocioException(HttpStatus.TOO_MANY_REQUESTS, "MUITOS_TESTES",
                    "Espere alguns segundos para testar de novo.");
        }
        List<InscricaoDePush> aparelhos = inscricoes.doAssociado(associadoId);
        if (aparelhos.isEmpty()) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "SEM_APARELHO",
                    "Nenhum aparelho com avisos ligados. Toque em Ativar avisos.");
        }
        ultimoTeste.put(associadoId, agora);
        envios.execute(() -> enviar(associadoId, mensagemDeTeste()));
        return aparelhos.size();
    }

    private void enviar(long associadoId, byte[] mensagem) {
        try {
            for (InscricaoDePush inscricao : inscricoes.doAssociado(associadoId)) {
                if (enviador.enviar(inscricao, mensagem) == EnviadorDePush.Resultado.EXPIRADA) {
                    inscricoes.apagarPorId(inscricao.id());
                }
            }
        } catch (RuntimeException e) {
            LOG.warn("Falha ao avisar no celular: {}", e.getClass().getSimpleName());
        }
    }

    /** Formato que o service worker do Angular mostra sozinho; o clique abre as reservas. */
    static byte[] mensagem(int reservas) {
        String titulo = reservas == 1 ? "Reserva nova" : reservas + " reservas novas";
        String corpo = reservas == 1 ? "Você tem uma reserva para responder."
                : "Você tem " + reservas + " reservas para responder.";
        return notificacao(titulo, corpo);
    }

    static byte[] mensagemDeTeste() {
        return notificacao("Aviso de teste", "Os avisos de reserva estão funcionando neste celular.");
    }

    private static byte[] notificacao(String titulo, String corpo) {
        return ("{\"notification\":{\"title\":\"" + titulo + "\",\"body\":\"" + corpo
                + "\",\"icon\":\"/icons/icon-192x192.png\",\"badge\":\"/icons/icon-96x96.png\","
                + "\"tag\":\"reserva-nova\",\"renotify\":true,\"vibrate\":[200,100,200],"
                + "\"data\":{\"onActionClick\":{\"default\":{\"operation\":\"navigateLastFocusedOrOpen\","
                + "\"url\":\"/reservas\"}}}}}").getBytes(StandardCharsets.UTF_8);
    }

    @PreDestroy
    void encerrar() {
        relogio.shutdownNow();
        envios.shutdownNow();
    }
}
