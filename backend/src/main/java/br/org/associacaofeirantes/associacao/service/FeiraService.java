package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.ProximoDiaDeFeira;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.repository.FeiraDiaRepository;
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
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Dias e horários da feira (US-10, RN-DIA). Horários no fuso da associação (AR-5). */
@Service
public class FeiraService implements ProximoDiaDeFeira {

    private final FeiraDiaRepository dias;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    FeiraService(FeiraDiaRepository dias, AuditoriaService auditoria, Clock relogio) {
        this.dias = dias;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /** Como chega da tela: horário em "HH:mm". Campos podem vir nulos e são conferidos aqui. */
    public record DiaPedido(Integer diaSemana, String abertura, String fechamento, Boolean ativo) {
    }

    /** Próxima feira a partir de agora: hoje se ainda não fechou, senão o próximo dia ativo. */
    public record ProximaFeira(LocalDate data, FeiraDia dia) {
    }

    public record Publica(List<FeiraDia> diasAtivos, Optional<ProximaFeira> proxima) {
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
            if (!campos.keySet().stream().anyMatch(c -> c.startsWith(prefixo))) {
                validos.add(FeiraDia.novo(dia, abertura, fechamento, p.ativo() == null || p.ativo()));
            }
        }
        if (!campos.isEmpty()) {
            throw new NegocioException(HttpStatus.BAD_REQUEST, "VALIDACAO", "Confira os horários e tente de novo.",
                    Map.of("campos", campos));
        }
        Map<Integer, FeiraDia> atuais = new LinkedHashMap<>();
        dias.findAll().forEach(d -> atuais.put(d.diaSemana(), d));
        for (FeiraDia novo : validos) {
            FeiraDia existente = atuais.remove(novo.diaSemana());
            if (existente == null) {
                dias.save(novo);
            } else {
                existente.alterar(novo.abertura(), novo.fechamento(), novo.ativo());
            }
        }
        dias.deleteAll(atuais.values());
        dias.flush();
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

    /** O que o público vê: só os dias ativos (US-10) e a próxima feira. */
    @Transactional(readOnly = true)
    public Publica publica() {
        List<FeiraDia> ativos = dias.findAllByOrderByDiaSemanaAsc().stream().filter(FeiraDia::ativo).toList();
        return new Publica(ativos, proxima(ativos, LocalDateTime.now(relogio)));
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<Dia> proximo() {
        return publica().proxima().map(p -> new Dia(p.data(), p.dia().abertura(), p.dia().fechamento()));
    }

    /** Função pura para facilitar o teste. Hoje conta só se o horário de fechamento ainda não passou. */
    static Optional<ProximaFeira> proxima(List<FeiraDia> ativos, LocalDateTime agora) {
        for (int i = 0; i < 7; i++) {
            LocalDate data = agora.toLocalDate().plusDays(i);
            for (FeiraDia d : ativos) {
                if (d.diaDaSemana() == data.getDayOfWeek()
                        && (i > 0 || agora.toLocalTime().isBefore(d.fechamento()))) {
                    return Optional.of(new ProximaFeira(data, d));
                }
            }
        }
        // Um dia ativo só da semana de hoje e já fechado: volta em 7 dias.
        LocalDate daquiAUmaSemana = agora.toLocalDate().plusDays(7);
        return ativos.stream().filter(d -> d.diaDaSemana() == daquiAUmaSemana.getDayOfWeek()).findFirst()
                .map(d -> new ProximaFeira(daquiAUmaSemana, d));
    }
}
