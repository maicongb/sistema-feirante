package br.org.associacaofeirantes.reserva.domain;

/** O que o feirante pode fazer com uma reserva: de que estado parte e para qual vai. */
public enum AcaoDoFeirante {
    CONFIRMAR(EstadoReserva.PENDENTE, EstadoReserva.CONFIRMADA),
    RECUSAR(EstadoReserva.PENDENTE, EstadoReserva.RECUSADA),
    CONCLUIR(EstadoReserva.CONFIRMADA, EstadoReserva.CONCLUIDA);

    private final EstadoReserva origem;
    private final EstadoReserva destino;

    AcaoDoFeirante(EstadoReserva origem, EstadoReserva destino) {
        this.origem = origem;
        this.destino = destino;
    }

    public EstadoReserva origem() {
        return origem;
    }

    public EstadoReserva destino() {
        return destino;
    }
}
