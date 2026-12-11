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

    /** Nome e telefone vêm já validados e normalizados (E.164). */
    public void editar(String nome, String telefoneE164, Instant agora) {
        this.nome = nome;
        this.telefone = telefoneE164;
        this.atualizadoEm = agora;
    }

    /**
     * Troca o status e recalcula a visibilidade na vitrine. Na S2 só {@code ativo} aparece: a tolerância
     * do {@code inadimplente} chega com a rotina de cobrança (S7).
     */
    public void mudarStatus(StatusAssociado novo, Instant agora) {
        this.status = novo;
        this.visivelVitrine = novo == StatusAssociado.ATIVO;
        this.atualizadoEm = agora;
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

    public Instant atualizadoEm() {
        return atualizadoEm;
    }

    public boolean visivelVitrine() {
        return visivelVitrine;
    }
}
