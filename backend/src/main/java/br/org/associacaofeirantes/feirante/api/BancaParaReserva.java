package br.org.associacaofeirantes.feirante.api;

import java.util.Optional;

/** O que a reserva precisa saber da banca de um feirante (a leitura pública vem de {@link CatalogoPublico}). */
public interface BancaParaReserva {

    Optional<Banca> doAssociado(long associadoId);

    /** Id e nome da banca, mesmo oculta na vitrine: o cliente acompanha a própria reserva (F2-S9, C-5). */
    Optional<Banca> porId(long bancaId);

    record Banca(long id, String nome) {
    }
}
