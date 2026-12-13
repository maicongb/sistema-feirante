package br.org.associacaofeirantes.associacao.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/** Data em que o feirante avisou que não vai (FI-S3, DI-1: só a Diretoria marca). A falta continua paga (DD-2). */
@Entity
@Table(name = "ausencia")
public class Ausencia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long associadoId;
    private LocalDate data;
    private Long usuarioId;
    private Instant criadoEm;

    protected Ausencia() {
    }

    public static Ausencia nova(long associadoId, LocalDate data, long usuarioId, Instant agora) {
        Ausencia a = new Ausencia();
        a.associadoId = associadoId;
        a.data = data;
        a.usuarioId = usuarioId;
        a.criadoEm = agora;
        return a;
    }

    public Long id() {
        return id;
    }

    public Long associadoId() {
        return associadoId;
    }

    public LocalDate data() {
        return data;
    }
}
