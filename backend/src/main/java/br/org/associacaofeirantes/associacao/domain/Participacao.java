package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.DayOfWeek;
import java.time.LocalDate;

/**
 * Dia da semana em que o feirante vai à feira, com início e fim (FI-S3, DD-3 e DD-4 do plano da feira itinerante).
 * Encerrar só fecha o período: o histórico fica, como no vínculo de box. {@code fim} é o último dia em que ele vai.
 */
@Entity
@Table(name = "participacao")
public class Participacao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long associadoId;
    private short diaSemana;
    private LocalDate inicio;
    private LocalDate fim;

    protected Participacao() {
    }

    public static Participacao nova(long associadoId, int diaSemana, LocalDate inicio) {
        Participacao p = new Participacao();
        p.associadoId = associadoId;
        p.diaSemana = (short) diaSemana;
        p.inicio = inicio;
        return p;
    }

    public void encerrar(LocalDate fim) {
        if (fim.isBefore(inicio)) {
            throw new IllegalArgumentException("O fim não pode ser antes do início.");
        }
        this.fim = fim;
    }

    /** Desfaz o encerramento: o período volta a ficar aberto, sem data final. */
    public void reabrir() {
        this.fim = null;
    }

    /** Vai nesta data: o dia da semana bate e a data está dentro do período. */
    public boolean valeEm(LocalDate data) {
        return data.getDayOfWeek().getValue() == diaSemana && !data.isBefore(inicio)
                && (fim == null || !data.isAfter(fim));
    }

    /** Ainda vale hoje ou vai valer (não terminou antes de hoje). */
    public boolean vigenteOuFutura(LocalDate hoje) {
        return fim == null || !fim.isBefore(hoje);
    }

    public Long id() {
        return id;
    }

    public Long associadoId() {
        return associadoId;
    }

    public int diaSemana() {
        return diaSemana;
    }

    public DayOfWeek diaDaSemana() {
        return DayOfWeek.of(diaSemana);
    }

    public LocalDate inicio() {
        return inicio;
    }

    public LocalDate fim() {
        return fim;
    }
}
