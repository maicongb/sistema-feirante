package br.org.associacaofeirantes.shared.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Sem as chaves VAPID no ambiente, o aviso no celular fica desligado e nada é enviado. */
class AvisoNoCelularDesligadoIT extends IntegracaoBase {

    @TestConfiguration
    static class Falsos {
        @Bean
        @Primary
        AvisoNoCelularIT.EnviadorFalso enviadorFalso() {
            return new AvisoNoCelularIT.EnviadorFalso();
        }
    }

    @Autowired
    private AvisoNoCelularIT.EnviadorFalso enviador;

    @Test
    void semChavesOAppNaoOfereceEOServidorNaoEnvia() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");

        buscar(AvisoNoCelularIT.URL + "/chave", token).andExpect(status().isNotFound());
        colocar(AvisoNoCelularIT.URL + "/inscricao", token, "{\"endpoint\":\"https://fcm.googleapis.com/fcm/send/x\","
                + "\"chaves\":{\"p256dh\":\"" + AvisoNoCelularIT.P256DH + "\",\"auth\":\"" + AvisoNoCelularIT.AUTH + "\"}}")
                .andExpect(status().isNotFound());
        postar(AvisoNoCelularIT.URL + "/teste", token, "{}").andExpect(status().isNotFound());

        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977778888", ids[1]))
                .andExpect(status().isCreated());
        Thread.sleep(500);
        assertThat(enviador.enderecos).isEmpty();
    }
}
