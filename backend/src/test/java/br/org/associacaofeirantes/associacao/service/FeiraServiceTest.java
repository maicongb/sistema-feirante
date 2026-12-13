package br.org.associacaofeirantes.associacao.service;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.TipoExcecao;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Próxima feira (contrato GET /public/feira). 2026-12-12 é um sábado. */
class FeiraServiceTest {

    private static final FeiraDia QUARTA = FeiraDia.novo(3, LocalTime.of(16, 0), LocalTime.of(21, 0), true);
    private static final FeiraDia SABADO = FeiraDia.novo(6, LocalTime.of(7, 0), LocalTime.of(13, 0), true);

    @Test
    void hojeContaEnquantoAFeiraNaoFechou() {
        var proxima = FeiraService.proxima(List.of(QUARTA, SABADO), LocalDateTime.of(2026, 12, 12, 12, 59));
        assertThat(proxima).get().extracting(FeiraService.ProximaFeira::data).isEqualTo(LocalDate.of(2026, 12, 12));
    }

    @Test
    void depoisDoFechamentoPassaParaOProximoDiaAtivo() {
        var proxima = FeiraService.proxima(List.of(QUARTA, SABADO), LocalDateTime.of(2026, 12, 12, 13, 0));
        assertThat(proxima).get().satisfies(p -> {
            assertThat(p.data()).isEqualTo(LocalDate.of(2026, 12, 16));
            assertThat(p.dia().diaSemana()).isEqualTo(3);
        });
    }

    @Test
    void umSoDiaNaSemanaJaFechadoVoltaEmSeteDias() {
        var proxima = FeiraService.proxima(List.of(SABADO), LocalDateTime.of(2026, 12, 12, 18, 0));
        assertThat(proxima).get().extracting(FeiraService.ProximaFeira::data).isEqualTo(LocalDate.of(2026, 12, 19));
    }

    @Test
    void semDiaAtivoNaoHaProximaFeira() {
        assertThat(FeiraService.proxima(List.of(), LocalDateTime.of(2026, 12, 12, 8, 0))).isEmpty();
    }

    /** FI-S1 (DD-1): data cancelada é pulada; a próxima é a do dia seguinte que tem feira. */
    @Test
    void dataCanceladaEhPulada() {
        LocalDate quarta = LocalDate.of(2026, 12, 16);
        var cancelada = FeiraDataExcecao.nova(quarta, TipoExcecao.CANCELADA, null, null, 1, Instant.EPOCH);
        var proxima = FeiraService.proxima(List.of(QUARTA), Map.of(quarta, cancelada),
                LocalDateTime.of(2026, 12, 12, 13, 0));
        assertThat(proxima).get().extracting(FeiraService.ProximaFeira::data).isEqualTo(LocalDate.of(2026, 12, 23));
    }

    /** FI-S1: data em outro lugar usa o lugar da mudança; as outras usam o lugar de costume. */
    @Test
    void dataEmOutroLugarUsaOLugarDaMudanca() {
        FeiraDia quartaNaPraca = FeiraDia.novo(3, LocalTime.of(7, 0), LocalTime.of(13, 0), true, 10L);
        LocalDate quarta = LocalDate.of(2026, 12, 16);
        var outroLugar = FeiraDataExcecao.nova(quarta, TipoExcecao.OUTRO_LOCAL, 20L, "Obra", 1, Instant.EPOCH);
        var agora = LocalDateTime.of(2026, 12, 12, 13, 0);
        assertThat(FeiraService.proxima(List.of(quartaNaPraca), Map.of(quarta, outroLugar), agora)).get()
                .satisfies(p -> {
                    assertThat(p.data()).isEqualTo(quarta);
                    assertThat(p.localId()).isEqualTo(20L);
                });
        assertThat(FeiraService.proxima(List.of(quartaNaPraca), Map.of(), agora)).get()
                .extracting(FeiraService.ProximaFeira::localId).isEqualTo(10L);
    }

    @Test
    void todasAsDatasCanceladasNaoTemProximaFeira() {
        Map<LocalDate, FeiraDataExcecao> canceladas = new HashMap<>();
        LocalDate dia = LocalDate.of(2026, 12, 12);
        for (int i = 0; i <= 61; i++) {
            canceladas.put(dia.plusDays(i), FeiraDataExcecao.nova(dia.plusDays(i), TipoExcecao.CANCELADA, null,
                    null, 1, Instant.EPOCH));
        }
        assertThat(FeiraService.proxima(List.of(SABADO), canceladas, LocalDateTime.of(2026, 12, 12, 8, 0)))
                .isEmpty();
    }

    /**
     * FI-S4: as datas da vitrine nos próximos 7 dias. Sábado 12/12 depois do fechamento fica de fora; a quarta 16/12
     * cancelada também; a quarta 23/12 já passa dos 7 dias; o sábado 19/12 entra em outro lugar.
     */
    @Test
    void datasDosProximosSeteDiasSemAsCanceladasEComOLugarDaMudanca() {
        LocalDate quarta = LocalDate.of(2026, 12, 16);
        LocalDate sabado = LocalDate.of(2026, 12, 19);
        Map<LocalDate, FeiraDataExcecao> mudancas = Map.of(
                quarta, FeiraDataExcecao.nova(quarta, TipoExcecao.CANCELADA, null, null, 1, Instant.EPOCH),
                sabado, FeiraDataExcecao.nova(sabado, TipoExcecao.OUTRO_LOCAL, 20L, null, 1, Instant.EPOCH));
        var datas = FeiraService.datas(List.of(QUARTA, SABADO), mudancas, LocalDateTime.of(2026, 12, 12, 13, 0), 8);
        assertThat(datas).extracting(FeiraService.DataDeFeira::data).containsExactly(sabado);
        assertThat(datas.get(0).localId()).isEqualTo(20L);
        assertThat(datas.get(0).outroLugar()).isTrue();

        var antesDeFechar = FeiraService.datas(List.of(QUARTA, SABADO), Map.of(),
                LocalDateTime.of(2026, 12, 12, 8, 0), 7);
        assertThat(antesDeFechar).extracting(FeiraService.DataDeFeira::data)
                .containsExactly(LocalDate.of(2026, 12, 12), quarta);
        assertThat(antesDeFechar.get(0).outroLugar()).isFalse();
    }
}
