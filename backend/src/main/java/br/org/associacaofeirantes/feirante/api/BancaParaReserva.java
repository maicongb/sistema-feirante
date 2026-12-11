package br.org.associacaofeirantes.feirante.api;

import java.util.Optional;

/** O que a reserva precisa saber da banca de um feirante (a leitura pública vem de {@link CatalogoPublico}). */
public interface BancaParaReserva {

    Optional<Banca> doAssociado(long associadoId);

    record Banca(long id, String nome) {
    }
}
