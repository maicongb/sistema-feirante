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
import java.util.UUID;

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

    /** Foto da carteirinha no módulo {@code arquivo} (F2-S5). Só a Diretoria põe; trocar apaga a antiga. */
    private UUID fotoArquivoId;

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
     * Troca de status pela Diretoria (suspender ou reativar). Suspenso some da vitrine e perde a data de
     * inadimplência; reativado volta visível, e a cobrança reavalia na mesma transação (S7).
     */
    public void mudarStatus(StatusAssociado novo, Instant agora) {
        this.status = novo;
        this.visivelVitrine = novo != StatusAssociado.SUSPENSO;
        this.inadimplenteDesde = null;
        this.atualizadoEm = agora;
    }

    /** Resultado da cobrança: status, desde e visibilidade juntos (RN-STA-01). */
    public void aplicarInadimplencia(StatusAssociado novo, LocalDate desde, boolean visivel, Instant agora) {
        this.status = novo;
        this.inadimplenteDesde = desde;
        this.visivelVitrine = visivel;
        this.atualizadoEm = agora;
    }

    /** Devolve a foto anterior, para quem chamou apagar o arquivo depois de gravar a troca. */
    public UUID trocarFoto(UUID novaFoto, Instant agora) {
        UUID anterior = this.fotoArquivoId;
        this.fotoArquivoId = novaFoto;
        this.atualizadoEm = agora;
        return anterior;
    }

    public UUID fotoArquivoId() {
        return fotoArquivoId;
    }

    public LocalDate inadimplenteDesde() {
        return inadimplenteDesde;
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
