package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.service.JwtService;
import br.org.associacaofeirantes.shared.erro.ErroHttp;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Q-1 (F2-S1): quem criou a conta conhece a senha inicial, então enquanto a troca estiver pendente o token da
 * Diretoria não abre nada de /admin. Só sobram {@code GET /auth/me} e {@code PUT /auth/senha}, que ficam fora de
 * /admin. O feirante não muda: o token dele nunca leva a marca.
 */
class TrocaPendenteFiltro extends OncePerRequestFilter {

    private static final String ADMIN = "/api/v1/admin/";

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain cadeia)
            throws ServletException, IOException {
        Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
        if (autenticacao instanceof JwtAuthenticationToken token
                && Boolean.TRUE.equals(token.getToken().getClaimAsBoolean(JwtService.CLAIM_TROCA_PENDENTE))
                && req.getRequestURI().startsWith(ADMIN)) {
            ErroHttp.escrever(res, 403, "Forbidden", "Troque a sua senha para continuar.",
                    "TROCA_DE_SENHA_PENDENTE", null);
            return;
        }
        cadeia.doFilter(req, res);
    }
}
