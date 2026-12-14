package br.org.associacaofeirantes.shared.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** SEG-01: os segredos que estão no repositório público não sobem em produção. */
class SegredosDeProducaoTest {

    /** Os testes rodam em backend/: os arquivos de ambiente ficam um nível acima. */
    private static final Path RAIZ = Path.of("..");
    private static final List<String> VARIAVEIS_SECRETAS = List.of("FEIRA_DB_SENHA", "FEIRA_JWT_SEGREDO",
            "FEIRA_PEPPER_PIN", "FEIRA_DIRETORIA_SENHA");

    private static Map<String, String> segredosDoArquivo(String caminho) throws IOException {
        Map<String, String> segredos = new LinkedHashMap<>();
        for (String linha : Files.readAllLines(RAIZ.resolve(caminho))) {
            int igual = linha.indexOf('=');
            if (linha.startsWith("#") || igual < 0) {
                continue;
            }
            String nome = linha.substring(0, igual).trim();
            if (VARIAVEIS_SECRETAS.contains(nome)) {
                segredos.put(nome, linha.substring(igual + 1).trim());
            }
        }
        assertThat(segredos).as("segredos de " + caminho).containsOnlyKeys(VARIAVEIS_SECRETAS);
        return segredos;
    }

    @Test
    void todoSegredoDoExemploERecusadoSempre() throws IOException {
        segredosDoArquivo("deploy/.env.example").forEach((nome, valor) -> {
            assertThat(SegredosDeProducao.recusado(valor, false)).as(nome).isTrue();
            assertThat(SegredosDeProducao.recusado(valor, true)).as(nome + " nem no E2E").isTrue();
        });
    }

    @Test
    void segredosDoE2ESoValemQuandoOAmbienteE2EPede() throws IOException {
        segredosDoArquivo("e2e/.env.e2e").forEach((nome, valor) -> {
            assertThat(SegredosDeProducao.recusado(valor, false)).as(nome).isTrue();
            assertThat(SegredosDeProducao.recusado(valor, true)).as(nome + " no E2E").isFalse();
        });
    }

    @Test
    void valoresDoPerfilDeTesteNuncaValemEmProducao() {
        for (String valor : List.of("segredo-de-teste-com-pelo-menos-32-bytes-aaaa",
                "pepper-de-teste-com-pelo-menos-32-bytes-aaaa", "senha-de-teste-1234")) {
            assertThat(SegredosDeProducao.recusado(valor, true)).as(valor).isTrue();
        }
    }

    @Test
    void qualquerValorQueComecaComTroqueERecusado() {
        assertThat(SegredosDeProducao.recusado("Troque-isto-por-um-valor-aleatorio-de-verdade", false)).isTrue();
    }

    @Test
    void falhaListandoSoONomeDaVariavel() {
        Map<String, String> segredos = new LinkedHashMap<>();
        segredos.put("FEIRA_JWT_SEGREDO", "troque-por-um-segredo-aleatorio-com-pelo-menos-32-caracteres");
        segredos.put("FEIRA_PEPPER_PIN", "um-valor-aleatorio-de-verdade-com-mais-de-32-bytes");
        segredos.put("FEIRA_DIRETORIA_SENHA", null);
        assertThatThrownBy(() -> SegredosDeProducao.conferir(segredos, false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("FEIRA_JWT_SEGREDO")
                .hasMessageNotContaining("FEIRA_PEPPER_PIN")
                .hasMessageNotContaining("troque-por");
    }

    @Test
    void segredosNovosSobem() {
        Map<String, String> segredos = Map.of("FEIRA_JWT_SEGREDO", "4f1c9a0e7b2d4c6a8e0f1a3b5c7d9e1f2a4b6c8d",
                "FEIRA_PEPPER_PIN", "9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b3a2f1e0d", "FEIRA_DB_SENHA", "b7c1e9a2d4f6");
        assertThatCode(() -> SegredosDeProducao.conferir(segredos, false)).doesNotThrowAnyException();
    }
}
