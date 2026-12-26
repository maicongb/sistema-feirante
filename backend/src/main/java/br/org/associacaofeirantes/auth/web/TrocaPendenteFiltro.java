package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.service.JwtService;
import br.org.associacaofeirantes.shared.erro.ErroHttp;
import br.org.associacaofeirantes.shared.web.CaminhoDaRequisicao;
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
 *
 * <p>AUD-02: a rota é conferida pelo caminho decodificado ({@link CaminhoDaRequisicao}), o mesmo que o Spring usa
 * para rotear. Com o caminho cru, {@code /api/v1/%61dmin/...} chegava à área da Diretoria sem a troca.
 */
class TrocaPendenteFiltro extends OncePerRequestFilter {

    private static final String ADMIN = "/api/v1/admin/";

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain cadeia)
            throws ServletException, IOException {
        Authentication autenticacao = SecurityContextHolder.getContext().getAuthentication();
        if (autenticacao instanceof JwtAuthenticationToken token
                && Boolean.TRUE.equals(token.getToken().getClaimAsBoolean(JwtService.CLAIM_TROCA_PENDENTE))
                && ehAdmin(CaminhoDaRequisicao.de(req))) {
            ErroHttp.escrever(res, 403, "Forbidden", "Troque a sua senha para continuar.",
                    "TROCA_DE_SENHA_PENDENTE", null);
            return;
        }
        cadeia.doFilter(req, res);
    }

    private static boolean ehAdmin(String caminho) {
        return caminho.startsWith(ADMIN) || caminho.equals(ADMIN.substring(0, ADMIN.length() - 1));
    }
}
