package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.shared.config.FeiraProperties;
import br.org.associacaofeirantes.shared.erro.ResumoDeExcecao;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Agenda as rotinas da cobrança (Arquitetura 3.3): inadimplência todo dia às 00:10 e, desde a F2-S4, apagar
 * comprovantes vencidos às 03:45 (antes do backup das 04:30), no fuso da feira. Ao iniciar, as duas rodam uma vez, para
 * recuperar o que ficou para trás com o sistema parado. Uma falha é registrada e nunca derruba a aplicação.
 */
@Component
public class RotinasDeCobranca {

    private static final Logger LOG = LoggerFactory.getLogger(RotinasDeCobranca.class);

    private final RotinaDeInadimplencia rotina;
    private final ApagarComprovantes comprovantes;
    private final boolean habilitadas;

    RotinasDeCobranca(RotinaDeInadimplencia rotina, ApagarComprovantes comprovantes, FeiraProperties propriedades) {
        this.rotina = rotina;
        this.comprovantes = comprovantes;
        this.habilitadas = propriedades.rotinas().habilitadas();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void aoIniciar() {
        verificarInadimplencia();
        apagarComprovantes();
    }

    @Scheduled(cron = "0 10 0 * * *", zone = "${feira.fuso}")
    public void verificarInadimplencia() {
        if (!habilitadas) {
            return;
        }
        try {
            rotina.executar();
        } catch (RuntimeException e) {
            LOG.error("A rotina de inadimplência falhou; tenta de novo na próxima execução. {}",
                    ResumoDeExcecao.de(e));
        }
    }

    @Scheduled(cron = "0 45 3 * * *", zone = "${feira.fuso}")
    public void apagarComprovantes() {
        if (!habilitadas) {
            return;
        }
        try {
            comprovantes.executar();
        } catch (RuntimeException e) {
            LOG.error("A rotina de apagar comprovantes falhou; tenta de novo na próxima execução. {}",
                    ResumoDeExcecao.de(e));
        }
    }
}
