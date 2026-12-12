package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.RepeatedTest;

/** F2-S1, critério 10: A desativa B e B desativa A ao mesmo tempo; sobra exatamente uma conta ativa. */
class UltimaContaAtivaConcorrenteIT extends ContasBase {

    @RepeatedTest(5)
    void desativacoesCruzadasDeixamUmaContaAtiva() throws Exception {
        String tokenA = tokenDiretoria();
        long idA = idDaInicial();
        String tokenB = contaPronta("Bruna", "bruna@teste.local", "senha da bruna 1");
        long idB = jdbc.queryForObject("SELECT id FROM usuario WHERE login = 'bruna@teste.local'", Long.class);

        CountDownLatch largada = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Callable<Integer>> pedidos = List.of(
                    () -> {
                        largada.await();
                        return definirAtiva(tokenA, idB, false).andReturn().getResponse().getStatus();
                    },
                    () -> {
                        largada.await();
                        return definirAtiva(tokenB, idA, false).andReturn().getResponse().getStatus();
                    });
            List<Future<Integer>> respostas = pedidos.stream().map(pool::submit).toList();
            largada.countDown();
            List<Integer> status = respostas.stream().map(f -> {
                try {
                    return f.get();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }).toList();
            assertThat(status).containsExactlyInAnyOrder(204, 409);
        } finally {
            pool.shutdownNow();
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA' AND ativo",
                Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'CONTA_DESATIVADA'",
                Integer.class)).isEqualTo(1);
    }
}
