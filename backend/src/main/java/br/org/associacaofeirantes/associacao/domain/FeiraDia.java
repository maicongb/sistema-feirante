package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.DayOfWeek;
import java.time.LocalTime;

/**
 * Dia da semana em que a feira funciona (RN-DIA-01). {@code diaSemana} segue a ISO: 1 = segunda, 7 = domingo.
 * {@code localId} é o lugar de costume daquele dia (FI-S1, feira itinerante).
 */
@Entity
@Table(name = "feira_dia")
public class FeiraDia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private short diaSemana;
    private LocalTime abertura;
    private LocalTime fechamento;
    private boolean ativo;
    private Long localId;

    protected FeiraDia() {
    }

    public static FeiraDia novo(int diaSemana, LocalTime abertura, LocalTime fechamento, boolean ativo) {
        return novo(diaSemana, abertura, fechamento, ativo, null);
    }

    public static FeiraDia novo(int diaSemana, LocalTime abertura, LocalTime fechamento, boolean ativo,
            Long localId) {
        FeiraDia d = new FeiraDia();
        d.diaSemana = (short) diaSemana;
        d.alterar(abertura, fechamento, ativo);
        d.localId = localId;
        return d;
    }

    public void mudarLocal(Long localId) {
        this.localId = localId;
    }

    public void alterar(LocalTime abertura, LocalTime fechamento, boolean ativo) {
        this.abertura = abertura;
        this.fechamento = fechamento;
        this.ativo = ativo;
    }

    public int diaSemana() {
        return diaSemana;
    }

    public DayOfWeek diaDaSemana() {
        return DayOfWeek.of(diaSemana);
    }

    public LocalTime abertura() {
        return abertura;
    }

    public LocalTime fechamento() {
        return fechamento;
    }

    public boolean ativo() {
        return ativo;
    }

    public Long localId() {
        return localId;
    }
}
