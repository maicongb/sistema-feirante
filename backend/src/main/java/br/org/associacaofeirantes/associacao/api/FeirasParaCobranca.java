package br.org.associacaofeirantes.associacao.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;

/**
 * O que a cobrança por dia de feira precisa saber (FI-S5): as datas de feira de um mês, com o lugar e se foram
 * canceladas, e os dias da banca de cada associado.
 */
public interface FeirasParaCobranca {

    /**
     * Datas do mês nos dias da semana em que hoje há feira, em ordem. Data cancelada vem marcada (não se cobra); data
     * em outro lugar vem com o lugar da mudança.
     */
    List<DataDoMes> datas(YearMonth mes);

    /** Os dias da banca de todos os associados que têm algum, por associado. */
    Map<Long, List<Periodo>> periodos();

    /** {@code valorDoLugar} é o valor por feira próprio do lugar, nulo quando o lugar usa o valor geral. */
    record DataDoMes(LocalDate data, String lugar, BigDecimal valorDoLugar, boolean cancelada) {
    }

    /** Um dia da banca: dia da semana (1 = segunda) e o período em que vale; {@code fim} nulo é sem fim. */
    record Periodo(int diaSemana, LocalDate inicio, LocalDate fim) {

        public boolean valeEm(LocalDate data) {
            return data.getDayOfWeek().getValue() == diaSemana && !data.isBefore(inicio)
                    && (fim == null || !data.isAfter(fim));
        }
    }
}
