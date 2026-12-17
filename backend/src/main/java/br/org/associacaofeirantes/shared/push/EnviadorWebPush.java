package br.org.associacaofeirantes.shared.push;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Fala com o serviço de push do Google, da Apple ou da Mozilla (Web Push, RFC 8030). Sem redirecionamento (o endereço
 * já foi conferido contra a lista de serviços conhecidos) e com limite de tempo. O endereço do aparelho é segredo de
 * quem o tem: não vai para o log.
 */
@Component
class EnviadorWebPush implements EnviadorDePush {

    private static final Logger LOG = LoggerFactory.getLogger(EnviadorWebPush.class);
    /** A reserva continua valendo por horas; um aviso que ficou 2 h sem entregar já não ajuda. */
    private static final String VALIDADE_EM_SEGUNDOS = "7200";

    private final FeiraProperties.Push configuracao;
    private final Clock relogio;
    /** Criado no primeiro envio: sem as chaves VAPID (aviso desligado) nenhum cliente HTTP é aberto. */
    private volatile HttpClient http;

    EnviadorWebPush(FeiraProperties propriedades, Clock relogio) {
        this.configuracao = propriedades.push();
        this.relogio = relogio;
    }

    private HttpClient cliente() {
        HttpClient atual = http;
        if (atual == null) {
            synchronized (this) {
                if (http == null) {
                    http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
                            .followRedirects(HttpClient.Redirect.NEVER).build();
                }
                atual = http;
            }
        }
        return atual;
    }

    @Override
    public Resultado enviar(InscricaoDePush inscricao, byte[] mensagem) {
        try {
            byte[] corpo = CifraWebPush.cifrar(mensagem, CifraWebPush.deBase64(inscricao.p256dh()),
                    CifraWebPush.deBase64(inscricao.auth()));
            HttpRequest pedido = HttpRequest.newBuilder(URI.create(inscricao.endpoint()))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", CifraWebPush.cabecalhoVapid(inscricao.endpoint(), configuracao.contato(),
                            configuracao.chavePublica(), configuracao.chavePrivada(), relogio.instant()))
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("TTL", VALIDADE_EM_SEGUNDOS)
                    .header("Urgency", "high")
                    // Um aviso novo substitui o que ainda não foi entregue.
                    .header("Topic", "reserva-nova")
                    .POST(HttpRequest.BodyPublishers.ofByteArray(corpo)).build();
            int status = cliente().send(pedido, HttpResponse.BodyHandlers.discarding()).statusCode();
            if (status >= 200 && status < 300) {
                return Resultado.ENVIADO;
            }
            if (status == 404 || status == 410) {
                return Resultado.EXPIRADA;
            }
            LOG.warn("O serviço de push recusou um aviso (status {}).", status);
            return Resultado.FALHOU;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Resultado.FALHOU;
        } catch (Exception e) {
            LOG.warn("Não foi possível entregar um aviso no celular: {}", e.getClass().getSimpleName());
            return Resultado.FALHOU;
        }
    }
}
