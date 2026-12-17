package br.org.associacaofeirantes.shared.aovivo;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * Quem muda algo que o cliente vê na vitrine chama aqui, dentro da própria transação. O aviso só sai depois do commit
 * (veja {@link CanaisAoVivo}) e leva no máximo o id da banca. Os módulos que não conhecem a banca (associação: status,
 * dias, lugares, boxes) avisam "todas": a tela busca de novo, e o servidor responde 304 quando nada mudou para ela.
 */
@Component
public class AvisosDaVitrine {

    private final ApplicationEventPublisher eventos;

    AvisosDaVitrine(ApplicationEventPublisher eventos) {
        this.eventos = eventos;
    }

    public void mudouDaBanca(long bancaId) {
        eventos.publishEvent(AvisoAoVivo.vitrineMudou(bancaId));
    }

    public void mudouParaTodas() {
        eventos.publishEvent(AvisoAoVivo.vitrineMudouParaTodas());
    }
}
