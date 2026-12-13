package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/** Mudança numa data que teria feira (FI-S1): cancelada (DD-1) ou em outro lugar. Uma por data. */
@Entity
@Table(name = "feira_data_excecao")
public class FeiraDataExcecao {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate data;

    @Enumerated(EnumType.STRING)
    @Column(length = 12)
    private TipoExcecao tipo;

    private Long localId;

    @Column(length = 120)
    private String motivo;

    private Long usuarioId;
    private Instant criadoEm;

    protected FeiraDataExcecao() {
    }

    public static FeiraDataExcecao nova(LocalDate data, TipoExcecao tipo, Long localId, String motivo,
            long usuarioId, Instant agora) {
        FeiraDataExcecao e = new FeiraDataExcecao();
        e.data = data;
        e.tipo = tipo;
        e.localId = tipo == TipoExcecao.OUTRO_LOCAL ? localId : null;
        e.motivo = motivo;
        e.usuarioId = usuarioId;
        e.criadoEm = agora;
        return e;
    }

    public Long id() {
        return id;
    }

    public LocalDate data() {
        return data;
    }

    public TipoExcecao tipo() {
        return tipo;
    }

    public boolean cancelada() {
        return tipo == TipoExcecao.CANCELADA;
    }

    public Long localId() {
        return localId;
    }

    public String motivo() {
        return motivo;
    }
}
