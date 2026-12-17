package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.Ausencia;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.domain.Participacao;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.associacao.repository.AusenciaRepository;
import br.org.associacaofeirantes.associacao.repository.FeiraDiaRepository;
import br.org.associacaofeirantes.associacao.repository.LocalFeiraRepository;
import br.org.associacaofeirantes.associacao.repository.ParticipacaoRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dias da banca (FI-S3): em quais dias da semana cada feirante vai, e as datas em que ele não vai. Só a Diretoria
 * marca e desmarca (DD-3, DI-1). Toda mudança fica na auditoria; encerrar um dia guarda o histórico.
 */
@Service
public class DiasDaBancaService {

    /** Quantas das próximas datas sem ir a carteirinha mostra. */
    private static final int AUSENCIAS_NA_CARTEIRINHA = 3;

    private static final DateTimeFormatter FORMATO_DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AssociadoRepository associados;
    private final ParticipacaoRepository participacoes;
    private final AusenciaRepository ausencias;
    private final FeiraDiaRepository dias;
    private final LocalFeiraRepository lugares;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    DiasDaBancaService(AssociadoRepository associados, ParticipacaoRepository participacoes,
            AusenciaRepository ausencias, FeiraDiaRepository dias, LocalFeiraRepository lugares,
            AuditoriaService auditoria, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.associados = associados;
        this.participacoes = participacoes;
        this.ausencias = ausencias;
        this.dias = dias;
        this.lugares = lugares;
        this.auditoria = auditoria;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    /** Um dia da banca com o lugar de costume daquele dia (pode faltar se o dia de feira foi desativado). */
    public record DiaDaBanca(Participacao participacao, FeiraDia feiraDia, LocalFeira local) {
    }

    /** O que a carteirinha mostra: os dias que valem hoje ou vão valer, e as próximas datas sem ir. */
    public record DiasDoFeirante(List<DiaDaBanca> dias, List<Ausencia> ausencias) {
    }

    /** Todos os períodos, inclusive os encerrados, na ordem da semana. */
    @Transactional(readOnly = true)
    public List<DiaDaBanca> participacoes(long associadoId) {
        exigirAssociado(associadoId);
        return comLugar(participacoes.findAllByAssociadoIdOrderByDiaSemanaAscInicioAsc(associadoId));
    }

    @Transactional
    public DiaDaBanca marcarDia(long associadoId, Integer diaSemana, LocalDate inicio, long autorUsuarioId) {
        exigirAssociado(associadoId);
        if (diaSemana == null || diaSemana < 1 || diaSemana > 7) {
            throw NegocioException.campoInvalido("diaSemana", "Escolha o dia da semana.");
        }
        FeiraDia dia = diaAtivo(diaSemana).orElseThrow(() -> NegocioException.campoInvalido("diaSemana",
                "Não há feira neste dia da semana."));
        LocalDate desde = inicio == null ? LocalDate.now(relogio) : inicio;
        boolean sobrepoe = participacoes.findAllByAssociadoIdAndDiaSemana(associadoId, (short) (int) diaSemana)
                .stream().anyMatch(p -> p.fim() == null || !p.fim().isBefore(desde));
        if (sobrepoe) {
            throw new NegocioException(HttpStatus.CONFLICT, "DIA_JA_MARCADO",
                    "Este dia já está marcado para o associado. Para mudar a data, encerre o dia e marque de novo.");
        }
        Participacao p = participacoes.saveAndFlush(Participacao.nova(associadoId, diaSemana, desde));
        vitrine.mudouParaTodas();
        auditoria.registrar("participacao", p.id(), "DIA_DA_BANCA_MARCADO", autorUsuarioId,
                Map.of("associadoId", associadoId, "diaSemana", diaSemana, "inicio", desde.toString()));
        return new DiaDaBanca(p, dia, dia.localId() == null ? null : lugares.findById(dia.localId()).orElse(null));
    }

    @Transactional
    public DiaDaBanca encerrarDia(long associadoId, long participacaoId, LocalDate fim, long autorUsuarioId) {
        Participacao p = participacoes.findById(participacaoId)
                .filter(x -> x.associadoId() == associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Dia da banca não encontrado."));
        if (fim == null) {
            throw NegocioException.campoInvalido("fim", "Informe até quando ele vai neste dia.");
        }
        if (p.fim() != null) {
            throw new NegocioException(HttpStatus.CONFLICT, "DIA_JA_ENCERRADO", "Este dia já foi encerrado.");
        }
        if (fim.isBefore(p.inicio())) {
            throw NegocioException.campoInvalido("fim", "A data \"até\" não pode ser antes do \"a partir de\".");
        }
        p.encerrar(fim);
        participacoes.saveAndFlush(p);
        vitrine.mudouParaTodas();
        auditoria.registrar("participacao", p.id(), "DIA_DA_BANCA_ENCERRADO", autorUsuarioId,
                Map.of("associadoId", associadoId, "diaSemana", p.diaSemana(), "fim", fim.toString()));
        return comLugar(List.of(p)).getFirst();
    }

    /**
     * Desfaz um encerramento feito por engano. Só vale enquanto o último dia ainda não passou (hoje ou depois): um
     * período que já terminou fica como histórico, e quem quiser voltar marca o dia de novo. Também não reabre se o
     * dia já foi marcado de novo depois do fim, para não sobrepor dois períodos.
     */
    @Transactional
    public DiaDaBanca reabrirDia(long associadoId, long participacaoId, long autorUsuarioId) {
        Participacao p = participacoes.findById(participacaoId)
                .filter(x -> x.associadoId() == associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Dia da banca não encontrado."));
        LocalDate fimAnterior = p.fim();
        if (fimAnterior == null) {
            throw new NegocioException(HttpStatus.CONFLICT, "DIA_NAO_ENCERRADO", "Este dia não está encerrado.");
        }
        if (fimAnterior.isBefore(LocalDate.now(relogio))) {
            throw new NegocioException(HttpStatus.CONFLICT, "ENCERRAMENTO_PASSADO",
                    "Este encerramento já passou e fica no histórico. Para ele voltar, marque o dia de novo a partir de "
                            + "uma data depois de " + FORMATO_DATA.format(fimAnterior) + ".");
        }
        Optional<Participacao> remarcado = participacoes.findAllByAssociadoIdAndDiaSemana(associadoId,
                (short) p.diaSemana()).stream().filter(x -> !x.id().equals(p.id()) && x.inicio().isAfter(fimAnterior))
                .findFirst();
        if (remarcado.isPresent()) {
            throw new NegocioException(HttpStatus.CONFLICT, "DIA_JA_REMARCADO",
                    "Este dia já foi marcado de novo a partir de " + FORMATO_DATA.format(remarcado.get().inicio())
                            + ". Não dá para desfazer este encerramento.");
        }
        p.reabrir();
        participacoes.saveAndFlush(p);
        vitrine.mudouParaTodas();
        auditoria.registrar("participacao", p.id(), "DIA_DA_BANCA_REABERTO", autorUsuarioId,
                Map.of("associadoId", associadoId, "diaSemana", p.diaSemana(), "fimAnterior", fimAnterior.toString()));
        return comLugar(List.of(p)).getFirst();
    }

    /** Datas de hoje em diante em que ele não vai. */
    @Transactional(readOnly = true)
    public List<Ausencia> ausencias(long associadoId) {
        exigirAssociado(associadoId);
        return ausencias.findAllByAssociadoIdAndDataGreaterThanEqualOrderByDataAsc(associadoId,
                LocalDate.now(relogio));
    }

    @Transactional
    public Ausencia marcarAusencia(long associadoId, LocalDate data, long autorUsuarioId) {
        exigirAssociado(associadoId);
        if (data == null) {
            throw NegocioException.campoInvalido("data", "Informe a data.");
        }
        if (data.isBefore(LocalDate.now(relogio))) {
            throw NegocioException.campoInvalido("data", "Escolha hoje ou uma data futura.");
        }
        boolean vai = diaAtivo(data.getDayOfWeek().getValue()).isPresent()
                && participacoes.findAllByAssociadoIdAndDiaSemana(associadoId,
                        (short) data.getDayOfWeek().getValue()).stream().anyMatch(p -> p.valeEm(data));
        if (!vai) {
            throw NegocioException.campoInvalido("data", "O associado não vai à feira nesta data.");
        }
        if (ausencias.existsByAssociadoIdAndData(associadoId, data)) {
            throw new NegocioException(HttpStatus.CONFLICT, "AUSENCIA_JA_MARCADA",
                    "Esta data já está marcada como \"não vai\".");
        }
        Ausencia a = ausencias.saveAndFlush(Ausencia.nova(associadoId, data, autorUsuarioId, Instant.now(relogio)));
        vitrine.mudouParaTodas();
        auditoria.registrar("ausencia", a.id(), "AUSENCIA_MARCADA", autorUsuarioId,
                Map.of("associadoId", associadoId, "data", data.toString()));
        return a;
    }

    @Transactional
    public void apagarAusencia(long associadoId, long ausenciaId, long autorUsuarioId) {
        Ausencia a = ausencias.findById(ausenciaId)
                .filter(x -> x.associadoId() == associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Data não encontrada."));
        if (a.data().isBefore(LocalDate.now(relogio))) {
            throw new NegocioException(HttpStatus.CONFLICT, "AUSENCIA_PASSADA",
                    "Esta data já passou e fica no histórico.");
        }
        ausencias.delete(a);
        ausencias.flush();
        vitrine.mudouParaTodas();
        auditoria.registrar("ausencia", ausenciaId, "AUSENCIA_APAGADA", autorUsuarioId,
                Map.of("associadoId", associadoId, "data", a.data().toString()));
    }

    /** Para a carteirinha: os dias que valem hoje ou vão valer, e as próximas datas em que ele não vai. */
    @Transactional(readOnly = true)
    public DiasDoFeirante doFeirante(long associadoId) {
        LocalDate hoje = LocalDate.now(relogio);
        List<DiaDaBanca> vigentes = comLugar(participacoes.findAllByAssociadoIdOrderByDiaSemanaAscInicioAsc(
                associadoId).stream().filter(p -> p.vigenteOuFutura(hoje)).toList()).stream()
                .filter(d -> d.feiraDia() != null && d.feiraDia().ativo()).toList();
        List<Ausencia> proximas = ausencias.findAllByAssociadoIdAndDataGreaterThanEqualOrderByDataAsc(associadoId,
                hoje).stream().limit(AUSENCIAS_NA_CARTEIRINHA).toList();
        return new DiasDoFeirante(vigentes, proximas);
    }

    private List<DiaDaBanca> comLugar(List<Participacao> lista) {
        Map<Integer, FeiraDia> porDia = new HashMap<>();
        dias.findAll().forEach(d -> porDia.put(d.diaSemana(), d));
        Map<Long, LocalFeira> porId = new HashMap<>();
        lugares.findAll().forEach(l -> porId.put(l.id(), l));
        return lista.stream().map(p -> {
            FeiraDia d = porDia.get(p.diaSemana());
            return new DiaDaBanca(p, d, d == null || d.localId() == null ? null : porId.get(d.localId()));
        }).toList();
    }

    private Optional<FeiraDia> diaAtivo(int diaSemana) {
        return dias.findAll().stream().filter(d -> d.ativo() && d.diaSemana() == diaSemana).findFirst();
    }

    private void exigirAssociado(long associadoId) {
        if (!associados.existsById(associadoId)) {
            throw NegocioException.naoEncontrado("Associado não encontrado.");
        }
    }
}
