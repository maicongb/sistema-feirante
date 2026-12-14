package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.api.GestaoDeAcessoFeirante;
import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.PoliticaDePin;
import java.time.Clock;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** O sistema não envia o PIN a ninguém (Q-5): ele só volta na resposta de quem chamou. */
@Service
class GestaoDeAcessoFeiranteImpl implements GestaoDeAcessoFeirante {

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final Clock relogio;
    private final TentativasDeLogin tentativas;

    GestaoDeAcessoFeiranteImpl(UsuarioRepository usuarios, HashDeSegredo hasher, Clock relogio,
            TentativasDeLogin tentativas) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.relogio = relogio;
        this.tentativas = tentativas;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public AcessoCriado criarAcesso(String telefoneE164, String pinInicial) {
        if (usuarios.existsByLogin(telefoneE164)) {
            throw new NegocioException(HttpStatus.CONFLICT, "TELEFONE_JA_CADASTRADO", "Telefone já cadastrado.");
        }
        String pin = pinInicial != null ? pinInicial : PoliticaDePin.gerar();
        if (PoliticaDePin.fraco(pin)) {
            throw NegocioException.pinFraco();
        }
        Usuario u = usuarios.saveAndFlush(
                Usuario.novo(Perfil.FEIRANTE, telefoneE164, hasher.hash(pin), true, relogio.instant()));
        return new AcessoCriado(u.id(), pinInicial == null ? pin : null);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public String redefinirPin(long usuarioId, String pinNovo) {
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
        String pin = pinNovo != null ? pinNovo : PoliticaDePin.gerar();
        if (PoliticaDePin.fraco(pin)) {
            throw NegocioException.pinFraco();
        }
        u.trocarSegredo(hasher.hash(pin), true, relogio.instant());
        tentativas.esquecer(Perfil.FEIRANTE, u.login());
        return pinNovo == null ? pin : null;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void alterarTelefone(long usuarioId, String telefoneE164) {
        Usuario u = usuarios.buscarParaAtualizarPorId(usuarioId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
        if (u.login().equals(telefoneE164)) {
            return;
        }
        if (usuarios.existsByLogin(telefoneE164)) {
            throw new NegocioException(HttpStatus.CONFLICT, "TELEFONE_JA_CADASTRADO", "Telefone já cadastrado.");
        }
        u.trocarLogin(telefoneE164, relogio.instant());
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void desligarAcesso(long usuarioId) {
        Usuario u = feirante(usuarioId);
        if (u.ativo()) {
            u.desativar(relogio.instant());
        }
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void religarAcesso(long usuarioId) {
        Usuario u = feirante(usuarioId);
        if (!u.ativo()) {
            u.reativar(relogio.instant());
            tentativas.esquecer(Perfil.FEIRANTE, u.login());
        }
    }

    @Override
    @Transactional(readOnly = true)
    public boolean acessoAtivo(long usuarioId) {
        return usuarios.findById(usuarioId).map(Usuario::ativo).orElse(false);
    }

    private Usuario feirante(long usuarioId) {
        return usuarios.buscarParaAtualizarPorId(usuarioId).filter(u -> u.perfil() == Perfil.FEIRANTE)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
    }
}
