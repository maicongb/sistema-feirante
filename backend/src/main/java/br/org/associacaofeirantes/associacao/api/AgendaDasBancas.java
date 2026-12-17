package br.org.associacaofeirantes.associacao.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * Em quais datas cada banca está na feira (FI-S4). Junta os dias da banca (FI-S3), as datas em que ela não vai e as
 * mudanças por data (FI-S1). Associado sem nenhum dia marcado vale ou valerá segue como antes: vai a todos os dias.
 */
public interface AgendaDasBancas {

    /** A próxima data em que a banca do associado está na feira, com o lugar e os horários (DI-9). */
    Optional<ProximoDiaDeFeira.Dia> proximaData(long associadoId);

    /** A feira dessa data, se tem (dia ativo e não cancelada). */
    Optional<FeiraNaData> feira(LocalDate data);

    /** Dos associados dados, os que estão na feira nessa data. Vazio se a data não tem feira. */
    Set<Long> naData(Collection<Long> associadoIds, LocalDate data);

    /** Os dias da semana em que o associado vai, com o lugar de costume, na ordem da semana. */
    List<DiaDaBanca> dias(long associadoId);

    /** O mesmo de {@link #dias(long)} para vários associados, lendo o calendário uma vez (cartazes da Diretoria). */
    Map<Long, List<DiaDaBanca>> dias(Collection<Long> associadoIds);

    /** Se a feira dessa data foi cancelada depois (DI-2). */
    boolean cancelada(LocalDate data);

    /** Se a Diretoria marcou que o associado não vai nessa data (DI-2). */
    boolean naoVai(long associadoId, LocalDate data);

    /** {@code outroLugar}: a feira dessa data foi para fora do lugar de costume (e aí não há box, DI-8). */
    record FeiraNaData(ProximoDiaDeFeira.Dia dia, boolean outroLugar) {
    }

    /** {@code desde}: só quando o dia começa a valer depois de hoje. {@code ate}: quando tem data para acabar. */
    record DiaDaBanca(int diaSemana, String localNome, String localEndereco, LocalDate desde, LocalDate ate) {
    }
}
