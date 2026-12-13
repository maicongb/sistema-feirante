package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.cobranca.domain.CalculoPorDia;
import br.org.associacaofeirantes.cobranca.domain.CalculoPorDia.Calculo;
import br.org.associacaofeirantes.cobranca.domain.CalculoPorDia.Feira;
import br.org.associacaofeirantes.cobranca.domain.ItemDaConta;
import br.org.associacaofeirantes.cobranca.domain.MotivoIgnorada;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;
import org.junit.jupiter.api.Test;

/**
 * FI-S5, pronto 1 a 3: os exemplos da seção 6 do plano da feira itinerante (abril de 2027). Segunda no estádio,
 * terça na Ceilândia, quarta no Riacho Fundo, quinta em Samambaia; 21/04 (quarta, Tiradentes) cancelada.
 */
class CalculoPorDiaTest {

    private static final YearMonth ABRIL = YearMonth.of(2027, 4);
    private static final LocalDate TIRADENTES = LocalDate.of(2027, 4, 21);
    private static final Map<DayOfWeek, String> LUGAR = Map.of(
            DayOfWeek.MONDAY, "Estádio", DayOfWeek.TUESDAY, "Ceilândia",
            DayOfWeek.WEDNESDAY, "Riacho Fundo", DayOfWeek.THURSDAY, "Samambaia");
    private static final Map<DayOfWeek, String> VALOR_DO_LUGAR = Map.of(
            DayOfWeek.MONDAY, "40.00", DayOfWeek.TUESDAY, "30.00",
            DayOfWeek.WEDNESDAY, "25.00", DayOfWeek.THURSDAY, "32.50");

    /** Datas de segunda a quinta do mês; com {@code porLugar}, cada lugar tem o seu valor. */
    private static List<Feira> feiras(YearMonth mes, boolean porLugar) {
        List<Feira> resultado = new ArrayList<>();
        for (LocalDate d = mes.atDay(1); !d.isAfter(mes.atEndOfMonth()); d = d.plusDays(1)) {
            String lugar = LUGAR.get(d.getDayOfWeek());
            if (lugar != null) {
                String valor = porLugar ? VALOR_DO_LUGAR.get(d.getDayOfWeek()) : "32.50";
                resultado.add(new Feira(d, lugar, new BigDecimal(valor), d.equals(TIRADENTES)));
            }
        }
        return resultado;
    }

    private static Predicate<LocalDate> dias(DayOfWeek... dias) {
        Set<DayOfWeek> set = Set.of(dias);
        return d -> set.contains(d.getDayOfWeek());
    }

    private static final Predicate<LocalDate> MARIA = dias(DayOfWeek.THURSDAY);
    private static final Predicate<LocalDate> JOAO = dias(DayOfWeek.MONDAY, DayOfWeek.TUESDAY,
            DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY);
    private static final Predicate<LocalDate> JOSE = dias(DayOfWeek.MONDAY, DayOfWeek.WEDNESDAY,
            DayOfWeek.THURSDAY);

    @Test
    void porDiaDeFeiraDaOsValoresDaTabelaDoPlano() {
        Calculo maria = CalculoPorDia.calcular(feiras(ABRIL, false), MARIA, true);
        assertThat(maria.gera()).isTrue();
        assertThat(maria.valor()).isEqualByComparingTo("162.00");
        assertThat(maria.itens()).extracting(ItemDaConta::descricao).containsExactly(
                "Quintas · Samambaia (01, 08, 15, 22, 29/04): 5 × R$ 32,50 = R$ 162,50",
                "Arredondamento: −R$ 0,50");
        assertThat(maria.itens().get(1).valor()).isEqualByComparingTo("-0.50");

        Calculo joao = CalculoPorDia.calcular(feiras(ABRIL, false), JOAO, true);
        assertThat(joao.valor()).isEqualByComparingTo("520.00");
        assertThat(joao.itens()).extracting(ItemDaConta::descricao)
                .contains("Quartas · Riacho Fundo (07, 14, 28/04): 3 × R$ 32,50 = R$ 97,50",
                        "Feira de 21/04 cancelada: não cobrada")
                .noneMatch(t -> t.startsWith("Arredondamento"));

        assertThat(CalculoPorDia.calcular(feiras(ABRIL, false), JOSE, true).valor())
                .isEqualByComparingTo("390.00");
    }

    @Test
    void naoVaiContaMasDataCanceladaNao() {
        // "Não vai" não entra no cálculo: a data continua na lista e o dia da banca vale nela (DD-2).
        Calculo maria = CalculoPorDia.calcular(feiras(ABRIL, false), MARIA, false);
        assertThat(maria.valor()).isEqualByComparingTo("162.50");
        assertThat(maria.itens()).hasSize(1);
        assertThat(maria.itens().get(0).descricao()).contains("22");

        Calculo soQuarta = CalculoPorDia.calcular(feiras(ABRIL, false), dias(DayOfWeek.WEDNESDAY), false);
        assertThat(soQuarta.valor()).isEqualByComparingTo("97.50");
        assertThat(soQuarta.itens().get(1).valor()).isNull();
    }

    @Test
    void diaMarcadoNoMeioDoMesContaSoDaliEmDiante() {
        LocalDate a19 = LocalDate.of(2027, 4, 19);
        Predicate<LocalDate> maria = MARIA.or(d -> d.getDayOfWeek() == DayOfWeek.MONDAY && !d.isBefore(a19));
        Calculo c = CalculoPorDia.calcular(feiras(ABRIL, false), maria, true);
        assertThat(c.valor()).isEqualByComparingTo("227.00");
        assertThat(c.itens()).extracting(ItemDaConta::descricao)
                .contains("Segundas · Estádio (19, 26/04): 2 × R$ 32,50 = R$ 65,00");
    }

    @Test
    void mesDeQuatroQuintasDaCentoETrinta() {
        Calculo maio = CalculoPorDia.calcular(feiras(YearMonth.of(2027, 5), false), MARIA, true);
        assertThat(maio.valor()).isEqualByComparingTo("130.00");
        assertThat(maio.itens()).extracting(ItemDaConta::descricao)
                .containsExactly("Quintas · Samambaia (06, 13, 20, 27/05): 4 × R$ 32,50 = R$ 130,00");
    }

    @Test
    void porDiaEPorLugarUsaOValorDeCadaLugar() {
        assertThat(CalculoPorDia.calcular(feiras(ABRIL, true), MARIA, true).valor()).isEqualByComparingTo("162.00");
        assertThat(CalculoPorDia.calcular(feiras(ABRIL, true), JOAO, true).valor()).isEqualByComparingTo("517.00");
        assertThat(CalculoPorDia.calcular(feiras(ABRIL, true), JOSE, true).valor()).isEqualByComparingTo("397.00");
    }

    @Test
    void semDataNoMesNaoGeraEUmaDataSoFicaNoSingular() {
        Calculo nenhuma = CalculoPorDia.calcular(feiras(ABRIL, false), d -> false, true);
        assertThat(nenhuma.gera()).isFalse();
        assertThat(nenhuma.motivo()).contains(MotivoIgnorada.SEM_FEIRA_NO_MES);

        // Só a quarta 21/04, cancelada: nada a cobrar.
        assertThat(CalculoPorDia.calcular(feiras(ABRIL, false), d -> d.equals(TIRADENTES), true).motivo())
                .contains(MotivoIgnorada.SEM_FEIRA_NO_MES);

        Calculo uma = CalculoPorDia.calcular(feiras(ABRIL, false), d -> d.getDayOfMonth() == 15, false);
        assertThat(uma.itens()).extracting(ItemDaConta::descricao)
                .containsExactly("Quinta · Samambaia (15/04): 1 × R$ 32,50 = R$ 32,50");
    }

    @Test
    void feiraEmOutroLugarFicaNumaLinhaPropria() {
        List<Feira> abril = new ArrayList<>(feiras(ABRIL, true));
        LocalDate dia15 = LocalDate.of(2027, 4, 15);
        abril.replaceAll(f -> f.data().equals(dia15) ? new Feira(dia15, "Riacho Fundo", new BigDecimal("25.00"),
                false) : f);
        Calculo maria = CalculoPorDia.calcular(abril, MARIA, false);
        assertThat(maria.valor()).isEqualByComparingTo("155.00");
        assertThat(maria.itens()).extracting(ItemDaConta::descricao).containsExactly(
                "Quintas · Samambaia (01, 08, 22, 29/04): 4 × R$ 32,50 = R$ 130,00",
                "Quinta · Riacho Fundo (15/04): 1 × R$ 25,00 = R$ 25,00");
    }
}
