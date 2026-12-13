package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Lugar onde a feira acontece (FI-S1, feira itinerante). Cada dia da semana tem o seu lugar de costume. O link do
 * mapa não é guardado: a tela o monta a partir do endereço.
 */
@Entity
@Table(name = "local_feira")
public class LocalFeira {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String nome;

    @Column(length = 200)
    private String endereco;

    private boolean ativo;

    /** FI-S5: valor de cada feira neste lugar na regra "por dia e por lugar". Nulo usa o valor geral. */
    @Column(precision = 10, scale = 2)
    private BigDecimal valorPorFeira;
    private Instant criadoEm;
    private Instant atualizadoEm;

    protected LocalFeira() {
    }

    public static LocalFeira novo(String nome, String endereco, Instant agora) {
        LocalFeira l = new LocalFeira();
        l.nome = nome;
        l.endereco = endereco;
        l.ativo = true;
        l.criadoEm = agora;
        l.atualizadoEm = agora;
        return l;
    }

    public void alterar(String nome, String endereco, boolean ativo, Instant agora) {
        this.nome = nome;
        this.endereco = endereco;
        this.ativo = ativo;
        this.atualizadoEm = agora;
    }

    public void definirValorPorFeira(BigDecimal valor, Instant agora) {
        this.valorPorFeira = valor;
        this.atualizadoEm = agora;
    }

    public BigDecimal valorPorFeira() {
        return valorPorFeira;
    }

    public Long id() {
        return id;
    }

    public String nome() {
        return nome;
    }

    public String endereco() {
        return endereco;
    }

    public boolean ativo() {
        return ativo;
    }
}
