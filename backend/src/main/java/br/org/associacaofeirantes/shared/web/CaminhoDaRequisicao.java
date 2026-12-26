package br.org.associacaofeirantes.shared.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.util.UrlPathHelper;

/**
 * AUD-01 e AUD-02 (auditoria de 25/12/2026): o caminho da requisição como o Spring o usa para escolher o controller,
 * já decodificado e sem o contexto. O {@code getRequestURI()} traz o caminho cru: com uma letra em código percentual
 * ({@code /api/v1/%61dmin/...}) ele não começa com {@code /api/v1/admin/}, mas o Spring chega ao mesmo controller.
 * Todo filtro que decide por rota usa este caminho, nunca o cru.
 *
 * <p>Decodificar aqui é seguro porque o firewall do Spring Security já recusa antes a barra, o ponto, a barra
 * invertida, o ponto e vírgula e o próprio {@code %} em código percentual.
 */
public final class CaminhoDaRequisicao {

    private CaminhoDaRequisicao() {
    }

    public static String de(HttpServletRequest requisicao) {
        try {
            return UrlPathHelper.defaultInstance.getPathWithinApplication(requisicao);
        } catch (IllegalArgumentException e) {
            // Código percentual quebrado: o caminho cru não casa com nenhuma rota, e o Spring também não acha uma.
            return requisicao.getRequestURI();
        }
    }
}
