package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Agenda a rotina de inadimplência (Arquitetura 3.3): todo dia às 00:10 no fuso da feira e uma vez ao iniciar, para
 * recuperar o que ficou para trás com o sistema parado. Uma falha é registrada e nunca derruba a aplicação.
 */
@Component
public class RotinasDeCobranca {

    private static final Logger LOG = LoggerFactory.getLogger(RotinasDeCobranca.class);

    private final RotinaDeInadimplencia rotina;
    private final boolean habilitadas;

    RotinasDeCobranca(RotinaDeInadimplencia rotina, FeiraProperties propriedades) {
        this.rotina = rotina;
        this.habilitadas = propriedades.rotinas().habilitadas();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void aoIniciar() {
        verificarInadimplencia();
    }

    @Scheduled(cron = "0 10 0 * * *", zone = "${feira.fuso}")
    public void verificarInadimplencia() {
        if (!habilitadas) {
            return;
        }
        try {
            rotina.executar();
        } catch (RuntimeException e) {
            LOG.error("A rotina de inadimplência falhou; tenta de novo na próxima execução.", e);
        }
    }
}
