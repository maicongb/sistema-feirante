package br.org.associacaofeirantes.vitrine.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.regex.Pattern;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/**
 * Leituras {@code GET /api/v1/public/**}: {@code ETag} (304 quando nada mudou) e
 * {@code Cache-Control: public, max-age=60} nas respostas de sucesso (Arquitetura 5.2). As fotos (F2-S3) ficam 1 dia
 * (C-4): o id muda a cada troca, e a foto de banca que sai da vitrine some no dia seguinte. Erros e a checagem de
 * conexão não ficam em cache. O documento do mural (F2-S6) também não: retirar ou vencer o comunicado vale na hora
 * (RN-ARQ-08), e o {@code no-store} faz o filtro de ETag deixá-lo passar. A consulta da reserva pelo código (F2-S9)
 * também é {@code no-store}: é de uma pessoa e muda quando o feirante responde (C-7).
 */
@Configuration
class CabecalhosPublicosConfig {

    private static final String PUBLICO = "/api/v1/public/*";
    private static final String SAUDE = "/api/v1/public/saude";
    static final String IMAGENS = "/api/v1/public/imagens/";
    static final String CACHE_DAS_LISTAS = "public, max-age=60";
    static final String CACHE_DAS_IMAGENS = "public, max-age=86400";
    static final Pattern DOCUMENTO = Pattern.compile("^/api/v1/public/comunicados/[^/]+/documento$");
    static final String RESERVAS = "/api/v1/public/reservas/";

    @Bean
    FilterRegistrationBean<ShallowEtagHeaderFilter> etagDasLeiturasPublicas() {
        FilterRegistrationBean<ShallowEtagHeaderFilter> registro = new FilterRegistrationBean<>(
                new ShallowEtagHeaderFilter());
        registro.addUrlPatterns(PUBLICO);
        registro.setOrder(1);
        return registro;
    }

    @Bean
    FilterRegistrationBean<CachePublicoFilter> cacheDasLeiturasPublicas() {
        FilterRegistrationBean<CachePublicoFilter> registro = new FilterRegistrationBean<>(new CachePublicoFilter());
        registro.addUrlPatterns(PUBLICO);
        registro.setOrder(2);
        return registro;
    }

    /** Fica por dentro do filtro de ETag: o corpo ainda está guardado, então dá para corrigir o cabeçalho no fim. */
    static class CachePublicoFilter extends OncePerRequestFilter {

        @Override
        protected boolean shouldNotFilter(HttpServletRequest request) {
            return !"GET".equals(request.getMethod()) || SAUDE.equals(request.getRequestURI());
        }

        @Override
        protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
                throws ServletException, IOException {
            String caminho = request.getRequestURI();
            boolean semCache = DOCUMENTO.matcher(caminho).matches() || caminho.startsWith(RESERVAS);
            response.setHeader(HttpHeaders.CACHE_CONTROL, semCache ? "no-store"
                    : caminho.startsWith(IMAGENS) ? CACHE_DAS_IMAGENS : CACHE_DAS_LISTAS);
            chain.doFilter(request, response);
            if (response.getStatus() < 200 || response.getStatus() >= 300) {
                response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            }
        }
    }
}
