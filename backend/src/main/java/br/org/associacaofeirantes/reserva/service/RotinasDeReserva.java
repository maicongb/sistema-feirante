package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.erro.ResumoDeExcecao;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Agenda as rotinas da S5 (Arquitetura 3.3): expiração a cada 5 minutos e anonimização diária às 03:30 no fuso
 * da feira. Ao iniciar, as duas rodam uma vez, para recuperar o que ficou para trás com o sistema parado.
 * Uma falha é registrada e a próxima execução tenta de novo; nunca derruba a aplicação.
 */
@Component
public class RotinasDeReserva {

    private static final Logger LOG = LoggerFactory.getLogger(RotinasDeReserva.class);

    private final CicloDeVidaDaReserva ciclo;
    private final boolean habilitadas;

    RotinasDeReserva(CicloDeVidaDaReserva ciclo, FeiraProperties propriedades) {
        this.ciclo = ciclo;
        this.habilitadas = propriedades.rotinas().habilitadas();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void aoIniciar() {
        expirar();
        anonimizar();
    }

    @Scheduled(fixedDelayString = "PT5M", initialDelayString = "PT5M")
    public void expirar() {
        if (!habilitadas) {
            return;
        }
        try {
            ciclo.expirar();
        } catch (RuntimeException e) {
            LOG.error("A expiração de reservas falhou; tenta de novo na próxima execução. {}",
                    ResumoDeExcecao.de(e));
        }
    }

    @Scheduled(cron = "0 30 3 * * *", zone = "${feira.fuso}")
    public void anonimizar() {
        if (!habilitadas) {
            return;
        }
        try {
            ciclo.anonimizar();
        } catch (RuntimeException e) {
            LOG.error("A anonimização de reservas falhou; tenta de novo na próxima execução. {}",
                    ResumoDeExcecao.de(e));
        }
    }
}
