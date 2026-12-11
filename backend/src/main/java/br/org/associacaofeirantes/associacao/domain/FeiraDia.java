package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.DayOfWeek;
import java.time.LocalTime;

/** Dia da semana em que a feira funciona (RN-DIA-01). {@code diaSemana} segue a ISO: 1 = segunda, 7 = domingo. */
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

    protected FeiraDia() {
    }

    public static FeiraDia novo(int diaSemana, LocalTime abertura, LocalTime fechamento, boolean ativo) {
        FeiraDia d = new FeiraDia();
        d.diaSemana = (short) diaSemana;
        d.alterar(abertura, fechamento, ativo);
        return d;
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
}
