package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * PIN e senha: HMAC-SHA-256 com o pepper (fora do banco) e depois BCrypt custo 11.
 * Um vazamento só do banco não permite quebrar PINs de 6 dígitos offline.
 */
@Component
public class HashDeSegredo {

    static final int CUSTO_BCRYPT = 11;

    private final byte[] pepper;
    private final BCryptPasswordEncoder bcrypt =
            new BCryptPasswordEncoder(BCryptPasswordEncoder.BCryptVersion.$2A, CUSTO_BCRYPT);

    @Autowired
    HashDeSegredo(FeiraProperties propriedades) {
        this(propriedades.seguranca().pepperPin());
    }

    public HashDeSegredo(String pepper) {
        this.pepper = pepper.getBytes(StandardCharsets.UTF_8);
    }

    public String hash(String segredo) {
        return bcrypt.encode(preparar(segredo));
    }

    public boolean confere(String segredo, String hash) {
        return segredo != null && bcrypt.matches(preparar(segredo), hash);
    }

    private String preparar(String segredo) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(pepper, "HmacSHA256"));
            return Base64.getEncoder().encodeToString(mac.doFinal(segredo.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA-256 indisponível", e);
        }
    }
}
