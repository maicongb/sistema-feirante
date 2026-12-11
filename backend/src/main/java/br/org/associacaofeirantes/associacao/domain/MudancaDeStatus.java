package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/** Uma linha do histórico de status: quem, quando, de qual para qual (RN-ASS-05). Nunca é alterada. */
@Entity
@Table(name = "associado_status_hist")
public class MudancaDeStatus {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long associadoId;

    @Convert(converter = StatusAssociadoConverter.class)
    private StatusAssociado statusAnterior;

    @Convert(converter = StatusAssociadoConverter.class)
    @Column(nullable = false)
    private StatusAssociado statusNovo;

    @Enumerated(EnumType.STRING)
    private OrigemMudancaStatus origem;

    private Long usuarioId;

    @Column(length = 300)
    private String motivo;

    private Instant criadoEm;

    protected MudancaDeStatus() {
    }

    public static MudancaDeStatus registrar(long associadoId, StatusAssociado anterior, StatusAssociado novo,
            OrigemMudancaStatus origem, Long usuarioId, String motivo, Instant agora) {
        MudancaDeStatus m = new MudancaDeStatus();
        m.associadoId = associadoId;
        m.statusAnterior = anterior;
        m.statusNovo = novo;
        m.origem = origem;
        m.usuarioId = usuarioId;
        m.motivo = motivo;
        m.criadoEm = agora;
        return m;
    }

    public Long id() {
        return id;
    }

    public StatusAssociado statusAnterior() {
        return statusAnterior;
    }

    public StatusAssociado statusNovo() {
        return statusNovo;
    }

    public OrigemMudancaStatus origem() {
        return origem;
    }

    public Long usuarioId() {
        return usuarioId;
    }

    public String motivo() {
        return motivo;
    }

    public Instant criadoEm() {
        return criadoEm;
    }
}
