package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;

/** Vínculo box–associado. Desvincular só fecha o período: o histórico fica (RN-BOX-03). */
@Entity
@Table(name = "box_vinculo")
public class BoxVinculo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "box_id")
    private Box box;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "associado_id")
    private Associado associado;

    private LocalDate inicio;
    private LocalDate fim;

    protected BoxVinculo() {
    }

    public static BoxVinculo novo(Box box, Associado associado, LocalDate hoje) {
        BoxVinculo v = new BoxVinculo();
        v.box = box;
        v.associado = associado;
        v.inicio = hoje;
        return v;
    }

    public void encerrar(LocalDate hoje) {
        this.fim = hoje;
    }

    public Long id() {
        return id;
    }

    public Box box() {
        return box;
    }

    public Associado associado() {
        return associado;
    }

    public LocalDate inicio() {
        return inicio;
    }

    public LocalDate fim() {
        return fim;
    }
}
