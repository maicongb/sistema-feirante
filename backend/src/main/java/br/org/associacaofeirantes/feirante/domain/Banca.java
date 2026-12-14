package br.org.associacaofeirantes.feirante.domain;

import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/** A vitrine do associado (D-2): nasce na primeira abertura com o nome dele. */
@Entity
@Table(name = "banca")
public class Banca {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long associadoId;

    @Column(nullable = false, length = 60)
    private String nome;

    @Column(nullable = false, length = 60)
    private String nomeBusca;

    @Column(length = 300)
    private String descricao;

    @Column(length = 14)
    private String whatsappComercial;

    @Column(nullable = false)
    private boolean revisada;

    @Column(nullable = false)
    private Instant atualizadoEm;

    /** Foto no módulo {@code arquivo} (F2-S3). Uma só; trocar apaga a antiga. */
    private UUID fotoArquivoId;

    /** Pix da banca: chave no formato do padrão (ChavePix), nome do titular e cidade. Os três juntos ou nenhum (V18). */
    @Column(length = 77)
    private String pixChave;

    @Column(length = 25)
    private String pixTitular;

    @Column(length = 15)
    private String pixCidade;

    private Instant pixAlteradoEm;

    protected Banca() {
    }

    public static Banca nova(long associadoId, String nome, Instant agora) {
        Banca b = new Banca();
        b.associadoId = associadoId;
        b.alterar(nome, null, null, agora);
        b.revisada = false;
        return b;
    }

    public void alterar(String nome, String descricao, String whatsappE164, Instant agora) {
        this.nome = nome;
        this.nomeBusca = TextoDeBusca.normalizar(nome);
        this.descricao = descricao;
        this.whatsappComercial = whatsappE164;
        this.atualizadoEm = agora;
        this.revisada = true;
    }

    public Long id() {
        return id;
    }

    public Long associadoId() {
        return associadoId;
    }

    public String nome() {
        return nome;
    }

    public String descricao() {
        return descricao;
    }

    public String whatsappComercial() {
        return whatsappComercial;
    }

    /** O feirante já salvou a banca alguma vez (antes disso, a tela mostra a dica do nome). */
    public boolean revisada() {
        return revisada;
    }

    public Instant atualizadoEm() {
        return atualizadoEm;
    }

    public UUID fotoArquivoId() {
        return fotoArquivoId;
    }

    public String pixChave() {
        return pixChave;
    }

    public String pixTitular() {
        return pixTitular;
    }

    public String pixCidade() {
        return pixCidade;
    }

    /** Quando a chave Pix foi cadastrada, trocada ou tirada pela última vez (o feirante vê na tela). */
    public Instant pixAlteradoEm() {
        return pixAlteradoEm;
    }

    /** Cadastra ou troca a chave Pix. Devolve a chave anterior (nula se não havia). */
    public String definirPix(String chave, String titular, String cidade, Instant agora) {
        String anterior = this.pixChave;
        this.pixChave = chave;
        this.pixTitular = titular;
        this.pixCidade = cidade;
        this.pixAlteradoEm = agora;
        return anterior;
    }

    /** Devolve a foto anterior, para quem chamou apagar o arquivo depois de gravar a troca. */
    public UUID trocarFoto(UUID novaFoto, Instant agora) {
        UUID anterior = this.fotoArquivoId;
        this.fotoArquivoId = novaFoto;
        this.atualizadoEm = agora;
        return anterior;
    }
}
