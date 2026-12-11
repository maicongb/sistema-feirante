package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/** Critério 11 da S8: duas leituras simultâneas do mesmo par gravam uma linha e as duas respondem 204. */
class LeituraConcorrenteIT extends ComunicadoBase {

    @Test
    void duasLeiturasSimultaneasGravamUmaLinha() throws Exception {
        cadastrar("Maria", TEL, "483915");
        long id = publicar("Aviso", "INTERNO");
        String token = tokenFeirante(TEL, "483915");
        int tentativas = 6;
        ExecutorService pool = Executors.newFixedThreadPool(tentativas);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Integer>> respostas = new ArrayList<>();
        for (int i = 0; i < tentativas; i++) {
            respostas.add(pool.submit(() -> {
                largada.await();
                return postar(FEIRANTE + "/" + id + "/leitura", token, "").andReturn().getResponse().getStatus();
            }));
        }
        largada.countDown();
        for (Future<Integer> r : respostas) {
            assertThat(r.get()).isEqualTo(204);
        }
        pool.shutdown();
        assertThat(leiturasNoBanco(id)).isEqualTo(1);
    }
}
