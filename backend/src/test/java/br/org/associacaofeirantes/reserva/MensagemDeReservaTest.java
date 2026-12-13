package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.reserva.domain.CodigoDeReserva;
import br.org.associacaofeirantes.reserva.domain.EstadoReserva;
import br.org.associacaofeirantes.reserva.domain.MensagemDeReserva;
import br.org.associacaofeirantes.reserva.domain.MensagemDeReserva.Item;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class MensagemDeReservaTest {

    private static final List<Item> ITENS = List.of(new Item("tomate", "2 kg"), new Item("alface", "1 maço"));

    @Test
    void confirmacaoTrazNomeBancaCodigoDiaHorarioEItens() {
        String texto = MensagemDeReserva.para(EstadoReserva.CONFIRMADA, "Maria da Silva", "Frutas do Zé", "R7K2M9XP",
                LocalDate.of(2026, 12, 12), "09:30", ITENS);
        assertThat(texto).isEqualTo("Olá, Maria! Sua reserva R7K2M9XP na banca Frutas do Zé foi confirmada para "
                + "sábado, 12/12, às 09:30: 2 kg de tomate, 1 maço de alface. Pode retirar na banca.");
    }

    @Test
    void confirmacaoDizOndeRetirarQuandoAReservaTemLugar() {
        String texto = MensagemDeReserva.para(EstadoReserva.CONFIRMADA, "Joana", "Frutas do Zé", "R7K2M9XP",
                LocalDate.of(2027, 4, 15), "12:00", List.of(new Item("tomate", "2 kg")),
                "Estacionamento de Samambaia", "QS 1, Samambaia");
        assertThat(texto).isEqualTo("Olá, Joana! Sua reserva R7K2M9XP na banca Frutas do Zé foi confirmada para "
                + "quinta-feira, 15/04, às 12:00: 2 kg de tomate. Pode retirar na banca. "
                + "Local: Estacionamento de Samambaia, QS 1, Samambaia.");
        assertThat(MensagemDeReserva.para(EstadoReserva.CONFIRMADA, "Joana", "B", "R7K2M9XP",
                LocalDate.of(2027, 4, 15), "12:00", ITENS, "Praça do Riacho Fundo", null))
                .endsWith("Pode retirar na banca. Local: Praça do Riacho Fundo.");
    }

    @Test
    void recusaAgradeceSemListarItens() {
        String texto = MensagemDeReserva.para(EstadoReserva.RECUSADA, "Maria", "Frutas do Zé", "R7K2M9XP",
                LocalDate.of(2026, 12, 12), "09:30", ITENS);
        assertThat(texto).contains("Infelizmente").contains("R7K2M9XP").doesNotContain("tomate");
    }

    @Test
    void outrosEstadosNaoTemMensagem() {
        for (EstadoReserva e : List.of(EstadoReserva.PENDENTE, EstadoReserva.CONCLUIDA, EstadoReserva.EXPIRADA,
                EstadoReserva.ENCERRADA)) {
            assertThat(MensagemDeReserva.para(e, "Maria", "B", "AAAAAAAA", LocalDate.of(2026, 12, 12), "09:30", ITENS))
                    .isNull();
        }
    }

    @Test
    void codigoTemOitoCaracteresSemAmbiguos() {
        for (int i = 0; i < 500; i++) {
            assertThat(CodigoDeReserva.novo()).matches("[A-HJ-NP-Z2-9]{8}").doesNotContain("0", "O", "1", "I", "L");
        }
    }
}
