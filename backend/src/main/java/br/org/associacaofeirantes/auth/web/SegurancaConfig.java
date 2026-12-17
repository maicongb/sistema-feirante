package br.org.associacaofeirantes.auth.web;

import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.auth.service.TokenRevogavelValidator;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.erro.ErroHttp;
import br.org.associacaofeirantes.shared.ratelimit.LimitePorIpFilter;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.header.writers.StaticHeadersWriter;

/**
 * INV-1: negar por padrão. Só os prefixos /auth, /admin (Diretoria), /feirante (Feirante) e as leituras
 * públicas listadas uma a uma em /public existem.
 * Sem CORS (mesma origem pelo proxy) e sem sessão (JWT).
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
class SegurancaConfig {

    private static final String BASE = "/api/v1";

    @Bean
    SecretKey chaveJwt(FeiraProperties propriedades) {
        byte[] bytes = propriedades.seguranca().jwtSegredo().getBytes(StandardCharsets.UTF_8);
        return new SecretKeySpec(bytes, "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey chave) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(chave));
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey chave, Clock relogio, UsuarioRepository usuarios) {
        NimbusJwtDecoder decodificador = NimbusJwtDecoder.withSecretKey(chave).macAlgorithm(MacAlgorithm.HS256)
                .build();
        JwtTimestampValidator prazo = new JwtTimestampValidator(Duration.ZERO);
        prazo.setClock(relogio);
        decodificador.setJwtValidator(new DelegatingOAuth2TokenValidator<>(prazo,
                new TokenRevogavelValidator(usuarios)));
        return decodificador;
    }

    @Bean
    SecurityFilterChain filtros(HttpSecurity http, FeiraProperties propriedades, Clock relogio) throws Exception {
        AuthenticationEntryPoint naoAutenticado = (req, res, e) -> ErroHttp.escrever(res, 401, "Unauthorized",
                "Sua sessão acabou. Entre de novo.", "NAO_AUTENTICADO", null);
        AccessDeniedHandler semPermissao = (req, res, e) -> ErroHttp.escrever(res, 403, "Forbidden",
                "Você não tem acesso a esta área.", "ACESSO_NEGADO", null);

        JwtGrantedAuthoritiesConverter autoridades = new JwtGrantedAuthoritiesConverter();
        autoridades.setAuthoritiesClaimName("perfil");
        autoridades.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter conversor = new JwtAuthenticationConverter();
        conversor.setJwtGrantedAuthoritiesConverter(autoridades);

        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(h -> {
                    h.contentSecurityPolicy(c -> c.policyDirectives("default-src 'none'; frame-ancestors 'none'"));
                    h.referrerPolicy(r -> r.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER));
                    h.addHeaderWriter(new StaticHeadersWriter("Permissions-Policy",
                            "camera=(), microphone=(), geolocation=(), payment=()"));
                    // SEG-08: o HSTS liga só por FEIRA_HSTS (também no perfil prod), depois de o HTTPS funcionar no
                    // domínio, e vale só para ele (sem includeSubDomains), igual ao cabeçalho do Caddy.
                    if (propriedades.seguranca().hsts()) {
                        h.httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(false)
                                .maxAgeInSeconds(31_536_000));
                    } else {
                        h.httpStrictTransportSecurity(hsts -> hsts.disable());
                    }
                })
                .authorizeHttpRequests(a -> a
                        .requestMatchers(HttpMethod.POST, BASE + "/auth/feirante/login",
                                BASE + "/auth/diretoria/login").permitAll()
                        .requestMatchers(HttpMethod.PUT, BASE + "/auth/pin").hasRole("FEIRANTE")
                        .requestMatchers(HttpMethod.PUT, BASE + "/auth/senha").hasRole("DIRETORIA")
                        .requestMatchers(HttpMethod.GET, BASE + "/auth/me").hasAnyRole("FEIRANTE", "DIRETORIA")
                        .requestMatchers(HttpMethod.POST, BASE + "/public/bancas/*/reservas").permitAll()
                        .requestMatchers(HttpMethod.GET, BASE + "/public/reservas/*").permitAll()
                        // Canais ao vivo: só avisam, sem dado pessoal (CanaisAoVivo). O da reserva confere o código.
                        .requestMatchers(HttpMethod.GET, BASE + "/public/reservas/*/eventos",
                                BASE + "/public/vitrine/eventos").permitAll()
                        .requestMatchers(HttpMethod.GET, BASE + "/public/feira", BASE + "/public/saude",
                                BASE + "/public/categorias", BASE + "/public/bancas", BASE + "/public/bancas/*",
                                BASE + "/public/produtos", BASE + "/public/comunicados", BASE + "/public/imagens/*",
                                BASE + "/public/imagens/*/miniatura", BASE + "/public/comunicados/*/documento")
                        .permitAll()
                        .requestMatchers(BASE + "/admin/**").hasRole("DIRETORIA")
                        .requestMatchers(BASE + "/feirante/**").hasRole("FEIRANTE")
                        .anyRequest().denyAll())
                .oauth2ResourceServer(o -> o
                        .jwt(j -> j.jwtAuthenticationConverter(conversor))
                        .authenticationEntryPoint(naoAutenticado)
                        .accessDeniedHandler(semPermissao))
                .exceptionHandling(e -> e.authenticationEntryPoint(naoAutenticado)
                        .accessDeniedHandler(semPermissao))
                .addFilterAfter(new TrocaPendenteFiltro(), BearerTokenAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraLogin(relogio, propriedades.limiteLoginPorMinuto(),
                        propriedades.seguranca().proxiesConfiaveis()), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraLeiturasPublicas(relogio, propriedades.limitePublicoPorMinuto(),
                        propriedades.seguranca().proxiesConfiaveis()), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraImagens(relogio, propriedades.limiteImagemPorMinuto(),
                        propriedades.seguranca().proxiesConfiaveis()), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraReservas(relogio, propriedades.limiteReservaPorMinuto(),
                        Duration.ofMinutes(1), propriedades.seguranca().proxiesConfiaveis()),
                        UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraReservas(relogio, propriedades.limiteReservaPorHora(),
                        Duration.ofHours(1), propriedades.seguranca().proxiesConfiaveis()),
                        UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(LimitePorIpFilter.paraConsultasDeReserva(relogio,
                        propriedades.limiteConsultaReservaPorMinuto(), propriedades.seguranca().proxiesConfiaveis()),
                        UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
