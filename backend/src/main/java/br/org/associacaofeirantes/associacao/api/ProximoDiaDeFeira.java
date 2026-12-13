package br.org.associacaofeirantes.associacao.api;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.Optional;

/** O próximo dia de feira aberto, para a reserva (RN-RES-03). Vazio quando não há dia ativo. */
public interface ProximoDiaDeFeira {

    Optional<Dia> proximo();

    /** {@code localNome} e {@code localEndereco}: onde a feira acontece nessa data (FI-S1); o endereço pode faltar. */
    record Dia(LocalDate data, LocalTime abertura, LocalTime fechamento, String localNome, String localEndereco) {
    }
}
