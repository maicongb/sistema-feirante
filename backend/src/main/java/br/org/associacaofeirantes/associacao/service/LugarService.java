package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.domain.TipoExcecao;
import br.org.associacaofeirantes.associacao.repository.FeiraDataExcecaoRepository;
import br.org.associacaofeirantes.associacao.repository.FeiraDiaRepository;
import br.org.associacaofeirantes.associacao.repository.LocalFeiraRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lugares da feira itinerante e mudanças por data (FI-S1, DD-1 e DD-3 do plano da feira itinerante). Só a
 * Diretoria mexe aqui. Toda mudança fica na auditoria.
 */
@Service
public class LugarService {

    private final LocalFeiraRepository lugares;
    private final FeiraDataExcecaoRepository excecoes;
    private final FeiraDiaRepository dias;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    LugarService(LocalFeiraRepository lugares, FeiraDataExcecaoRepository excecoes, FeiraDiaRepository dias,
            AuditoriaService auditoria, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.lugares = lugares;
        this.excecoes = excecoes;
        this.dias = dias;
        this.auditoria = auditoria;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    @Transactional(readOnly = true)
    public List<LocalFeira> listar() {
        return lugares.listarEmOrdem();
    }

    @Transactional(readOnly = true)
    public Map<Long, LocalFeira> porId() {
        Map<Long, LocalFeira> mapa = new HashMap<>();
        lugares.findAll().forEach(l -> mapa.put(l.id(), l));
        return mapa;
    }

    @Transactional
    public LocalFeira criar(String nome, String endereco, long autorUsuarioId) {
        String nomeLimpo = nome.trim();
        if (lugares.existsByNomeIgnoreCase(nomeLimpo)) {
            throw lugarRepetido();
        }
        LocalFeira l = lugares.saveAndFlush(LocalFeira.novo(nomeLimpo, limpo(endereco), Instant.now(relogio)));
        auditoria.registrar("local_feira", l.id(), "LUGAR_CRIADO", autorUsuarioId, Map.of());
        return l;
    }

    @Transactional
    public LocalFeira editar(long id, String nome, String endereco, Boolean ativo, long autorUsuarioId) {
        LocalFeira l = lugares.findById(id).orElseThrow(() -> NegocioException.naoEncontrado("Lugar não encontrado."));
        String nomeLimpo = nome.trim();
        if (lugares.existsByNomeIgnoreCaseAndIdNot(nomeLimpo, id)) {
            throw lugarRepetido();
        }
        boolean novoAtivo = ativo == null ? l.ativo() : ativo;
        if (l.ativo() && !novoAtivo) {
            boolean deCostume = dias.findAll().stream().anyMatch(d -> Long.valueOf(id).equals(d.localId()));
            LocalDate hoje = LocalDate.now(relogio);
            boolean emMudancaFutura = excecoes.findAllByDataGreaterThanEqualOrderByDataAsc(hoje).stream()
                    .anyMatch(e -> Long.valueOf(id).equals(e.localId()));
            if (deCostume || emMudancaFutura) {
                throw new NegocioException(HttpStatus.CONFLICT, "LUGAR_EM_USO",
                        "Este lugar está em uso num dia da feira ou numa mudança por data. Troque o lugar lá antes.");
            }
        }
        l.alterar(nomeLimpo, limpo(endereco), novoAtivo, Instant.now(relogio));
        lugares.saveAndFlush(l);
        vitrine.mudouParaTodas();
        auditoria.registrar("local_feira", l.id(), "LUGAR_EDITADO", autorUsuarioId, Map.of("ativo", novoAtivo));
        return l;
    }

    /** FI-S5: valor próprio do lugar para a regra "por dia e por lugar"; nulo volta a usar o valor geral. */
    @Transactional
    public LocalFeira definirValorPorFeira(long id, BigDecimal valor, long autorUsuarioId) {
        LocalFeira l = lugares.findById(id).orElseThrow(() -> NegocioException.naoEncontrado("Lugar não encontrado."));
        BigDecimal novo = valor == null ? null : valor.setScale(2);
        l.definirValorPorFeira(novo, Instant.now(relogio));
        lugares.saveAndFlush(l);
        Map<String, Object> detalhe = new HashMap<>();
        detalhe.put("valorPorFeira", novo);
        auditoria.registrar("local_feira", l.id(), "LUGAR_VALOR_POR_FEIRA", autorUsuarioId, detalhe);
        return l;
    }

    /** Mudanças de hoje em diante, em ordem de data. */
    @Transactional(readOnly = true)
    public List<FeiraDataExcecao> mudancas() {
        return excecoes.findAllByDataGreaterThanEqualOrderByDataAsc(LocalDate.now(relogio));
    }

    @Transactional
    public FeiraDataExcecao criarMudanca(LocalDate data, String tipo, Long localId, String motivo,
            long autorUsuarioId) {
        if (data == null) {
            throw NegocioException.campoInvalido("data", "Informe a data.");
        }
        TipoExcecao t;
        try {
            t = TipoExcecao.valueOf(tipo == null ? "" : tipo);
        } catch (IllegalArgumentException e) {
            throw NegocioException.campoInvalido("tipo", "Escolha: feira cancelada ou feira em outro lugar.");
        }
        if (data.isBefore(LocalDate.now(relogio))) {
            throw NegocioException.campoInvalido("data", "Escolha hoje ou uma data futura.");
        }
        FeiraDia dia = dias.findAll().stream()
                .filter(d -> d.ativo() && d.diaDaSemana() == data.getDayOfWeek())
                .findFirst()
                .orElseThrow(() -> NegocioException.campoInvalido("data", "Não há feira neste dia da semana."));
        if (t == TipoExcecao.OUTRO_LOCAL) {
            if (localId == null) {
                throw NegocioException.campoInvalido("localId", "Escolha o lugar desta data.");
            }
            LocalFeira l = lugares.findById(localId).filter(LocalFeira::ativo)
                    .orElseThrow(() -> NegocioException.campoInvalido("localId", "Escolha um lugar ativo."));
            if (l.id().equals(dia.localId())) {
                throw NegocioException.campoInvalido("localId",
                        "Este já é o lugar de costume deste dia. Escolha outro lugar.");
            }
        }
        if (excecoes.existsByData(data)) {
            throw new NegocioException(HttpStatus.CONFLICT, "MUDANCA_JA_CADASTRADA",
                    "Já existe uma mudança nesta data. Apague a que existe antes de criar outra.");
        }
        FeiraDataExcecao e = excecoes.saveAndFlush(FeiraDataExcecao.nova(data, t, localId, limpo(motivo),
                autorUsuarioId, Instant.now(relogio)));
        vitrine.mudouParaTodas();
        auditoria.registrar("feira_data_excecao", e.id(), t == TipoExcecao.CANCELADA ? "FEIRA_CANCELADA_NA_DATA"
                : "FEIRA_EM_OUTRO_LUGAR_NA_DATA", autorUsuarioId, Map.of("data", data.toString()));
        return e;
    }

    @Transactional
    public void removerMudanca(long id, long autorUsuarioId) {
        FeiraDataExcecao e = excecoes.findById(id)
                .orElseThrow(() -> NegocioException.naoEncontrado("Mudança não encontrada."));
        excecoes.delete(e);
        excecoes.flush();
        vitrine.mudouParaTodas();
        auditoria.registrar("feira_data_excecao", id, "MUDANCA_DE_DATA_APAGADA", autorUsuarioId,
                Map.of("data", e.data().toString()));
    }

    private static String limpo(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    private static NegocioException lugarRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "LUGAR_JA_CADASTRADO", "Já existe um lugar com esse nome.");
    }
}
