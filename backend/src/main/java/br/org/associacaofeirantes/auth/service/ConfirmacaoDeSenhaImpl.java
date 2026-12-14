package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.api.ConfirmacaoDeSenha;
import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.erro.BloqueioException;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class ConfirmacaoDeSenhaImpl implements ConfirmacaoDeSenha {

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final Clock relogio;

    ConfirmacaoDeSenhaImpl(UsuarioRepository usuarios, HashDeSegredo hasher, Clock relogio) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.relogio = relogio;
    }

    /** REQUIRES_NEW: a falha fica gravada mesmo quando quem chamou desfaz a própria transação por causa do erro. */
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = NegocioException.class)
    public void confirmar(long usuarioId, String senha, String campo) {
        if (senha == null || senha.isBlank()) {
            throw NegocioException.campoInvalido(campo, "Digite a sua senha para confirmar esta mudança.");
        }
        Instant agora = relogio.instant();
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId).orElseThrow(
                () -> new NegocioException(HttpStatus.UNAUTHORIZED, "NAO_AUTENTICADO", "Entre de novo."));
        if (u.perfil() != Perfil.DIRETORIA || !u.ativo()) {
            throw new NegocioException(HttpStatus.FORBIDDEN, "ACESSO_NEGADO", "Você não pode fazer isso.");
        }
        if (u.estaBloqueado(agora)) {
            throw new BloqueioException(u.bloqueadoAte(), agora);
        }
        if (!hasher.confere(senha, u.senhaHash())) {
            u.registrarFalha(agora);
            throw NegocioException.campoInvalido(campo, "Senha incorreta.");
        }
    }
}
