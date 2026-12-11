package br.org.associacaofeirantes.reserva.domain;

/** Máquina de estados da reserva (RN-RES-04, Arquitetura 3.4). Os valores são gravados como texto. */
public enum EstadoReserva {
    PENDENTE, CONFIRMADA, RECUSADA, EXPIRADA, CONCLUIDA, ENCERRADA
}
