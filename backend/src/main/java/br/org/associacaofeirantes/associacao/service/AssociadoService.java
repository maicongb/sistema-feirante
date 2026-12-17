package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.associacao.api.ResumoFinanceiroDoAssociado;
import br.org.associacaofeirantes.associacao.api.ResumoFinanceiroDoAssociado.Resumo;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.BoxVinculo;
import br.org.associacaofeirantes.associacao.domain.MudancaDeStatus;
import br.org.associacaofeirantes.associacao.domain.OrigemMudancaStatus;
import br.org.associacaofeirantes.associacao.domain.StatusAssociado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.BoxVinculoRepository;
import br.org.associacaofeirantes.associacao.repository.MudancaDeStatusRepository;
import br.org.associacaofeirantes.auth.api.GestaoDeAcessoFeirante;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AssociadoService {

    public static final int TAMANHO_MAXIMO_PAGINA = 50;

    private final AssociadoRepository associados;
    private final BoxVinculoRepository vinculos;
    private final MudancaDeStatusRepository historico;
    private final GestaoDeAcessoFeirante acesso;
    private final AuditoriaService auditoria;
    private final ResumoFinanceiroDoAssociado financeiro;
    private final ReavaliadorDeInadimplencia reavaliador;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    AssociadoService(AssociadoRepository associados, BoxVinculoRepository vinculos,
            MudancaDeStatusRepository historico, GestaoDeAcessoFeirante acesso, AuditoriaService auditoria,
            ResumoFinanceiroDoAssociado financeiro, ReavaliadorDeInadimplencia reavaliador, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.associados = associados;
        this.vinculos = vinculos;
        this.historico = historico;
        this.acesso = acesso;
        this.auditoria = auditoria;
        this.financeiro = financeiro;
        this.reavaliador = reavaliador;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    /** Associado com os boxes que estão vinculados a ele hoje, na ordem da feira (setor e número). */
    public record ComBoxes(Associado associado, List<BoxVinculo> boxes) {
    }

    public record Cadastrado(Associado associado, String pinGerado) {
    }

    /** Cria associado e acesso do feirante na mesma transação. Não cria banca (D-2). */
    @Transactional
    public Cadastrado cadastrar(String nome, String telefone, String pinInicial, long autorUsuarioId) {
        String e164 = telefoneValido(telefone);
        if (associados.existsByTelefone(e164)) {
            throw new NegocioException(HttpStatus.CONFLICT, "TELEFONE_JA_CADASTRADO", "Telefone já cadastrado.");
        }
        GestaoDeAcessoFeirante.AcessoCriado criado = acesso.criarAcesso(e164, pinInicial);
        Associado associado = associados
                .saveAndFlush(Associado.novo(criado.usuarioId(), nome.trim(), e164, relogio.instant()));
        auditoria.registrar("associado", associado.id(), "ASSOCIADO_CRIADO", autorUsuarioId,
                Map.of("pinOrigem", pinInicial == null ? "gerado" : "informado"));
        return new Cadastrado(associado, criado.pinGerado());
    }

    /** Associado da lista com o que ele deve (US-16). */
    public record ComResumo(Associado associado, Resumo resumo) {
    }

    /**
     * Lista da Diretoria. {@code status}, {@code emAtraso} e {@code pagamentoInformado} são filtros opcionais; "em
     * atraso" é calculado dos lançamentos vencidos e independe do status (Q-8). O resumo vem de uma consulta só
     * para a página inteira.
     */
    @Transactional(readOnly = true)
    public Page<ComResumo> listar(int pagina, int tamanho, String status, boolean emAtraso,
            boolean pagamentoInformado) {
        int tam = Math.min(Math.max(tamanho, 1), TAMANHO_MAXIMO_PAGINA);
        var pedido = PageRequest.of(Math.max(pagina, 0), tam, Sort.by("nome", "id"));
        StatusAssociado filtro = null;
        if (status != null && !status.isBlank()) {
            try {
                filtro = StatusAssociado.deValor(status);
            } catch (IllegalArgumentException e) {
                throw NegocioException.campoInvalido("status", "Escolha ativo, inadimplente ou suspenso.");
            }
        }
        Page<Associado> pg;
        if (emAtraso || pagamentoInformado) {
            Set<Long> ids = null;
            if (emAtraso) {
                ids = new HashSet<>(financeiro.idsEmAtraso());
            }
            if (pagamentoInformado) {
                Set<Long> informados = financeiro.idsComPagamentoInformado();
                if (ids == null) {
                    ids = new HashSet<>(informados);
                } else {
                    ids.retainAll(informados);
                }
            }
            pg = ids.isEmpty() ? Page.empty(pedido)
                    : filtro == null ? associados.findByIdIn(ids, pedido)
                            : associados.findByIdInAndStatus(ids, filtro, pedido);
        } else {
            pg = filtro == null ? associados.findAll(pedido) : associados.findByStatus(filtro, pedido);
        }
        var resumos = financeiro.resumos(pg.getContent().stream().map(Associado::id).toList());
        return pg.map(a -> new ComResumo(a, resumos.getOrDefault(a.id(), Resumo.ZERO)));
    }

    @Transactional(readOnly = true)
    public Resumo resumoFinanceiro(long associadoId) {
        return financeiro.resumos(List.of(associadoId)).getOrDefault(associadoId, Resumo.ZERO);
    }

    /** Devolve o PIN só se o sistema o gerou. */
    @Transactional
    public String redefinirPin(long associadoId, String pinNovo, long autorUsuarioId) {
        Associado associado = associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
        String pinGerado = acesso.redefinirPin(associado.usuarioId(), pinNovo);
        auditoria.registrar("associado", associado.id(), "PIN_REDEFINIDO", autorUsuarioId,
                Map.of("pinOrigem", pinNovo == null ? "gerado" : "informado"));
        return pinGerado;
    }

    @Transactional(readOnly = true)
    public ComBoxes detalhe(long associadoId) {
        Associado associado = buscar(associadoId);
        return new ComBoxes(associado, vinculos.vigentesDoAssociado(associado.id()));
    }

    /** Corrige nome e telefone. Se o telefone muda, o login do feirante muda junto (o PIN continua). */
    @Transactional
    public ComBoxes editar(long associadoId, String nome, String telefone, long autorUsuarioId) {
        Associado associado = buscar(associadoId);
        String e164 = telefoneValido(telefone);
        String nomeLimpo = nome.trim();
        List<String> campos = new ArrayList<>();
        if (!associado.nome().equals(nomeLimpo)) {
            campos.add("nome");
        }
        if (!associado.telefone().equals(e164)) {
            if (associados.existsByTelefoneAndIdNot(e164, associado.id())) {
                throw new NegocioException(HttpStatus.CONFLICT, "TELEFONE_JA_CADASTRADO", "Telefone já cadastrado.");
            }
            acesso.alterarTelefone(associado.usuarioId(), e164);
            campos.add("telefone");
        }
        if (!campos.isEmpty()) {
            associado.editar(nomeLimpo, e164, relogio.instant());
            associados.saveAndFlush(associado);
            // Só o nome dos campos: o telefone é dado pessoal e não vai para a auditoria.
            auditoria.registrar("associado", associado.id(), "ASSOCIADO_EDITADO", autorUsuarioId,
                    Map.of("campos", campos));
        }
        return new ComBoxes(associado, vinculos.vigentesDoAssociado(associado.id()));
    }

    /**
     * A Diretoria só suspende e reativa (RN-STA-03). {@code inadimplente} é marcado e retirado pelo sistema
     * (cobrança, S6 e S7). Pedir o status que o associado já tem não muda nada nem gera histórico.
     */
    @Transactional
    public Associado mudarStatus(long associadoId, String statusPedido, String motivo, long autorUsuarioId) {
        StatusAssociado novo = statusDaDiretoria(statusPedido);
        Associado associado = buscar(associadoId);
        StatusAssociado anterior = associado.status();
        if (anterior == novo) {
            return associado;
        }
        if (novo == StatusAssociado.ATIVO && anterior != StatusAssociado.SUSPENSO) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "STATUS_INVALIDO",
                    "Só um associado suspenso pode ser reativado. A inadimplência sai quando o pagamento recebe baixa.");
        }
        String motivoLimpo = motivo == null || motivo.isBlank() ? null : motivo.trim();
        associado.mudarStatus(novo, relogio.instant());
        associados.saveAndFlush(associado);
        vitrine.mudouParaTodas(); // suspender ou reativar tira a banca da vitrine ou a devolve
        historico.save(MudancaDeStatus.registrar(associado.id(), anterior, novo, OrigemMudancaStatus.DIRETORIA,
                autorUsuarioId, motivoLimpo, relogio.instant()));
        auditoria.registrar("associado", associado.id(), "STATUS_ALTERADO", autorUsuarioId,
                Map.of("de", anterior.valor(), "para", novo.valor()));
        if (novo == StatusAssociado.ATIVO) {
            // Reativar com mensalidade vencida devolve inadimplente na hora (S7, Q-4).
            reavaliador.reavaliar(associado.id());
        }
        return associado;
    }

    /**
     * SEG-04: quem saiu ou foi afastado da associação perde o acesso ao app. O login falha, o token aberto cai na
     * próxima requisição e o associado fica suspenso: a banca some da vitrine e a mensalidade deixa de ser gerada
     * (escolha conservadora). O cadastro e o histórico financeiro ficam, por obrigação contábil; a exclusão por
     * pedido de LGPD é outro passo (docs/correcoes-revisao-seguranca.md).
     */
    @Transactional
    public void desligarAcesso(long associadoId, String motivo, long autorUsuarioId) {
        Associado associado = buscar(associadoId);
        if (!acesso.acessoAtivo(associado.usuarioId())) {
            return;
        }
        acesso.desligarAcesso(associado.usuarioId());
        String motivoLimpo = motivo == null || motivo.isBlank() ? null : motivo.trim();
        StatusAssociado anterior = associado.status();
        if (anterior != StatusAssociado.SUSPENSO) {
            associado.mudarStatus(StatusAssociado.SUSPENSO, relogio.instant());
            associados.saveAndFlush(associado);
            vitrine.mudouParaTodas();
            historico.save(MudancaDeStatus.registrar(associado.id(), anterior, StatusAssociado.SUSPENSO,
                    OrigemMudancaStatus.DIRETORIA, autorUsuarioId,
                    motivoLimpo == null ? "Acesso desligado." : "Acesso desligado: " + motivoLimpo,
                    relogio.instant()));
            auditoria.registrar("associado", associado.id(), "STATUS_ALTERADO", autorUsuarioId,
                    Map.of("de", anterior.valor(), "para", StatusAssociado.SUSPENSO.valor()));
        }
        auditoria.registrar("associado", associado.id(), "ACESSO_DESLIGADO", autorUsuarioId, Map.of());
    }

    /**
     * SEG-04: devolve o acesso com o mesmo PIN. O status não muda: a Diretoria reativa o associado à parte, quando
     * quiser que a banca volte à vitrine e a mensalidade volte a ser gerada.
     */
    @Transactional
    public void religarAcesso(long associadoId, long autorUsuarioId) {
        Associado associado = buscar(associadoId);
        if (acesso.acessoAtivo(associado.usuarioId())) {
            return;
        }
        acesso.religarAcesso(associado.usuarioId());
        auditoria.registrar("associado", associado.id(), "ACESSO_RELIGADO", autorUsuarioId, Map.of());
    }

    @Transactional(readOnly = true)
    public boolean acessoAtivo(Associado associado) {
        return acesso.acessoAtivo(associado.usuarioId());
    }

    @Transactional(readOnly = true)
    public List<MudancaDeStatus> historicoDeStatus(long associadoId) {
        Associado associado = buscar(associadoId);
        return historico.findByAssociadoIdOrderByCriadoEmDescIdDesc(associado.id());
    }

    @Transactional(readOnly = true)
    public ComBoxes carteirinha(long associadoId) {
        Associado associado = associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Carteirinha não encontrada."));
        return new ComBoxes(associado, vinculos.vigentesDoAssociado(associado.id()));
    }

    private Associado buscar(long associadoId) {
        return associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
    }

    private static String telefoneValido(String telefone) {
        return Telefone.normalizar(telefone).orElseThrow(() -> new NegocioException(
                HttpStatus.BAD_REQUEST, "VALIDACAO", "Confira os campos e tente de novo.",
                Map.of("campos", Map.of("telefone", "Telefone inválido. Use DDD e número."))));
    }

    private static StatusAssociado statusDaDiretoria(String pedido) {
        if (StatusAssociado.ATIVO.valor().equals(pedido)) {
            return StatusAssociado.ATIVO;
        }
        if (StatusAssociado.SUSPENSO.valor().equals(pedido)) {
            return StatusAssociado.SUSPENSO;
        }
        throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "STATUS_INVALIDO",
                "A Diretoria pode deixar o associado como ativo ou suspenso. A inadimplência é marcada pelo sistema.");
    }

    public Clock relogio() {
        return relogio;
    }
}
