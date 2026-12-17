package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.shared.aovivo.AvisoAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import br.org.associacaofeirantes.shared.push.AvisoDePush;
import org.springframework.context.ApplicationEventPublisher;

/**
 * Quem precisa saber quando uma reserva muda: a banca (todos os aparelhos do feirante) e, quando já tem código, o
 * cliente que a acompanha. O aviso sai depois do commit (veja {@code CanaisAoVivo}) e não leva dado pessoal.
 */
final class AvisosDeReserva {

    private AvisosDeReserva() {
    }

    /** A reserva mudou (resposta do feirante, Pix, expiração): avisa a banca e o cliente. */
    static void mudou(ApplicationEventPublisher eventos, long associadoId, String codigo) {
        eventos.publishEvent(AvisoAoVivo.reservaMudou(Topicos.feirante(associadoId)));
        eventos.publishEvent(AvisoAoVivo.reservaMudou(Topicos.reserva(codigo)));
    }

    /**
     * Reserva nova: só a banca, porque o cliente ainda nem abriu a tela de acompanhamento. Quem está com o app fechado
     * recebe também o aviso no celular (sem nenhum dado da reserva).
     */
    static void nova(ApplicationEventPublisher eventos, long associadoId) {
        eventos.publishEvent(AvisoAoVivo.reservaMudou(Topicos.feirante(associadoId)));
        eventos.publishEvent(new AvisoDePush(associadoId));
    }
}
