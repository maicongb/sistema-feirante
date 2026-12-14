package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.api.IdentidadeFeirante;
import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.PoliticaDeSenha;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.BloqueioException;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.PoliticaDePin;
import br.org.associacaofeirantes.shared.util.Telefone;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final JwtService jwt;
    private final IdentidadeFeirante identidade;
    private final Clock relogio;
    private final AuditoriaService auditoria;
    private final TentativasDeLogin tentativas;
    /** Hash descartável: login de telefone inexistente gasta o mesmo tempo de um login real. */
    private final String hashFalso;

    AuthService(UsuarioRepository usuarios, HashDeSegredo hasher, JwtService jwt, IdentidadeFeirante identidade,
            Clock relogio, AuditoriaService auditoria, TentativasDeLogin tentativas) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.jwt = jwt;
        this.identidade = identidade;
        this.relogio = relogio;
        this.auditoria = auditoria;
        this.tentativas = tentativas;
        this.hashFalso = hasher.hash("falso");
    }

    public record LoginFeirante(JwtService.TokenEmitido token, boolean deveTrocarPin) {
    }

    public record LoginDiretoria(JwtService.TokenEmitido token, boolean deveTrocarSenha) {
    }

    public record Eu(Perfil perfil, String nome, boolean deveTrocarPin) {
    }

    // noRollbackFor: a falha precisa gravar o contador mesmo respondendo erro.
    @Transactional(noRollbackFor = NegocioException.class)
    public LoginFeirante loginFeirante(String telefone, String pin, String origem) {
        String login = Telefone.normalizar(telefone).orElse(null);
        Usuario u = autenticar(Perfil.FEIRANTE, login, pin, "Telefone ou PIN inválidos", origem);
        Long associadoId = identidade.associadoId(u.id()).orElse(null);
        return new LoginFeirante(jwt.emitir(u, associadoId), u.deveTrocarSenha());
    }

    @Transactional(noRollbackFor = NegocioException.class)
    public LoginDiretoria loginDiretoria(String email, String senha, String origem) {
        String login = email == null ? null : email.trim().toLowerCase(Locale.ROOT);
        Usuario u = autenticar(Perfil.DIRETORIA, login, senha, "E-mail ou senha inválidos", origem);
        return new LoginDiretoria(jwt.emitir(u, null), u.deveTrocarSenha());
    }

    /**
     * US-40: a própria pessoa da Diretoria troca a senha. Todas as sessões dela caem (inclusive a atual: o app entra
     * de novo com a senha nova, P-5) e a troca pendente acaba. Senha atual errada conta para o bloqueio.
     */
    @Transactional(noRollbackFor = NegocioException.class)
    public void trocarSenha(long usuarioId, String senhaAtual, String senhaNova) {
        Instant agora = relogio.instant();
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId).orElseThrow(AuthService::naoAutenticado);
        if (u.perfil() != Perfil.DIRETORIA) {
            throw new NegocioException(HttpStatus.FORBIDDEN, "ACESSO_NEGADO", "Você não pode fazer isso.");
        }
        if (u.estaBloqueado(agora)) {
            throw new BloqueioException(u.bloqueadoAte(), agora);
        }
        if (!hasher.confere(senhaAtual, u.senhaHash())) {
            u.registrarFalha(agora);
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "CREDENCIAIS_INVALIDAS", "Senha atual incorreta.");
        }
        PoliticaDeSenha.problema(senhaNova).ifPresent(m -> {
            throw senhaFraca(m);
        });
        if (hasher.confere(senhaNova, u.senhaHash())) {
            throw senhaFraca("A senha nova precisa ser diferente da atual.");
        }
        u.trocarSegredo(hasher.hash(senhaNova), false, agora);
        tentativas.esquecer(u.perfil(), u.login());
        auditoria.registrar("usuario", u.id(), "SENHA_TROCADA", u.id(), Map.of());
    }

    static NegocioException senhaFraca(String mensagem) {
        return new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "SENHA_FRACA", mensagem);
    }

    @Transactional(noRollbackFor = NegocioException.class)
    public void trocarPin(long usuarioId, String pinAtual, String pinNovo) {
        Instant agora = relogio.instant();
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId).orElseThrow(AuthService::naoAutenticado);
        if (u.perfil() != Perfil.FEIRANTE) {
            throw new NegocioException(HttpStatus.FORBIDDEN, "ACESSO_NEGADO", "Você não pode fazer isso.");
        }
        if (u.estaBloqueado(agora)) {
            throw new BloqueioException(u.bloqueadoAte(), agora);
        }
        if (!hasher.confere(pinAtual, u.senhaHash())) {
            u.registrarFalha(agora);
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "CREDENCIAIS_INVALIDAS", "PIN atual incorreto.");
        }
        if (PoliticaDePin.fraco(pinNovo)) {
            throw NegocioException.pinFraco();
        }
        u.trocarSegredo(hasher.hash(pinNovo), false, agora);
        tentativas.esquecer(u.perfil(), u.login());
    }

    @Transactional(readOnly = true)
    public Eu eu(long usuarioId) {
        Usuario u = usuarios.findById(usuarioId).orElseThrow(AuthService::naoAutenticado);
        String nome = u.perfil() == Perfil.DIRETORIA ? (u.nome() != null ? u.nome() : u.login())
                : identidade.nome(u.id()).orElse("");
        return new Eu(u.perfil(), nome, u.deveTrocarSenha());
    }

    /**
     * SEG-05: bloqueio da conta, conta desativada e segredo errado respondem igual (401 genérico); o 423 só vem do
     * bloqueio do par (login, origem), que trata telefone inexistente do mesmo jeito. O hash é sempre conferido, para
     * o tempo de resposta não separar os casos.
     */
    private Usuario autenticar(Perfil perfil, String login, String segredo, String mensagem, String origem) {
        Instant agora = relogio.instant();
        Optional<Instant> parBloqueado = tentativas.bloqueadoAte(perfil, login, origem);
        if (parBloqueado.isPresent()) {
            hasher.confere(segredo, hashFalso);
            throw new BloqueioException(parBloqueado.get(), agora);
        }
        Usuario u = login == null ? null : usuarios.buscarParaAtualizar(login, perfil).orElse(null);
        if (u == null) {
            hasher.confere(segredo, hashFalso);
            tentativas.registrarFalha(perfil, login, origem);
            throw credenciaisInvalidas(mensagem);
        }
        boolean confere = hasher.confere(segredo, u.senhaHash());
        boolean contaBloqueada = u.estaBloqueado(agora);
        if (contaBloqueada || !u.ativo() || !confere) {
            if (!contaBloqueada) {
                u.registrarFalha(agora, Usuario.MAX_FALHAS_NO_LOGIN);
            }
            tentativas.registrarFalha(perfil, login, origem);
            throw credenciaisInvalidas(mensagem);
        }
        u.registrarSucesso(agora);
        tentativas.registrarSucesso(perfil, login, origem);
        return u;
    }

    private static NegocioException credenciaisInvalidas(String mensagem) {
        return new NegocioException(HttpStatus.UNAUTHORIZED, "CREDENCIAIS_INVALIDAS", mensagem);
    }

    private static NegocioException naoAutenticado() {
        return new NegocioException(HttpStatus.UNAUTHORIZED, "NAO_AUTENTICADO", "Sua sessão acabou. Entre de novo.");
    }
}
