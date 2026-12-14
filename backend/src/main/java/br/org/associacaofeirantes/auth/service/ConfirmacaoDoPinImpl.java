package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.api.ConfirmacaoDoPin;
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

/**
 * Transação própria: a falha precisa ficar gravada (contador de bloqueio) mesmo quando a gravação do Pix, que chamou
 * esta confirmação, é desfeita pelo erro.
 */
@Service
class ConfirmacaoDoPinImpl implements ConfirmacaoDoPin {

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final Clock relogio;

    ConfirmacaoDoPinImpl(UsuarioRepository usuarios, HashDeSegredo hasher, Clock relogio) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.relogio = relogio;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = NegocioException.class)
    public void confirmar(long usuarioId, String pin) {
        Instant agora = relogio.instant();
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId).orElseThrow(() -> new NegocioException(
                HttpStatus.UNAUTHORIZED, "NAO_AUTENTICADO", "Sua sessão acabou. Entre de novo."));
        if (u.perfil() != Perfil.FEIRANTE || !u.ativo()) {
            throw new NegocioException(HttpStatus.FORBIDDEN, "ACESSO_NEGADO", "Você não pode fazer isso.");
        }
        if (u.estaBloqueado(agora)) {
            throw new BloqueioException(u.bloqueadoAte(), agora);
        }
        if (pin == null || !hasher.confere(pin, u.senhaHash())) {
            u.registrarFalha(agora);
            throw new NegocioException(HttpStatus.UNAUTHORIZED, "CREDENCIAIS_INVALIDAS", "PIN incorreto.");
        }
    }
}
