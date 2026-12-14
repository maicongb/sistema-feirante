package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.PoliticaDeSenha;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.config.FeiraProperties;
import java.time.Clock;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * AR-2: cria a primeira conta da Diretoria a partir do ambiente, só se não existir nenhuma, com a troca de senha
 * obrigatória no primeiro acesso (SEG-01).
 * A senha nunca fica em migration nem no repositório, e nunca vai para o log.
 */
@Component
public class DiretoriaInicializador implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(DiretoriaInicializador.class);
    static final int SENHA_MINIMA = PoliticaDeSenha.MINIMO;
    /** P-2: a conta inicial se chama "Diretoria"; a pessoa não muda o nome pela tela nesta fatia (P-6). */
    static final String NOME_INICIAL = "Diretoria";

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final FeiraProperties propriedades;
    private final Clock relogio;

    DiretoriaInicializador(UsuarioRepository usuarios, HashDeSegredo hasher, FeiraProperties propriedades,
            Clock relogio) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.propriedades = propriedades;
        this.relogio = relogio;
    }

    @Override
    public void run(ApplicationArguments args) {
        garantirContaInicial();
    }

    /** Devolve true se criou a conta. Repetir é seguro. Qualquer conta da Diretoria, ativa ou não, impede criar. */
    @Transactional
    public boolean garantirContaInicial() {
        if (usuarios.existsByPerfil(Perfil.DIRETORIA)) {
            return false;
        }
        FeiraProperties.DiretoriaInicial conta = propriedades.diretoriaInicial();
        if (conta == null || !conta.configurada()) {
            LOG.warn("Não há usuário da Diretoria e FEIRA_DIRETORIA_EMAIL/FEIRA_DIRETORIA_SENHA não foram informados.");
            return false;
        }
        if (conta.senha().length() < SENHA_MINIMA) {
            throw new IllegalStateException(
                    "A senha inicial da Diretoria precisa ter ao menos " + SENHA_MINIMA + " caracteres.");
        }
        String email = conta.email().trim().toLowerCase(Locale.ROOT);
        // SEG-01 (revê Q-4): a senha inicial fica no .env do servidor, então a conta nasce com a troca obrigatória.
        // Até trocar, o token não abre nada de /admin (TrocaPendenteFiltro) e o app leva direto a "Minha conta".
        usuarios.save(Usuario.daDiretoria(NOME_INICIAL, email, hasher.hash(conta.senha()), true, relogio.instant()));
        LOG.info("Conta inicial da Diretoria criada.");
        return true;
    }
}
