package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.associacao.api.ProximoDiaDeFeira;
import br.org.associacaofeirantes.associacao.domain.Ausencia;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.domain.Participacao;
import br.org.associacaofeirantes.associacao.repository.AusenciaRepository;
import br.org.associacaofeirantes.associacao.repository.FeiraDataExcecaoRepository;
import br.org.associacaofeirantes.associacao.repository.ParticipacaoRepository;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Agenda das bancas (FI-S4): a próxima data de cada banca e quem está na feira numa data. A conta é a mesma para a
 * vitrine e para a reserva: dia da banca vigente na data, sem "não vai" nela, data não cancelada. "Não vai" tira a
 * banca da vitrine e da reserva daquela data, mas continua pago (DD-2, FI-S5).
 */
@Service
class AgendaDaFeira implements AgendaDasBancas {

    private final FeiraService feira;
    private final ParticipacaoRepository participacoes;
    private final AusenciaRepository ausencias;
    private final FeiraDataExcecaoRepository excecoes;

    AgendaDaFeira(FeiraService feira, ParticipacaoRepository participacoes, AusenciaRepository ausencias,
            FeiraDataExcecaoRepository excecoes) {
        this.feira = feira;
        this.participacoes = participacoes;
        this.ausencias = ausencias;
        this.excecoes = excecoes;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ProximoDiaDeFeira.Dia> proximaData(long associadoId) {
        FeiraService.Calendario c = feira.calendario();
        LocalDate hoje = c.agora().toLocalDate();
        List<Participacao> dele = participacoes.findAllByAssociadoIdOrderByDiaSemanaAscInicioAsc(associadoId);
        boolean semDias = semDias(dele, hoje);
        Set<LocalDate> fora = ausencias.findAllByAssociadoIdAndDataGreaterThanEqualOrderByDataAsc(associadoId, hoje)
                .stream().map(Ausencia::data).collect(Collectors.toSet());
        return c.datas(FeiraService.DIAS_DE_MUDANCAS_NA_VITRINE + 1).stream()
                .filter(d -> semDias || vai(dele, fora, d.data()))
                .findFirst().map(c::dia);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<FeiraNaData> feira(LocalDate data) {
        FeiraService.Calendario c = feira.calendario();
        return c.naData(data).map(d -> new FeiraNaData(c.dia(d), d.outroLugar()));
    }

    @Override
    @Transactional(readOnly = true)
    public Set<Long> naData(Collection<Long> associadoIds, LocalDate data) {
        FeiraService.Calendario c = feira.calendario();
        if (associadoIds.isEmpty() || c.naData(data).isEmpty()) {
            return Set.of();
        }
        LocalDate hoje = c.agora().toLocalDate();
        Map<Long, List<Participacao>> porAssociado = participacoes.findAll().stream()
                .collect(Collectors.groupingBy(Participacao::associadoId));
        Set<Long> fora = ausencias.findAllByData(data).stream().map(Ausencia::associadoId)
                .collect(Collectors.toSet());
        Set<Long> resultado = new HashSet<>();
        for (Long id : associadoIds) {
            List<Participacao> dele = porAssociado.getOrDefault(id, List.of());
            if (semDias(dele, hoje) || (!fora.contains(id) && dele.stream().anyMatch(p -> p.valeEm(data)))) {
                resultado.add(id);
            }
        }
        return resultado;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DiaDaBanca> dias(long associadoId) {
        return diasDe(participacoes.findAllByAssociadoIdOrderByDiaSemanaAscInicioAsc(associadoId));
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<DiaDaBanca>> dias(Collection<Long> associadoIds) {
        Map<Long, List<DiaDaBanca>> resultado = new LinkedHashMap<>();
        if (associadoIds.isEmpty()) {
            return resultado;
        }
        Map<Long, List<Participacao>> porAssociado = participacoes
                .findAllByAssociadoIdInOrderByDiaSemanaAscInicioAsc(associadoIds).stream()
                .collect(Collectors.groupingBy(Participacao::associadoId, LinkedHashMap::new, Collectors.toList()));
        FeiraService.Calendario c = feira.calendario();
        for (Long id : associadoIds) {
            resultado.put(id, diasDe(c, porAssociado.getOrDefault(id, List.of())));
        }
        return resultado;
    }

    private List<DiaDaBanca> diasDe(List<Participacao> dele) {
        return diasDe(feira.calendario(), dele);
    }

    /** {@code dele} na ordem do dia da semana e do início. */
    private static List<DiaDaBanca> diasDe(FeiraService.Calendario c, List<Participacao> dele) {
        LocalDate hoje = c.agora().toLocalDate();
        Map<Integer, FeiraDia> ativos = new LinkedHashMap<>();
        c.ativos().forEach(d -> ativos.put(d.diaSemana(), d));
        // Um dia por dia da semana: o que vale hoje, ou o próximo a começar.
        Map<Integer, DiaDaBanca> porDia = new java.util.TreeMap<>();
        for (Participacao p : dele) {
            FeiraDia dia = ativos.get((int) p.diaSemana());
            if (dia == null || !p.vigenteOuFutura(hoje) || porDia.containsKey((int) p.diaSemana())) {
                continue;
            }
            LocalFeira lugar = dia.localId() == null ? null : c.lugares().get(dia.localId());
            porDia.put((int) p.diaSemana(), new DiaDaBanca(p.diaSemana(), lugar == null ? null : lugar.nome(),
                    lugar == null ? null : lugar.endereco(), p.inicio().isAfter(hoje) ? p.inicio() : null, p.fim()));
        }
        return List.copyOf(porDia.values());
    }

    @Override
    @Transactional(readOnly = true)
    public boolean cancelada(LocalDate data) {
        return excecoes.findByData(data).map(e -> e.cancelada()).orElse(false);
    }

    @Override
    @Transactional(readOnly = true)
    public boolean naoVai(long associadoId, LocalDate data) {
        return ausencias.existsByAssociadoIdAndData(associadoId, data);
    }

    /** Nenhum dia que vale hoje ou vai valer: a banca segue como antes dos dias da banca, em todas as feiras. */
    private static boolean semDias(List<Participacao> dele, LocalDate hoje) {
        return dele.stream().noneMatch(p -> p.vigenteOuFutura(hoje));
    }

    private static boolean vai(List<Participacao> dele, Set<LocalDate> fora, LocalDate data) {
        return !fora.contains(data) && dele.stream().anyMatch(p -> p.valeEm(data));
    }
}
