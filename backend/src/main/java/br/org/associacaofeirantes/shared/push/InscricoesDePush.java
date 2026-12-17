package br.org.associacaofeirantes.shared.push;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.net.URI;
import java.security.interfaces.ECPublicKey;
import java.util.List;
import java.util.Locale;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Aparelhos do feirante que autorizaram os avisos. O servidor faz um POST no endereço que o aparelho informa, então o
 * endereço só vale se for de um serviço de push conhecido (Google, Apple, Mozilla, Microsoft), em https: sem isso,
 * qualquer feirante faria o servidor chamar um endereço da rede interna (SSRF).
 */
@Service
public class InscricoesDePush {

    static final int MAXIMO_POR_ASSOCIADO = 5;
    private static final int TAMANHO_MAXIMO_DO_ENDERECO = 500;

    private final JdbcClient jdbc;

    InscricoesDePush(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Guarda o aparelho. O mesmo aparelho em outra conta passa para a conta nova (celular emprestado). */
    @Transactional
    public void guardar(long associadoId, String endpoint, String p256dh, String auth) {
        conferir(endpoint, p256dh, auth);
        jdbc.sql("""
                INSERT INTO inscricao_push (associado_id, endpoint, p256dh, auth)
                VALUES (:associado, :endpoint, :p256dh, :auth)
                ON CONFLICT (endpoint) DO UPDATE
                   SET associado_id = EXCLUDED.associado_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
                       criado_em = now()
                """).param("associado", associadoId).param("endpoint", endpoint).param("p256dh", p256dh)
                .param("auth", auth).update();
        // Poucos aparelhos por pessoa: o mais antigo sai quando passa do limite.
        jdbc.sql("""
                DELETE FROM inscricao_push
                WHERE associado_id = :associado AND id NOT IN (
                    SELECT id FROM inscricao_push WHERE associado_id = :associado
                    ORDER BY criado_em DESC, id DESC LIMIT :maximo)
                """).param("associado", associadoId).param("maximo", MAXIMO_POR_ASSOCIADO).update();
    }

    /** Tira só o aparelho do próprio feirante. */
    @Transactional
    public void apagar(long associadoId, String endpoint) {
        jdbc.sql("DELETE FROM inscricao_push WHERE associado_id = :associado AND endpoint = :endpoint")
                .param("associado", associadoId).param("endpoint", endpoint == null ? "" : endpoint).update();
    }

    @Transactional
    void apagarPorId(long id) {
        jdbc.sql("DELETE FROM inscricao_push WHERE id = :id").param("id", id).update();
    }

    @Transactional(readOnly = true)
    List<InscricaoDePush> doAssociado(long associadoId) {
        return jdbc.sql("SELECT id, associado_id, endpoint, p256dh, auth FROM inscricao_push WHERE associado_id = :a")
                .param("a", associadoId)
                .query((rs, i) -> new InscricaoDePush(rs.getLong("id"), rs.getLong("associado_id"),
                        rs.getString("endpoint"), rs.getString("p256dh"), rs.getString("auth")))
                .list();
    }

    static void conferir(String endpoint, String p256dh, String auth) {
        if (!enderecoDeServicoDePush(endpoint)) {
            throw NegocioException.campoInvalido("endpoint", "Este aparelho não usa um serviço de aviso reconhecido.");
        }
        try {
            if (!(CifraWebPush.chavePublica(CifraWebPush.deBase64(p256dh)) instanceof ECPublicKey)
                    || CifraWebPush.deBase64(auth).length != 16) {
                throw new IllegalArgumentException();
            }
        } catch (Exception e) {
            throw NegocioException.campoInvalido("chaves", "As chaves do aparelho não são válidas.");
        }
    }

    static boolean enderecoDeServicoDePush(String endpoint) {
        if (endpoint == null || endpoint.isBlank() || endpoint.length() > TAMANHO_MAXIMO_DO_ENDERECO) {
            return false;
        }
        try {
            URI uri = new URI(endpoint);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            boolean porta = uri.getPort() == -1 || uri.getPort() == 443;
            boolean conhecido = host.equals("fcm.googleapis.com")
                    || host.equals("updates.push.services.mozilla.com")
                    || host.endsWith(".push.apple.com")
                    || host.endsWith(".notify.windows.com");
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getUserInfo() == null && porta && conhecido
                    && uri.getFragment() == null;
        } catch (Exception e) {
            return false;
        }
    }
}
