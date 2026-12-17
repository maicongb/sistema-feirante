package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ProximoDiaDeFeira;
import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.repository.FeiraDataExcecaoRepository;
import br.org.associacaofeirantes.associacao.repository.FeiraDiaRepository;
import br.org.associacaofeirantes.associacao.repository.LocalFeiraRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisosDaVitrine;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Dias e horários da feira (US-10, RN-DIA). Horários no fuso da associação (AR-5). Na feira itinerante (FI-S1),
 * cada dia tem o seu lugar de costume e uma data pode ser cancelada ou ir para outro lugar.
 */
@Service
public class FeiraService implements ProximoDiaDeFeira {

    /** Quantos dias à frente a vitrine mostra as mudanças por data. */
    static final int DIAS_DE_MUDANCAS_NA_VITRINE = 60;

    private final FeiraDiaRepository dias;
    private final LocalFeiraRepository lugares;
    private final FeiraDataExcecaoRepository excecoes;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final AvisosDaVitrine vitrine;

    FeiraService(FeiraDiaRepository dias, LocalFeiraRepository lugares, FeiraDataExcecaoRepository excecoes,
            AuditoriaService auditoria, Clock relogio,
            AvisosDaVitrine vitrine) {
        this.dias = dias;
        this.lugares = lugares;
        this.excecoes = excecoes;
        this.auditoria = auditoria;
        this.relogio = relogio;
        this.vitrine = vitrine;
    }

    /**
     * Como chega da tela: horário em "HH:mm". Campos podem vir nulos e são conferidos aqui. Sem {@code localId},
     * o dia fica no lugar que já tinha (ou no primeiro lugar ativo, se o dia é novo).
     */
    public record DiaPedido(Integer diaSemana, String abertura, String fechamento, Boolean ativo, Long localId) {
    }

    /**
     * Próxima feira a partir de agora: hoje se ainda não fechou, senão o próximo dia ativo. Pula data cancelada e
     * usa o lugar da mudança quando a data vai para outro lugar.
     */
    public record ProximaFeira(LocalDate data, FeiraDia dia, Long localId) {
    }

    /**
     * {@code mudancas}: as dos próximos dias, para a vitrine avisar. {@code datas}: as datas com feira dos próximos
     * 7 dias, para a vitrine filtrar as bancas (FI-S4).
     */
    public record Publica(List<FeiraDia> diasAtivos, Optional<ProximaFeira> proxima, Map<Long, LocalFeira> lugares,
            List<FeiraDataExcecao> mudancas, List<DataDeFeira> datas) {
    }

    /** Quantos dias à frente a vitrine oferece para escolher a data (FI-S4). */
    static final int DIAS_DE_DATAS_NA_VITRINE = 7;

    /** Uma data que tem feira: o dia da semana, o lugar onde ela acontece e se é fora do lugar de costume. */
    public record DataDeFeira(LocalDate data, FeiraDia dia, Long localId, boolean outroLugar) {
    }

    /**
     * Tudo o que as contas de data precisam, lido uma vez: os dias ativos, as mudanças dos próximos dias (por data),
     * os lugares e o momento da leitura.
     */
    record Calendario(List<FeiraDia> ativos, Map<LocalDate, FeiraDataExcecao> mudancas, Map<Long, LocalFeira> lugares,
            LocalDateTime agora) {

        /** As datas com feira a partir de agora, nos próximos {@code dias} dias. */
        List<DataDeFeira> datas(int dias) {
            return FeiraService.datas(ativos, mudancas, agora, dias);
        }

        /** A data como a reserva e a vitrine usam: horários do dia e o lugar com endereço. */
        Dia dia(DataDeFeira d) {
            LocalFeira lugar = d.localId() == null ? null : lugares.get(d.localId());
            return new Dia(d.data(), d.dia().abertura(), d.dia().fechamento(), lugar == null ? null : lugar.nome(),
                    lugar == null ? null : lugar.endereco());
        }

        /** A feira dessa data, se tem: dia ativo naquele dia da semana e não cancelada. */
        Optional<DataDeFeira> naData(LocalDate data) {
            FeiraDataExcecao mudanca = mudancas.get(data);
            if (mudanca != null && mudanca.cancelada()) {
                return Optional.empty();
            }
            return ativos.stream().filter(d -> d.diaDaSemana() == data.getDayOfWeek()).findFirst()
                    .map(d -> new DataDeFeira(data, d, mudanca != null ? mudanca.localId() : d.localId(),
                            mudanca != null));
        }
    }

    @Transactional(readOnly = true)
    public List<FeiraDia> listar() {
        return dias.findAllByOrderByDiaSemanaAsc();
    }

    /**
     * Substitui a configuração inteira: dia que não vem na lista deixa de existir. Valida tudo antes de gravar,
     * para não salvar metade (RN-DIA-02).
     */
    @Transactional
    public List<FeiraDia> substituir(List<DiaPedido> pedidos, long autorUsuarioId) {
        if (pedidos == null || pedidos.size() > 7) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "VALIDACAO", "Envie de zero a sete dias da semana.");
        }
        Map<String, String> campos = new LinkedHashMap<>();
        Set<Integer> vistos = new HashSet<>();
        List<FeiraDia> validos = new ArrayList<>();
        Map<Long, LocalFeira> todosOsLugares = lugares.findAll().stream()
                .collect(Collectors.toMap(LocalFeira::id, Function.identity()));
        for (int i = 0; i < pedidos.size(); i++) {
            DiaPedido p = pedidos.get(i);
            String prefixo = "dias[" + i + "].";
            if (p == null) {
                campos.put(prefixo + "diaSemana", "Informe o dia da semana.");
                continue;
            }
            Integer dia = p.diaSemana();
            LocalTime abertura = horario(p.abertura());
            LocalTime fechamento = horario(p.fechamento());
            if (dia == null || dia < 1 || dia > 7) {
                campos.put(prefixo + "diaSemana", "Escolha um dia da semana.");
            } else if (!vistos.add(dia)) {
                campos.put(prefixo + "diaSemana", "Este dia da semana aparece duas vezes.");
            }
            if (abertura == null) {
                campos.put(prefixo + "abertura", "Informe a abertura no formato 07:00.");
            }
            if (fechamento == null) {
                campos.put(prefixo + "fechamento", "Informe o fechamento no formato 13:00.");
            } else if (abertura != null && !fechamento.isAfter(abertura)) {
                campos.put(prefixo + "fechamento", "O fechamento precisa ser depois da abertura.");
            }
            if (p.localId() != null) {
                LocalFeira lugar = todosOsLugares.get(p.localId());
                if (lugar == null || !lugar.ativo()) {
                    campos.put(prefixo + "localId", "Escolha um lugar ativo.");
                }
            }
            if (!campos.keySet().stream().anyMatch(c -> c.startsWith(prefixo))) {
                validos.add(FeiraDia.novo(dia, abertura, fechamento, p.ativo() == null || p.ativo(), p.localId()));
            }
        }
        if (!campos.isEmpty()) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "VALIDACAO", "Confira os horários e tente de novo.",
                    Map.of("campos", campos));
        }
        Map<Integer, FeiraDia> atuais = new LinkedHashMap<>();
        dias.findAll().forEach(d -> atuais.put(d.diaSemana(), d));
        Long lugarPadrao = lugares.findFirstByAtivoTrueOrderByIdAsc().map(LocalFeira::id).orElse(null);
        for (FeiraDia novo : validos) {
            FeiraDia existente = atuais.remove(novo.diaSemana());
            if (existente == null) {
                if (novo.localId() == null) {
                    if (lugarPadrao == null) {
                        throw new NegocioException(HttpStatus.CONFLICT, "SEM_LUGAR",
                                "Cadastre um lugar da feira antes de criar um dia novo.");
                    }
                    novo.mudarLocal(lugarPadrao);
                }
                dias.save(novo);
            } else {
                existente.alterar(novo.abertura(), novo.fechamento(), novo.ativo());
                if (novo.localId() != null) {
                    existente.mudarLocal(novo.localId());
                }
            }
        }
        dias.deleteAll(atuais.values());
        dias.flush();
        vitrine.mudouParaTodas();
        auditoria.registrar("feira_dia", 0, "DIAS_DE_FEIRA_ALTERADOS", autorUsuarioId,
                Map.of("dias", validos.size()));
        return dias.findAllByOrderByDiaSemanaAsc();
    }

    private static LocalTime horario(String texto) {
        if (texto == null || !texto.matches("([01]\\d|2[0-3]):[0-5]\\d")) {
            return null;
        }
        return LocalTime.parse(texto);
    }

    /** O que o público vê: só os dias ativos (US-10), a próxima feira, os lugares e as mudanças por data. */
    @Transactional(readOnly = true)
    public Publica publica() {
        Calendario c = calendario();
        // Só mudança de data que ainda tem feira naquele dia da semana interessa ao público.
        List<FeiraDataExcecao> visiveis = c.mudancas().values().stream()
                .filter(m -> c.ativos().stream().anyMatch(d -> d.diaDaSemana() == m.data().getDayOfWeek()))
                .sorted(java.util.Comparator.comparing(FeiraDataExcecao::data))
                .toList();
        return new Publica(c.ativos(), proxima(c.ativos(), c.mudancas(), c.agora()), c.lugares(), visiveis,
                c.datas(DIAS_DE_DATAS_NA_VITRINE));
    }

    /** Lê os dias ativos, as mudanças dos próximos dias e os lugares. Quem chama abre a transação. */
    Calendario calendario() {
        List<FeiraDia> ativos = dias.findAllByOrderByDiaSemanaAsc().stream().filter(FeiraDia::ativo).toList();
        LocalDateTime agora = LocalDateTime.now(relogio);
        LocalDate hoje = agora.toLocalDate();
        Map<LocalDate, FeiraDataExcecao> porData = excecoes.findAllByDataBetweenOrderByDataAsc(hoje,
                hoje.plusDays(DIAS_DE_MUDANCAS_NA_VITRINE)).stream()
                .collect(Collectors.toMap(FeiraDataExcecao::data, Function.identity()));
        Map<Long, LocalFeira> todosOsLugares = lugares.findAll().stream()
                .collect(Collectors.toMap(LocalFeira::id, Function.identity()));
        return new Calendario(ativos, porData, todosOsLugares, agora);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Dia> proximo() {
        Publica p = publica();
        return p.proxima().map(f -> {
            LocalFeira lugar = f.localId() == null ? null : p.lugares().get(f.localId());
            return new Dia(f.data(), f.dia().abertura(), f.dia().fechamento(), lugar == null ? null : lugar.nome(),
                    lugar == null ? null : lugar.endereco());
        });
    }

    /**
     * Função pura: as datas com feira de hoje até {@code dias} dias à frente (sem incluir o último). Hoje só conta
     * se o horário de fechamento ainda não passou; data cancelada fica de fora (DD-1).
     */
    static List<DataDeFeira> datas(List<FeiraDia> ativos, Map<LocalDate, FeiraDataExcecao> mudancas,
            LocalDateTime agora, int dias) {
        List<DataDeFeira> resultado = new ArrayList<>();
        for (int i = 0; i < dias; i++) {
            LocalDate data = agora.toLocalDate().plusDays(i);
            for (FeiraDia d : ativos) {
                if (d.diaDaSemana() == data.getDayOfWeek()
                        && (i > 0 || agora.toLocalTime().isBefore(d.fechamento()))) {
                    FeiraDataExcecao mudanca = mudancas.get(data);
                    if (mudanca != null && mudanca.cancelada()) {
                        continue;
                    }
                    resultado.add(new DataDeFeira(data, d, mudanca != null ? mudanca.localId() : d.localId(),
                            mudanca != null));
                }
            }
        }
        return resultado;
    }

    /** Sem mudanças por data (atalho para o teste). */
    static Optional<ProximaFeira> proxima(List<FeiraDia> ativos, LocalDateTime agora) {
        return proxima(ativos, Map.of(), agora);
    }

    /**
     * Função pura para facilitar o teste. Hoje conta só se o horário de fechamento ainda não passou. Data
     * cancelada é pulada (DD-1); data em outro lugar usa o lugar da mudança.
     */
    static Optional<ProximaFeira> proxima(List<FeiraDia> ativos, Map<LocalDate, FeiraDataExcecao> mudancas,
            LocalDateTime agora) {
        for (int i = 0; i <= DIAS_DE_MUDANCAS_NA_VITRINE; i++) {
            LocalDate data = agora.toLocalDate().plusDays(i);
            for (FeiraDia d : ativos) {
                if (d.diaDaSemana() == data.getDayOfWeek()
                        && (i > 0 || agora.toLocalTime().isBefore(d.fechamento()))) {
                    FeiraDataExcecao mudanca = mudancas.get(data);
                    if (mudanca != null && mudanca.cancelada()) {
                        continue;
                    }
                    Long lugar = mudanca != null ? mudanca.localId() : d.localId();
                    return Optional.of(new ProximaFeira(data, d, lugar));
                }
            }
        }
        return Optional.empty();
    }
}
