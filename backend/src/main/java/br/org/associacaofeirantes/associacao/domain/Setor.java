package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Agrupa boxes (RN-BOX-01). {@code ordem} define a ordem de exibição. */
@Entity
@Table(name = "setor")
public class Setor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String nome;

    private int ordem;

    protected Setor() {
    }

    public static Setor novo(String nome, int ordem) {
        Setor s = new Setor();
        s.nome = nome;
        s.ordem = ordem;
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
}
