package br.org.associacaofeirantes.reserva;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

/** Arquitetura 4.4: 5 reservas por minuto e 20 por hora, por IP. */
@TestPropertySource(properties = {"feira.limite-reserva-por-minuto=5", "feira.limite-reserva-por-hora=20"})
class LimiteReservaIT extends IntegracaoBase {

    private void enviar(long banca, long produto, int vezes, int esperado) throws Exception {
        for (int i = 0; i < vezes; i++) {
            // Telefone diferente a cada envio para o limite de negócio não atrapalhar.
            String telefone = "119" + String.format("%08d", (int) (Math.random() * 99_999_999));
            reservar(banca, UUID.randomUUID().toString(), corpoDeReserva(telefone, produto))
                    .andExpect(status().is(esperado));
        }
    }

    @Test
    void sextaRequisicaoNoMinutoRecebe429ComEsperaEHoraTambemLimita() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        enviar(ids[0], ids[1], 5, 201);
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11955554444", ids[1]))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.codigo").value("LIMITE_DE_REQUISICOES"))
                .andExpect(jsonPath("$.detail").value("Muitas reservas seguidas. Tente mais tarde."));
        // A leitura da vitrine não conta na regra da reserva.
        buscar("/api/v1/public/bancas/" + ids[0], null).andExpect(status().isOk());

        for (int lote = 0; lote < 3; lote++) {
            relogio.avancar(Duration.ofSeconds(61));
            enviar(ids[0], ids[1], 5, 201);
        }
        // 20 na última hora: mesmo com o minuto livre, a 21ª é recusada.
        relogio.avancar(Duration.ofSeconds(61));
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11955554444", ids[1]))
                .andExpect(status().isTooManyRequests());

        relogio.avancar(Duration.ofHours(1));
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11955554444", ids[1]))
                .andExpect(status().isCreated());
    }
}
