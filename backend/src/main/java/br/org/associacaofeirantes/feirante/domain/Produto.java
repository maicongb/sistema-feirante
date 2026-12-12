package br.org.associacaofeirantes.feirante.domain;

import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** Produto da banca. Removido fica inativo; {@code precoInfo} é texto livre, sem cálculo (PM-7). */
@Entity
@Table(name = "produto")
public class Produto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long bancaId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "categoria_id")
    private Categoria categoria;

    @Column(nullable = false, length = 60)
    private String nome;

    @Column(nullable = false, length = 60)
    private String nomeBusca;

    @Column(length = 140)
    private String descricaoCurta;

    @Column(length = 40)
    private String precoInfo;

    private boolean disponivel;

    private boolean ativo;

    @Column(nullable = false)
    private Instant criadoEm;

    @Column(nullable = false)
    private Instant atualizadoEm;

    /** Foto no módulo {@code arquivo} (F2-S3). Uma só; trocar apaga a antiga. */
    private UUID fotoArquivoId;

    protected Produto() {
    }

    public static Produto novo(long bancaId, Categoria categoria, String nome, String descricaoCurta,
            String precoInfo, Instant agora) {
        Produto p = new Produto();
        p.bancaId = bancaId;
        p.disponivel = true;
        p.ativo = true;
        p.criadoEm = agora;
        p.alterar(categoria, nome, descricaoCurta, precoInfo, agora);
        return p;
    }

    public void alterar(Categoria categoria, String nome, String descricaoCurta, String precoInfo, Instant agora) {
        this.categoria = categoria;
        this.nome = nome;
        this.nomeBusca = TextoDeBusca.normalizar(nome);
        this.descricaoCurta = descricaoCurta;
        this.precoInfo = precoInfo;
        this.atualizadoEm = agora;
    }

    /** Valor absoluto: repetir o mesmo pedido dá o mesmo resultado. */
    public void marcarDisponivel(boolean disponivel, Instant agora) {
        if (this.disponivel != disponivel) {
            this.disponivel = disponivel;
            this.atualizadoEm = agora;
        }
    }

    public void desativar(Instant agora) {
        this.ativo = false;
        this.atualizadoEm = agora;
    }

    public Long id() {
        return id;
    }

    public Long bancaId() {
        return bancaId;
    }

    public Categoria categoria() {
        return categoria;
    }

    public String nome() {
        return nome;
    }

    public String nomeBusca() {
        return nomeBusca;
    }

    public String descricaoCurta() {
        return descricaoCurta;
    }

    public String precoInfo() {
        return precoInfo;
    }

    public boolean disponivel() {
        return disponivel;
    }

    public boolean ativo() {
        return ativo;
    }

    public UUID fotoArquivoId() {
        return fotoArquivoId;
    }

    /** Devolve a foto anterior, para quem chamou apagar o arquivo depois de gravar a troca. */
    public UUID trocarFoto(UUID novaFoto, Instant agora) {
        UUID anterior = this.fotoArquivoId;
        this.fotoArquivoId = novaFoto;
        this.atualizadoEm = agora;
        return anterior;
    }
}
