package br.org.associacaofeirantes.auth.service;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.PoliticaDeSenha;
import br.org.associacaofeirantes.auth.domain.Usuario;
import br.org.associacaofeirantes.auth.repository.UsuarioRepository;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.text.Collator;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * US-41: contas da Diretoria. Todas têm o mesmo poder (Q-7). A senha inicial ou redefinida volta só na resposta de
 * quem pediu, uma vez, e nunca é enviada (Q-5). A auditoria leva só ids (P-7).
 */
@Service
public class ContasDaDiretoriaService {

    private static final Comparator<String> POR_NOME;

    static {
        Collator collator = Collator.getInstance(Locale.of("pt", "BR"));
        collator.setStrength(Collator.PRIMARY);
        POR_NOME = collator::compare;
    }

    private final UsuarioRepository usuarios;
    private final HashDeSegredo hasher;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final TentativasDeLogin tentativas;

    ContasDaDiretoriaService(UsuarioRepository usuarios, HashDeSegredo hasher, AuditoriaService auditoria,
            Clock relogio, TentativasDeLogin tentativas) {
        this.usuarios = usuarios;
        this.hasher = hasher;
        this.auditoria = auditoria;
        this.relogio = relogio;
        this.tentativas = tentativas;
    }

    public record Conta(long id, String nome, String email, boolean ativa, boolean deveTrocarSenha,
            Instant criadaEm, boolean voce) {
    }

    /** {@code senhaGerada} só vem quando o servidor gerou a senha. */
    public record ContaCriada(long id, String senhaGerada) {
    }

    @Transactional(readOnly = true)
    public List<Conta> listar(long usuarioId) {
        return usuarios.findByPerfil(Perfil.DIRETORIA).stream()
                .map(u -> new Conta(u.id(), u.nome(), u.login(), u.ativo(), u.deveTrocarSenha(), u.criadoEm(),
                        u.id() == usuarioId))
                .sorted(Comparator.comparing(Conta::ativa).reversed()
                        .thenComparing(Conta::nome, POR_NOME)
                        .thenComparing(Conta::id))
                .toList();
    }

    @Transactional
    public ContaCriada criar(long autorId, String nome, String email, String senhaInicial) {
        String login = email.trim().toLowerCase(Locale.ROOT);
        if (usuarios.existsByLogin(login)) {
            throw new NegocioException(HttpStatus.CONFLICT, "EMAIL_JA_CADASTRADO",
                    "Já existe uma conta com este e-mail.");
        }
        String senha = senhaInicial != null ? senhaInicial : GeradorDeSenha.gerar();
        exigirForte(senha);
        Usuario u = usuarios.saveAndFlush(
                Usuario.daDiretoria(nome.trim(), login, hasher.hash(senha), true, relogio.instant()));
        auditoria.registrar("usuario", u.id(), "CONTA_CRIADA", autorId, Map.of());
        return new ContaCriada(u.id(), senhaInicial == null ? senha : null);
    }

    /**
     * Valor absoluto: repetir não muda nada nem grava outra auditoria. Desativar recusa a própria conta (Q-3) e a
     * última ativa, mesmo com duas pessoas desativando uma à outra no mesmo instante.
     */
    @Transactional
    public void definirAtiva(long autorId, long contaId, boolean ativa) {
        Instant agora = relogio.instant();
        if (!ativa) {
            if (contaId == autorId) {
                throw new NegocioException(HttpStatus.CONFLICT, "PROPRIA_CONTA",
                        "Você não pode desativar a sua própria conta.");
            }
            // Sem travar a conta antes: travar só a lista, sempre em ordem de id, evita impasse entre duas
            // desativações cruzadas.
            if (usuarios.findById(contaId).filter(u -> u.perfil() == Perfil.DIRETORIA).isEmpty()) {
                throw contaNaoEncontrada();
            }
            List<Usuario> ativas = usuarios.travarDiretoriaAtiva();
            Usuario alvo = ativas.stream().filter(u -> u.id() == contaId).findFirst().orElse(null);
            if (alvo == null) {
                return;
            }
            if (ativas.size() <= 1) {
                throw new NegocioException(HttpStatus.CONFLICT, "ULTIMA_CONTA_ATIVA",
                        "Esta é a última conta ativa da Diretoria e não pode ser desativada.");
            }
            alvo.desativar(agora);
            auditoria.registrar("usuario", contaId, "CONTA_DESATIVADA", autorId, Map.of());
            return;
        }
        Usuario alvo = daDiretoria(contaId);
        if (alvo.ativo()) {
            return;
        }
        alvo.reativar(agora);
        tentativas.esquecer(Perfil.DIRETORIA, alvo.login());
        auditoria.registrar("usuario", contaId, "CONTA_REATIVADA", autorId, Map.of());
    }

    /**
     * Q-2: outra pessoa da Diretoria esqueceu a senha. A senha antiga e as sessões caem, o bloqueio zera e a troca
     * volta a ser exigida. A própria conta usa "Minha conta", que pede a senha atual.
     */
    @Transactional
    public String redefinirSenha(long autorId, long contaId, String senhaInicial) {
        if (contaId == autorId) {
            throw new NegocioException(HttpStatus.CONFLICT, "PROPRIA_CONTA",
                    "Para trocar a sua própria senha, use Minha conta.");
        }
        Usuario alvo = daDiretoria(contaId);
        String senha = senhaInicial != null ? senhaInicial : GeradorDeSenha.gerar();
        exigirForte(senha);
        alvo.trocarSegredo(hasher.hash(senha), true, relogio.instant());
        tentativas.esquecer(Perfil.DIRETORIA, alvo.login());
        auditoria.registrar("usuario", contaId, "SENHA_REDEFINIDA", autorId, Map.of());
        return senhaInicial == null ? senha : null;
    }

    /** Trava a linha da conta; id de feirante ou inexistente dá 404, porque aqui só existem contas da Diretoria. */
    private Usuario daDiretoria(long contaId) {
        return usuarios.buscarParaAtualizarPorId(contaId).filter(u -> u.perfil() == Perfil.DIRETORIA)
                .orElseThrow(ContasDaDiretoriaService::contaNaoEncontrada);
    }

    private static NegocioException contaNaoEncontrada() {
        return new NegocioException(HttpStatus.NOT_FOUND, "CONTA_NAO_ENCONTRADA", "Conta não encontrada.");
    }

    private static void exigirForte(String senha) {
        PoliticaDeSenha.problema(senha).ifPresent(m -> {
            throw AuthService.senhaFraca(m);
        });
    }
}
