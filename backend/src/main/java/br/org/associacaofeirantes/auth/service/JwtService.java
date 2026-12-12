package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

/**
 * Emite o JWT (HS256). Claims: sub, perfil, associadoId (feirante), ver, iat, exp e, só para a Diretoria com troca
 * de senha pendente, {@code trc}. Como toda troca ou redefinição de senha muda {@code ver}, o {@code trc} de um token
 * válido nunca fica desatualizado.
 */
@Service
public class JwtService {

    public static final String CLAIM_TROCA_PENDENTE = "trc";

    private final JwtEncoder codificador;
    private final Clock relogio;
    private final FeiraProperties.Seguranca config;

    JwtService(JwtEncoder codificador, Clock relogio, FeiraProperties propriedades) {
        this.codificador = codificador;
        this.relogio = relogio;
        this.config = propriedades.seguranca();
    }

    public record TokenEmitido(String accessToken, Instant expiraEm) {
    }

    public TokenEmitido emitir(Usuario usuario, Long associadoId) {
        Instant agora = relogio.instant();
        Duration validade = usuario.perfil() == Perfil.FEIRANTE
                ? Duration.ofDays(config.validadeTokenFeiranteDias())
                : Duration.ofHours(config.validadeTokenDiretoriaHoras());
        Instant expira = agora.plus(validade);
        JwtClaimsSet.Builder claims = JwtClaimsSet.builder()
                .subject(String.valueOf(usuario.id()))
                .claim("perfil", usuario.perfil().name())
                .claim("ver", usuario.versaoToken())
                .issuedAt(agora)
                .expiresAt(expira);
        if (usuario.perfil() == Perfil.DIRETORIA && usuario.deveTrocarSenha()) {
            claims.claim(CLAIM_TROCA_PENDENTE, true);
        }
        if (associadoId != null) {
            claims.claim("associadoId", associadoId);
        }
        String token = codificador
                .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build()))
                .getTokenValue();
        return new TokenEmitido(token, expira);
    }
}
