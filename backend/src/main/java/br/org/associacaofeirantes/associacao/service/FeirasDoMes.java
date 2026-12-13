package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.api.FeirasParaCobranca;
import br.org.associacaofeirantes.associacao.domain.FeiraDataExcecao;
import br.org.associacaofeirantes.associacao.domain.FeiraDia;
import br.org.associacaofeirantes.associacao.domain.LocalFeira;
import br.org.associacaofeirantes.associacao.domain.Participacao;
import br.org.associacaofeirantes.associacao.repository.FeiraDataExcecaoRepository;
import br.org.associacaofeirantes.associacao.repository.FeiraDiaRepository;
import br.org.associacaofeirantes.associacao.repository.LocalFeiraRepository;
import br.org.associacaofeirantes.associacao.repository.ParticipacaoRepository;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Datas de feira de um mês e dias da banca para a cobrança por dia (FI-S5). Os dias da semana com feira são os de
 * hoje: se a Diretoria desligar um dia, os meses passados também deixam de contá-lo numa geração feita depois.
 */
@Service
class FeirasDoMes implements FeirasParaCobranca {

    private final FeiraDiaRepository dias;
    private final FeiraDataExcecaoRepository excecoes;
    private final LocalFeiraRepository lugares;
    private final ParticipacaoRepository participacoes;

    FeirasDoMes(FeiraDiaRepository dias, FeiraDataExcecaoRepository excecoes, LocalFeiraRepository lugares,
            ParticipacaoRepository participacoes) {
        this.dias = dias;
        this.excecoes = excecoes;
        this.lugares = lugares;
        this.participacoes = participacoes;
    }

    @Override
    @Transactional(readOnly = true)
    public List<DataDoMes> datas(YearMonth mes) {
        Map<Integer, FeiraDia> ativos = dias.findAllByOrderByDiaSemanaAsc().stream().filter(FeiraDia::ativo)
                .collect(Collectors.toMap(FeiraDia::diaSemana, Function.identity()));
        Map<LocalDate, FeiraDataExcecao> mudancas = excecoes
                .findAllByDataBetweenOrderByDataAsc(mes.atDay(1), mes.atEndOfMonth()).stream()
                .collect(Collectors.toMap(FeiraDataExcecao::data, Function.identity()));
        Map<Long, LocalFeira> porId = lugares.findAll().stream()
                .collect(Collectors.toMap(LocalFeira::id, Function.identity()));
        List<DataDoMes> resultado = new ArrayList<>();
        for (LocalDate data = mes.atDay(1); !data.isAfter(mes.atEndOfMonth()); data = data.plusDays(1)) {
            FeiraDia dia = ativos.get(data.getDayOfWeek().getValue());
            if (dia == null) {
                continue;
            }
            FeiraDataExcecao mudanca = mudancas.get(data);
            boolean cancelada = mudanca != null && mudanca.cancelada();
            Long localId = mudanca != null && !cancelada ? mudanca.localId() : dia.localId();
            LocalFeira lugar = localId == null ? null : porId.get(localId);
            resultado.add(new DataDoMes(data, lugar == null ? null : lugar.nome(),
                    lugar == null ? null : lugar.valorPorFeira(), cancelada));
        }
        return resultado;
    }

    @Override
    @Transactional(readOnly = true)
    public Map<Long, List<Periodo>> periodos() {
        return participacoes.findAll().stream()
                .sorted(Comparator.comparing(Participacao::associadoId).thenComparing(Participacao::diaSemana)
                        .thenComparing(Participacao::inicio))
                .collect(Collectors.groupingBy(Participacao::associadoId,
                        Collectors.mapping(p -> new Periodo(p.diaSemana(), p.inicio(), p.fim()),
                                Collectors.toList())));
    }
}
