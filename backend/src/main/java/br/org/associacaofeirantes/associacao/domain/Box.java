package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;

/** Box numerado de um setor (RN-BOX-01), no lugar do setor (FI-S2). {@code valorIndividual} nulo usa o valor padrão da cobrança (US-12). */
@Entity
@Table(name = "box")
public class Box {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String numero;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "setor_id")
    private Setor setor;

    /** Sempre o lugar do setor (chave composta na V13): o box não muda de lugar. */
    @Column(name = "local_id", nullable = false, updatable = false)
    private Long localId;

    private BigDecimal valorIndividual;

    /** Posição do box no mapa: as duas ou nenhuma. Quem chama valida a faixa e as casas. */
    @Column(precision = 9, scale = 6)
    private BigDecimal latitude;

    @Column(precision = 9, scale = 6)
    private BigDecimal longitude;

    private boolean ativo;

    protected Box() {
    }

    public static Box novo(String numero, Setor setor) {
        Box b = new Box();
        b.numero = numero;
        b.setor = setor;
        b.localId = setor.local().id();
        b.ativo = true;
        return b;
    }

    /** O setor novo tem de ser do mesmo lugar ({@link #localId()}); quem chama confere antes. */
    public void alterar(String numero, Setor setor) {
        if (!setor.local().id().equals(localId)) {
            throw new IllegalArgumentException("O box não muda de lugar.");
        }
        this.numero = numero;
        this.setor = setor;
    }

    public void alterarValor(BigDecimal valorIndividual) {
        this.valorIndividual = valorIndividual;
    }

    public BigDecimal valorIndividual() {
        return valorIndividual;
    }

    /** Põe a posição (as duas coordenadas juntas) ou, com {@code null} nas duas, apaga. */
    public void posicionar(BigDecimal latitude, BigDecimal longitude) {
        if ((latitude == null) != (longitude == null)) {
            throw new IllegalArgumentException("Informe latitude e longitude juntas.");
        }
        this.latitude = latitude;
        this.longitude = longitude;
    }

    public BigDecimal latitude() {
        return latitude;
    }

    public BigDecimal longitude() {
        return longitude;
    }

    public Long id() {
        return id;
    }

    public String numero() {
        return numero;
    }

    public Setor setor() {
        return setor;
    }

    public Long localId() {
        return localId;
    }

    public boolean ativo() {
        return ativo;
    }
}
