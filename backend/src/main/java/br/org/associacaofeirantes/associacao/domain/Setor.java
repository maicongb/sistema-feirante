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

/** Agrupa boxes (RN-BOX-01) dentro de um lugar da feira (FI-S2). {@code ordem} define a ordem de exibição. */
@Entity
@Table(name = "setor")
public class Setor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String nome;

    private int ordem;

    /** O lugar não muda depois de criado: os boxes do setor ficam nele. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "local_id", updatable = false)
    private LocalFeira local;

    protected Setor() {
    }

    public static Setor novo(String nome, int ordem, LocalFeira local) {
        Setor s = new Setor();
        s.nome = nome;
        s.ordem = ordem;
        s.local = local;
        return s;
    }

    public void alterar(String nome, int ordem) {
        this.nome = nome;
        this.ordem = ordem;
    }

    public Long id() {
        return id;
    }

    public String nome() {
        return nome;
    }

    public int ordem() {
        return ordem;
    }

    public LocalFeira local() {
        return local;
    }
}
