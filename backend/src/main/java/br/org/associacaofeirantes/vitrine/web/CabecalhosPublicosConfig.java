package br.org.associacaofeirantes.vitrine.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.filter.ShallowEtagHeaderFilter;

/**
 * Leituras {@code GET /api/v1/public/**}: {@code ETag} (304 quando nada mudou) e
 * {@code Cache-Control: public, max-age=60} nas respostas de sucesso (Arquitetura 5.2). Erros e a checagem de
 * conexão não ficam em cache.
 */
@Configuration
class CabecalhosPublicosConfig {

    private static final String PUBLICO = "/api/v1/public/*";
    private static final String SAUDE = "/api/v1/public/saude";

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
            response.setHeader(HttpHeaders.CACHE_CONTROL, "public, max-age=60");
            chain.doFilter(request, response);
            if (response.getStatus() < 200 || response.getStatus() >= 300) {
                response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
            }
        }
    }
}
