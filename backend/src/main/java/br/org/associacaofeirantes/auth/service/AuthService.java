package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.api.IdentidadeFeirante;
import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.erro.BloqueioException;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.PoliticaDePin;
import br.org.associacaofeirantes.shared.util.Telefone;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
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
    /** Hash descartável: login de telefone inexistente gasta o mesmo tempo de um login real. */
    private final String hashFalso;

    AuthService(UsuarioRepository usuarios, HashDeSegredo hasher, JwtService jwt, IdentidadeFeirante identidade,
            Clock relogio) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.jwt = jwt;
        this.identidade = identidade;
        this.relogio = relogio;
        this.hashFalso = hasher.hash("falso");
    }

    public record LoginFeirante(JwtService.TokenEmitido token, boolean deveTrocarPin) {
    }

    public record Eu(Perfil perfil, String nome, boolean deveTrocarPin) {
    }

    // noRollbackFor: a falha precisa gravar o contador mesmo respondendo erro.
    @Transactional(noRollbackFor = NegocioException.class)
    public LoginFeirante loginFeirante(String telefone, String pin) {
        String login = Telefone.normalizar(telefone).orElse(null);
        Usuario u = autenticar(Perfil.FEIRANTE, login, pin, "Telefone ou PIN inválidos");
        Long associadoId = identidade.associadoId(u.id()).orElse(null);
        return new LoginFeirante(jwt.emitir(u, associadoId), u.deveTrocarSenha());
    }

    @Transactional(noRollbackFor = NegocioException.class)
    public JwtService.TokenEmitido loginDiretoria(String email, String senha) {
        String login = email == null ? null : email.trim().toLowerCase(Locale.ROOT);
        Usuario u = autenticar(Perfil.DIRETORIA, login, senha, "E-mail ou senha inválidos");
        return jwt.emitir(u, null);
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
    }

    @Transactional(readOnly = true)
    public Eu eu(long usuarioId) {
        Usuario u = usuarios.findById(usuarioId).orElseThrow(AuthService::naoAutenticado);
        String nome = u.perfil() == Perfil.DIRETORIA ? u.login() : identidade.nome(u.id()).orElse("");
        return new Eu(u.perfil(), nome, u.deveTrocarSenha());
    }

    private Usuario autenticar(Perfil perfil, String login, String segredo, String mensagem) {
        Instant agora = relogio.instant();
        Usuario u = login == null ? null : usuarios.buscarParaAtualizar(login, perfil).orElse(null);
        if (u == null) {
            hasher.confere(segredo, hashFalso);
            throw credenciaisInvalidas(mensagem);
        }
        if (u.estaBloqueado(agora)) {
            throw new BloqueioException(u.bloqueadoAte(), agora);
        }
        if (!u.ativo() || !hasher.confere(segredo, u.senhaHash())) {
            u.registrarFalha(agora);
            throw credenciaisInvalidas(mensagem);
        }
        u.registrarSucesso(agora);
        return u;
    }

    private static NegocioException credenciaisInvalidas(String mensagem) {
        return new NegocioException(HttpStatus.UNAUTHORIZED, "CREDENCIAIS_INVALIDAS", mensagem);
    }

    private static NegocioException naoAutenticado() {
        return new NegocioException(HttpStatus.UNAUTHORIZED, "NAO_AUTENTICADO", "Sua sessão acabou. Entre de novo.");
    }
}
