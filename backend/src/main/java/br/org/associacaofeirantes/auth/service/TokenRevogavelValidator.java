package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

/** A cada requisição confere {@code ver} contra {@code usuario.versao_token} e {@code ativo}. */
public class TokenRevogavelValidator implements OAuth2TokenValidator<Jwt> {

    private static final OAuth2TokenValidatorResult INVALIDO = OAuth2TokenValidatorResult
            .failure(new OAuth2Error("invalid_token", "Sessão encerrada.", null));

    private final UsuarioRepository usuarios;

    public TokenRevogavelValidator(UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    @Override
    public OAuth2TokenValidatorResult validate(Jwt jwt) {
        try {
            Usuario usuario = usuarios.findById(Long.valueOf(jwt.getSubject())).orElse(null);
            Object ver = jwt.getClaim("ver");
            if (usuario == null || !usuario.ativo() || !(ver instanceof Number n)
                    || n.intValue() != usuario.versaoToken()) {
                return INVALIDO;
            }
            return OAuth2TokenValidatorResult.success();
        } catch (NumberFormatException e) {
            return INVALIDO;
        }
    }
}
