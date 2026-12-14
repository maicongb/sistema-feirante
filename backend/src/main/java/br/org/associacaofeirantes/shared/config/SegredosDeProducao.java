package br.org.associacaofeirantes.shared.config;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * SEG-01 (revisão de segurança de 13/12/2026): em produção o sistema não sobe com um segredo que está no repositório,
 * que é público. Recusa os valores de exemplo ({@code deploy/.env.example}), os do perfil de teste e, a menos que o
 * ambiente E2E peça, os dos testes E2E ({@code e2e/.env.e2e}). Também recusa qualquer segredo que comece com
 * "troque", como os do exemplo.
 *
 * <p>A comparação é pelo SHA-256: o código guarda só o resumo, nunca o valor. O teste {@code SegredosDeProducaoTest}
 * lê os arquivos do repositório e confere que todo segredo deles continua recusado.
 */
@Component
@Profile("prod")
class SegredosDeProducao {

    /** Prefixo dos valores de {@code deploy/.env.example}. */
    static final String PREFIXO_DOS_EXEMPLOS = "troque";

    /** {@code deploy/.env.example} e {@code application-test.yml}: nunca valem em produção. */
    static final Set<String> EXEMPLOS = Set.of(
            "97ad3595fe7b49b5efb9ee4a12c5360311cbab4645b6116e4bf9f80792344563",
            "aeb930a0a0f0d75d80b15b12bbbfdccdf9565941473795b413f359dbdbd79fec",
            "7090190c9f80424e81004b5be1b9d95044191e1bb26da830e9373ebea54cd2cc",
            "a4e96fa4524b3381ae7396a61fc8e5f7b3c7eccbdb4614be0cd720fd647f7041",
            "db14f38a448cd76e4128ca8e6e89527d69f2ac7cfc4c104b44e531b9458772e4",
            "40f66da7a8608a403ad3397ce9b646d3dbd4f1f6a7a7e0c3951882198fd580ad",
            "869f87bf654a529d08067137d69a951ec2d99cd6bbcf20e3407613ebe6a9a57a");

    /**
     * {@code e2e/.env.e2e}: só valem na stack descartável dos testes E2E, que liga
     * {@code FEIRA_ACEITAR_SEGREDOS_DE_TESTE} no {@code e2e/compose.e2e.yml}. O {@code .env} de produção não liga essa
     * variável: o {@code deploy/docker-compose.yml} não a repassa ao backend.
     */
    static final Set<String> DE_TESTE = Set.of(
            "c181142fc6f9fbd2388d4d349528e6166af38f4db241709a95fe33335382e562",
            "924f277938a1887e89076b87a05ab9d32758f810cccaad2fce31fedba856f74e",
            "0dac0f73ab172133448002555f8a241ee553f5492c2f7eccd4314724d4310a40",
            "6d3c286a96c9b82184aecd31bf5643d68187d12086218a4ad7400157dc20bf60",
            "412204ed22467a97351e2ef98c42cb4e754dc48b3a8e5ec3353570e2170a9389");

    SegredosDeProducao(FeiraProperties propriedades,
            @Value("${spring.datasource.password:}") String senhaDoBanco,
            @Value("${FEIRA_ACEITAR_SEGREDOS_DE_TESTE:false}") boolean aceitarSegredosDeTeste) {
        Map<String, String> segredos = new LinkedHashMap<>();
        segredos.put("FEIRA_JWT_SEGREDO", propriedades.seguranca().jwtSegredo());
        segredos.put("FEIRA_PEPPER_PIN", propriedades.seguranca().pepperPin());
        segredos.put("FEIRA_DB_SENHA", senhaDoBanco);
        FeiraProperties.DiretoriaInicial inicial = propriedades.diretoriaInicial();
        segredos.put("FEIRA_DIRETORIA_SENHA", inicial == null ? null : inicial.senha());
        conferir(segredos, aceitarSegredosDeTeste);
    }

    /** Falha a subida listando só o nome das variáveis, nunca o valor. */
    static void conferir(Map<String, String> segredos, boolean aceitarSegredosDeTeste) {
        List<String> recusados = new ArrayList<>();
        segredos.forEach((nome, valor) -> {
            if (valor != null && !valor.isBlank() && recusado(valor, aceitarSegredosDeTeste)) {
                recusados.add(nome);
            }
        });
        if (!recusados.isEmpty()) {
            throw new IllegalStateException("Segredo de exemplo ou de teste em produção: " + String.join(", ", recusados)
                    + ". Esses valores estão no repositório, que é público. Gere valores novos e aleatórios no .env"
                    + " (docs/operacao.md, seção 1).");
        }
    }

    static boolean recusado(String valor, boolean aceitarSegredosDeTeste) {
        if (valor.strip().toLowerCase(Locale.ROOT).startsWith(PREFIXO_DOS_EXEMPLOS)) {
            return true;
        }
        String resumo = sha256(valor);
        return EXEMPLOS.contains(resumo) || (!aceitarSegredosDeTeste && DE_TESTE.contains(resumo));
    }

    static String sha256(String valor) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(valor.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
