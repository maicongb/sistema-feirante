package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "associado")
public class Associado {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long usuarioId;

    @Column(nullable = false, length = 120)
    private String nome;

    @Column(nullable = false, length = 14)
    private String telefone;

    @Convert(converter = StatusAssociadoConverter.class)
    @Column(nullable = false, length = 20)
    private StatusAssociado status;

    private LocalDate inadimplenteDesde;
    private boolean visivelVitrine;

    @Version
    private int versao;

    private Instant criadoEm;
    private Instant atualizadoEm;

    protected Associado() {
    }

    public static Associado novo(long usuarioId, String nome, String telefoneE164, Instant agora) {
        Associado a = new Associado();
        a.usuarioId = usuarioId;
        a.nome = nome;
        a.telefone = telefoneE164;
        a.status = StatusAssociado.ATIVO;
        a.visivelVitrine = true;
        a.criadoEm = agora;
        a.atualizadoEm = agora;
        return a;
    }

    public Long id() {
        return id;
    }

    public Long usuarioId() {
        return usuarioId;
    }

    public String nome() {
        return nome;
    }

    public String telefone() {
        return telefone;
    }

    public StatusAssociado status() {
        return status;
    }

    public Instant criadoEm() {
        return criadoEm;
    }
}
