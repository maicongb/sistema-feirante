package br.org.associacaofeirantes.arquitetura;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;
import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import org.junit.jupiter.api.Test;

/** AR-10: sem ciclos entre módulos e sem acesso a pacote interno de outro módulo. Também E01-REQ-14. */
@AnalyzeClasses(packages = "br.org.associacaofeirantes", importOptions = ImportOption.DoNotIncludeTests.class)
class ArquiteturaTest {

    private static final String[] INTERNOS_DO_AUTH = {"..auth.web..", "..auth.service..", "..auth.domain..",
            "..auth.repository.."};
    private static final String[] INTERNOS_DA_ASSOCIACAO = {"..associacao.web..", "..associacao.service..",
            "..associacao.domain..", "..associacao.repository.."};
    private static final String[] INTERNOS_DO_FEIRANTE = {"..feirante.web..", "..feirante.service..",
            "..feirante.domain..", "..feirante.repository.."};

    @ArchTest
    static final ArchRule semCiclosEntreModulos = slices().matching("br.org.associacaofeirantes.(*)..")
            .should().beFreeOfCycles();

    @ArchTest
    static final ArchRule associacaoSoUsaAApiDoAuth = noClasses().that().resideInAPackage("..associacao..")
            .should().dependOnClassesThat().resideInAnyPackage(INTERNOS_DO_AUTH);

    @ArchTest
    static final ArchRule authNaoDependeDeNinguem = noClasses().that().resideInAPackage("..auth..")
            .should().dependOnClassesThat().resideInAnyPackage("..associacao..", "..feirante..", "..vitrine..");

    @ArchTest
    static final ArchRule sharedNaoDependeDeModulos = noClasses().that().resideInAPackage("..shared..")
            .should().dependOnClassesThat()
            .resideInAnyPackage("..auth..", "..associacao..", "..feirante..", "..vitrine..", "..reserva..",
                    "..cobranca..", "..comunicado..");

    @ArchTest
    static final ArchRule feiranteSoUsaAApiDaAssociacao = noClasses().that().resideInAPackage("..feirante..")
            .should().dependOnClassesThat().resideInAnyPackage(concatenar(INTERNOS_DA_ASSOCIACAO, INTERNOS_DO_AUTH));

    @ArchTest
    static final ArchRule vitrineSoUsaApis = noClasses().that().resideInAPackage("..vitrine..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    concatenar(concatenar(INTERNOS_DA_ASSOCIACAO, INTERNOS_DO_FEIRANTE), INTERNOS_DO_AUTH));

    @ArchTest
    static final ArchRule ninguemDependeDaVitrine = noClasses().that().resideOutsideOfPackage("..vitrine..")
            .should().dependOnClassesThat().resideInAPackage("..vitrine..");

    @ArchTest
    static final ArchRule associacaoNaoDependeDoCatalogo = noClasses().that().resideInAPackage("..associacao..")
            .should().dependOnClassesThat().resideInAnyPackage("..feirante..", "..vitrine..");

    @ArchTest
    static final ArchRule reservaSoUsaApis = noClasses().that().resideInAPackage("..reserva..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    concatenar(concatenar(INTERNOS_DA_ASSOCIACAO, INTERNOS_DO_FEIRANTE), INTERNOS_DO_AUTH));

    @ArchTest
    static final ArchRule ninguemDependeDaReserva = noClasses().that().resideOutsideOfPackage("..reserva..")
            .should().dependOnClassesThat().resideInAPackage("..reserva..");

    @ArchTest
    static final ArchRule feiranteEAssociacaoNaoDependemDaReserva = noClasses()
            .that().resideInAnyPackage("..feirante..", "..associacao..", "..auth..", "..vitrine..")
            .should().dependOnClassesThat().resideInAPackage("..reserva..");

    @ArchTest
    static final ArchRule cobrancaSoUsaApis = noClasses().that().resideInAPackage("..cobranca..")
            .should().dependOnClassesThat().resideInAnyPackage(
                    concatenar(concatenar(INTERNOS_DA_ASSOCIACAO, INTERNOS_DO_FEIRANTE), INTERNOS_DO_AUTH));

    @ArchTest
    static final ArchRule associacaoNaoDependeDaCobranca = noClasses().that().resideInAnyPackage("..associacao..",
            "..feirante..", "..vitrine..", "..reserva..", "..auth..").should().dependOnClassesThat()
            .resideInAPackage("..cobranca..");

    @ArchTest
    static final ArchRule ninguemDependeDaCobranca = noClasses().that().resideOutsideOfPackage("..cobranca..")
            .should().dependOnClassesThat().resideInAPackage("..cobranca..");

    /**
     * S8: comunicados só usa a API da associação (total de associados e, na F2-S10, os contatos para o painel de
     * leitura) e do auth, nunca o miolo dos outros.
     */
    @ArchTest
    static final ArchRule comunicadoSoUsaApis = noClasses().that().resideInAPackage("..comunicado..")
            .should().dependOnClassesThat().resideInAnyPackage(concatenar(concatenar(
                    INTERNOS_DA_ASSOCIACAO, INTERNOS_DO_FEIRANTE), INTERNOS_DO_AUTH))
            .orShould().dependOnClassesThat().resideInAnyPackage("..vitrine..", "..reserva..", "..cobranca..");

    @ArchTest
    static final ArchRule ninguemDependeDoComunicado = noClasses().that().resideOutsideOfPackage("..comunicado..")
            .should().dependOnClassesThat().resideInAPackage("..comunicado..");

    /** F2-S3: a plataforma de arquivos não sabe de banca, vitrine nem de nenhum outro domínio (Arquitetura AR-10). */
    @ArchTest
    static final ArchRule arquivoNaoDependeDeDominio = noClasses().that().resideInAPackage("..arquivo..")
            .should().dependOnClassesThat().resideInAnyPackage("..auth..", "..associacao..", "..feirante..",
                    "..vitrine..", "..reserva..", "..cobranca..", "..comunicado..");

    /** F2-S3: quem guarda arquivo usa só {@code arquivo.api}. */
    @ArchTest
    static final ArchRule ninguemUsaOMioloDoArquivo = noClasses().that().resideOutsideOfPackage("..arquivo..")
            .should().dependOnClassesThat().resideInAnyPackage("..arquivo.service..");

    private static String[] concatenar(String[] a, String[] b) {
        String[] r = java.util.Arrays.copyOf(a, a.length + b.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    @ArchTest
    static final ArchRule camadasNaoSobem = noClasses()
            .that().resideInAnyPackage("..service..", "..repository..", "..domain..")
            .should().dependOnClassesThat().resideInAnyPackage("..web..");

    /**
     * O PIN só é entregue em mãos: nenhum código fala com e-mail, SMS ou HTTP de saída. A única exceção é o aviso de
     * reserva nova no celular (Web Push), que é a classe abaixo e só manda um texto fixo, sem dado de ninguém.
     */
    @ArchTest
    static final ArchRule semCanaisDeEnvioDoPin = noClasses()
            .that().doNotHaveFullyQualifiedName("br.org.associacaofeirantes.shared.push.EnviadorWebPush")
            .should().dependOnClassesThat()
            .resideInAnyPackage("jakarta.mail..", "org.springframework.mail..", "java.net.http..",
                    "org.springframework.web.client..", "org.springframework.web.reactive..");

    @Test
    void pomNaoTemDependenciaDeEnvio() throws Exception {
        String pom = Files.readString(Path.of("pom.xml")).toLowerCase(Locale.ROOT);
        assertThat(pom).doesNotContain("starter-mail", "twilio", "sms", "whatsapp", "webflux");
    }
}
