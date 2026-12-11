package br.org.associacaofeirantes.shared.config;

import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** Propriedades tipadas. Os segredos vêm só do ambiente. */
@ConfigurationProperties("feira")
public record FeiraProperties(
        String fuso,
        Seguranca seguranca,
        int limiteLoginPorMinuto,
        int limitePublicoPorMinuto,
        int limiteReservaPorMinuto,
        int limiteReservaPorHora,
        DiretoriaInicial diretoriaInicial) {

    public FeiraProperties {
        if (seguranca == null) {
            throw new IllegalStateException("Faltam as propriedades feira.seguranca.*");
        }
    }

    public record Seguranca(
            String jwtSegredo,
            String pepperPin,
            int validadeTokenFeiranteDias,
            int validadeTokenDiretoriaHoras,
            List<String> proxiesConfiaveis,
            boolean hsts) {

        public Seguranca {
            if (jwtSegredo == null || jwtSegredo.getBytes(StandardCharsets.UTF_8).length < 32) {
                throw new IllegalStateException("O segredo do JWT precisa ter ao menos 32 bytes (256 bits).");
            }
            if (pepperPin == null || pepperPin.isBlank()) {
                throw new IllegalStateException("O pepper do PIN não foi informado.");
            }
            proxiesConfiaveis = proxiesConfiaveis == null ? List.of() : List.copyOf(proxiesConfiaveis);
        }
    }

    public record DiretoriaInicial(String email, String senha) {
        public boolean configurada() {
            return email != null && !email.isBlank() && senha != null && !senha.isBlank();
        }
    }
}
