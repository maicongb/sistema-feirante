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
        int limiteImagemPorMinuto,
        int limiteConsultaReservaPorMinuto,
        DiretoriaInicial diretoriaInicial,
        Rotinas rotinas,
        Push push) {

    public FeiraProperties {
        if (seguranca == null) {
            throw new IllegalStateException("Faltam as propriedades feira.seguranca.*");
        }
        rotinas = rotinas == null ? new Rotinas(true, 500) : rotinas;
        push = push == null ? new Push(null, null, null) : push;
        // F2-S3: fotos da vitrine têm limite próprio (C-8); uma página com 50 produtos pede 50 imagens.
        limiteImagemPorMinuto = limiteImagemPorMinuto > 0 ? limiteImagemPorMinuto : 600;
        // F2-S9: consulta da reserva pelo código, por IP (pronto 2). Era 5; subiu para 20 com o canal ao vivo, porque
        // abrir o canal e buscar de novo ao reconectar também contam, e vários clientes dividem o Wi-Fi da feira.
        limiteConsultaReservaPorMinuto = limiteConsultaReservaPorMinuto > 0 ? limiteConsultaReservaPorMinuto : 20;
    }

    /** Rotinas agendadas (S5): ligadas por padrão; os testes as desligam e chamam o serviço direto. */
    public record Rotinas(boolean habilitadas, int loteAnonimizacao) {
        public Rotinas {
            if (loteAnonimizacao < 1) {
                throw new IllegalStateException("feira.rotinas.lote-anonimizacao precisa ser ao menos 1.");
            }
        }
    }

    /** SEG-10 (revisão de segurança de 13/12/2026): o pepper tem o mesmo mínimo do segredo do JWT. */
    public static final int TAMANHO_MINIMO_DO_PEPPER = 32;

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
            if (pepperPin == null || pepperPin.getBytes(StandardCharsets.UTF_8).length < TAMANHO_MINIMO_DO_PEPPER) {
                throw new IllegalStateException(
                        "O pepper do PIN precisa ter ao menos " + TAMANHO_MINIMO_DO_PEPPER + " bytes.");
            }
            // SEG-10: com o mesmo valor, quem descobre um dos dois segredos tem os dois.
            if (pepperPin.equals(jwtSegredo)) {
                throw new IllegalStateException("O pepper do PIN precisa ser diferente do segredo do JWT.");
            }
            proxiesConfiaveis = proxiesConfiaveis == null ? List.of() : List.copyOf(proxiesConfiaveis);
        }
    }

    /**
     * Aviso no celular (Web Push com VAPID). Sem as duas chaves o aviso fica desligado e o app esconde o botão. A chave
     * privada vem só do ambiente e nunca vai para log nem resposta. O contato é o {@code mailto:} que os serviços de
     * push pedem para falar com quem envia.
     */
    public record Push(String chavePublica, String chavePrivada, String contato) {
        public Push {
            chavePublica = chavePublica == null ? "" : chavePublica.trim();
            chavePrivada = chavePrivada == null ? "" : chavePrivada.trim();
            contato = contato == null || contato.isBlank() ? "mailto:contato@exemplo.org" : contato.trim();
        }

        public boolean ligado() {
            return !chavePublica.isEmpty() && !chavePrivada.isEmpty();
        }
    }

    public record DiretoriaInicial(String email, String senha) {
        public boolean configurada() {
            return email != null && !email.isBlank() && senha != null && !senha.isBlank();
        }
    }
}
