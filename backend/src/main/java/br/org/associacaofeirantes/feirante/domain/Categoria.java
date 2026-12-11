package br.org.associacaofeirantes.feirante.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Categoria de produto (RN-VIT-05). Removida pela Diretoria fica desativada, nunca apagada. */
@Entity
@Table(name = "categoria")
public class Categoria {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String nome;

    private int ordem;

    private boolean ativa;

    protected Categoria() {
    }

    public static Categoria nova(String nome, int ordem) {
        Categoria c = new Categoria();
        c.nome = nome;
        c.ordem = ordem;
        c.ativa = true;
        return c;
    }

    public void renomear(String nome) {
        this.nome = nome;
    }

    public void desativar() {
        this.ativa = false;
    }

    /** Recriar com o mesmo nome reativa e leva para o fim da ordem. */
    public void reativar(String nome, int ordem) {
        this.nome = nome;
        this.ordem = ordem;
        this.ativa = true;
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

    public boolean ativa() {
        return ativa;
    }
}
