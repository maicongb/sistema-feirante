package br.org.associacaofeirantes.auth.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;

@Entity
@Table(name = "usuario")
public class Usuario {

    public static final int MAX_FALHAS = 5;
    /**
     * SEG-05: no login o bloqueio da conta fica mais alto, porque quem sabe o telefone de um feirante poderia travá-lo
     * de propósito. Cinco falhas seguidas do mesmo lugar já bloqueiam o par (login, IP) em memória; este teto só pega
     * tentativas de muitos IPs. Trocar PIN ou senha e confirmar a senha continuam com {@link #MAX_FALHAS}.
     */
    public static final int MAX_FALHAS_NO_LOGIN = 20;
    public static final Duration TEMPO_DE_BLOQUEIO = Duration.ofMinutes(15);

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Perfil perfil;

    @Column(nullable = false, length = 160)
    private String login;

    @Column(nullable = false, length = 100)
    private String senhaHash;

    /** Só a Diretoria tem nome aqui; o do feirante mora em {@code associado}. */
    @Column(length = 120)
    private String nome;

    private boolean deveTrocarSenha;
    private int tentativasFalhas;
    private Instant bloqueadoAte;
    private int versaoToken;
    private boolean ativo;
    private Instant criadoEm;
    private Instant atualizadoEm;

    protected Usuario() {
    }

    public static Usuario novo(Perfil perfil, String login, String senhaHash, boolean deveTrocarSenha,
            Instant agora) {
        Usuario u = new Usuario();
        u.perfil = perfil;
        u.login = login;
        u.senhaHash = senhaHash;
        u.deveTrocarSenha = deveTrocarSenha;
        u.ativo = true;
        u.criadoEm = agora;
        u.atualizadoEm = agora;
        return u;
    }

    /** F2-S1: conta de uma pessoa da Diretoria, com nome e e-mail (já normalizado) como login. */
    public static Usuario daDiretoria(String nome, String email, String senhaHash, boolean deveTrocarSenha,
            Instant agora) {
        Usuario u = novo(Perfil.DIRETORIA, email, senhaHash, deveTrocarSenha, agora);
        u.nome = nome;
        return u;
    }

    public boolean estaBloqueado(Instant agora) {
        return bloqueadoAte != null && bloqueadoAte.isAfter(agora);
    }

    /** 5 falhas seguidas bloqueiam por 15 minutos. O contador recomeça do zero ao bloquear. */
    public void registrarFalha(Instant agora) {
        registrarFalha(agora, MAX_FALHAS);
    }

    /** {@code limite} falhas seguidas bloqueiam por 15 minutos. */
    public void registrarFalha(Instant agora, int limite) {
        tentativasFalhas++;
        if (tentativasFalhas >= limite) {
            bloqueadoAte = agora.plus(TEMPO_DE_BLOQUEIO);
            tentativasFalhas = 0;
        }
        atualizadoEm = agora;
    }

    public void registrarSucesso(Instant agora) {
        if (tentativasFalhas != 0 || bloqueadoAte != null) {
            tentativasFalhas = 0;
            bloqueadoAte = null;
            atualizadoEm = agora;
        }
    }

    /** Troca feita pelo próprio feirante: fim da troca pendente e tokens antigos deixam de valer. */
    public void trocarSegredo(String novoHash, boolean exigirTrocaNoProximoAcesso, Instant agora) {
        senhaHash = novoHash;
        deveTrocarSenha = exigirTrocaNoProximoAcesso;
        versaoToken++;
        tentativasFalhas = 0;
        bloqueadoAte = null;
        atualizadoEm = agora;
    }

    /** A pessoa perde o acesso: o login falha e o token aberto deixa de valer na próxima requisição. */
    public void desativar(Instant agora) {
        ativo = false;
        versaoToken++;
        atualizadoEm = agora;
    }

    /** Volta a entrar com a mesma senha, sem bloqueio herdado; tokens anteriores à desativação não voltam. */
    public void reativar(Instant agora) {
        ativo = true;
        versaoToken++;
        tentativasFalhas = 0;
        bloqueadoAte = null;
        atualizadoEm = agora;
    }

    /** Só para o feirante, cujo login é o telefone. Não mexe em PIN, bloqueio nem tokens. */
    public void trocarLogin(String novoLogin, Instant agora) {
        login = novoLogin;
        atualizadoEm = agora;
    }

    public Long id() {
        return id;
    }

    public Perfil perfil() {
        return perfil;
    }

    public String login() {
        return login;
    }

    public String nome() {
        return nome;
    }

    public Instant criadoEm() {
        return criadoEm;
    }

    public String senhaHash() {
        return senhaHash;
    }

    public boolean deveTrocarSenha() {
        return deveTrocarSenha;
    }

    public Instant bloqueadoAte() {
        return bloqueadoAte;
    }

    public int versaoToken() {
        return versaoToken;
    }

    public boolean ativo() {
        return ativo;
    }
}
