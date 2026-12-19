package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.BoxesParaCobranca;
import br.org.associacaofeirantes.associacao.api.BoxesParaCobranca.AssociadoParaCobranca;
import br.org.associacaofeirantes.associacao.api.BoxesParaCobranca.BoxCobravel;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Configuracao;
import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao.Regra;
import br.org.associacaofeirantes.associacao.api.FeirasParaCobranca;
import br.org.associacaofeirantes.associacao.api.FeirasParaCobranca.Periodo;
import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.cobranca.domain.CalculoMensalidade;
import br.org.associacaofeirantes.cobranca.domain.CalculoPorDia;
import br.org.associacaofeirantes.cobranca.domain.Competencia;
import br.org.associacaofeirantes.cobranca.domain.ItemDaConta;
import br.org.associacaofeirantes.cobranca.domain.MotivoIgnorada;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Geração mensal (US-13, RN-MEN-01, RN-MEN-03). A mensalidade do mês vence no mês seguinte (plano-cobranca-pos-paga).
 * Idempotente: o índice único parcial do banco decide quem já tem a
 * mensalidade da competência, mesmo com duas gerações ao mesmo tempo. O valor sai gravado no lançamento (P-4). Com a
 * regra por dia (FI-S5) o valor é a soma das datas de feira do mês, e a conta detalhada fica em {@code lancamento_item}.
 */
@Service
public class GeracaoMensalidades {

    private final ConfiguracaoDaAssociacao configuracao;
    private final BoxesParaCobranca boxes;
    private final FeirasParaCobranca feiras;
    private final ReavaliadorDeInadimplencia reavaliador;
    private final JdbcClient jdbc;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    GeracaoMensalidades(ConfiguracaoDaAssociacao configuracao, BoxesParaCobranca boxes, FeirasParaCobranca feiras,
            ReavaliadorDeInadimplencia reavaliador, JdbcClient jdbc, AuditoriaService auditoria, Clock relogio) {
        this.configuracao = configuracao;
        this.boxes = boxes;
        this.feiras = feiras;
        this.reavaliador = reavaliador;
        this.jdbc = jdbc;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    public record PorMotivo(MotivoIgnorada motivo, int quantidade) {
    }

    public record Previa(String competencia, LocalDate vencimento, int associadosAbrangidos, BigDecimal valorTotal,
            int jaGeradas, List<PorMotivo> ignoradasPorMotivo, boolean vencimentoJaPassou, String regra,
            boolean mesAindaNaoTerminou) {
    }

    public record Resultado(int criadas, int ignoradas, List<PorMotivo> ignoradasPorMotivo) {
    }

    /** Um associado que recebe mensalidade, com o valor já calculado e a conta detalhada. */
    private record AGerar(long associadoId, BigDecimal valor, List<ItemDaConta> itens) {
    }

    private record Plano(YearMonth mes, LocalDate vencimento, List<AGerar> gerar,
            Map<MotivoIgnorada, Integer> ignoradas, Regra regra) {
    }

    @Transactional(readOnly = true)
    public Previa previa(String competencia) {
        Plano plano = planejar(competencia);
        BigDecimal total = plano.gerar().stream().map(AGerar::valor).reduce(BigDecimal.ZERO.setScale(2),
                BigDecimal::add);
        LocalDate hoje = LocalDate.now(relogio);
        return new Previa(plano.mes().toString(), plano.vencimento(), plano.gerar().size(), total,
                plano.ignoradas().getOrDefault(MotivoIgnorada.JA_GERADA, 0), lista(plano.ignoradas()),
                plano.vencimento().isBefore(hoje), plano.regra().name(),
                // PP-2: o recomendado é gerar depois que o mês termina; gerar o mês atual continua possível.
                plano.mes().equals(YearMonth.from(hoje)));
    }

    @Transactional
    public Resultado gerar(String competencia, long autorUsuarioId) {
        Plano plano = planejar(competencia);
        LocalDate primeiroDia = plano.mes().atDay(1);
        String descricao = "Mensalidade " + Competencia.rotulo(plano.mes());
        Timestamp agora = Timestamp.from(relogio.instant());
        Map<MotivoIgnorada, Integer> ignoradas = new EnumMap<>(plano.ignoradas());
        int criadas = 0;
        List<Long> novos = new ArrayList<>();
        for (AGerar g : plano.gerar()) {
            List<Long> id = jdbc.sql("""
                    INSERT INTO lancamento (associado_id, tipo, competencia, descricao, valor, vencimento, estado,
                                            criado_em, atualizado_em)
                    VALUES (:associado, 'MENSALIDADE', :competencia, :descricao, :valor, :vencimento, 'EM_ABERTO',
                            :agora, :agora)
                    ON CONFLICT (associado_id, competencia) WHERE tipo = 'MENSALIDADE' AND estado <> 'CANCELADO'
                    DO NOTHING
                    RETURNING id
                    """)
                    .param("associado", g.associadoId())
                    .param("competencia", Date.valueOf(primeiroDia))
                    .param("descricao", descricao)
                    .param("valor", g.valor())
                    .param("vencimento", Date.valueOf(plano.vencimento()))
                    .param("agora", agora)
                    .query(Long.class).list();
            if (id.size() == 1) {
                criadas++;
                novos.add(g.associadoId());
                gravarItens(id.getFirst(), g.itens());
            } else {
                // Outra geração ao mesmo tempo chegou primeiro: este associado já tem a mensalidade.
                ignoradas.merge(MotivoIgnorada.JA_GERADA, 1, Integer::sum);
            }
        }
        int total = ignoradas.values().stream().mapToInt(Integer::intValue).sum();
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("competencia", plano.mes().toString());
        detalhe.put("regra", plano.regra().name());
        detalhe.put("criadas", criadas);
        ignoradas.forEach((m, q) -> detalhe.put(m.name(), q));
        auditoria.registrar("competencia", plano.mes().getYear() * 100L + plano.mes().getMonthValue(),
                "MENSALIDADES_GERADAS", autorUsuarioId, detalhe);
        if (plano.vencimento().isBefore(LocalDate.now(relogio))) {
            // Competência já vencida: os lançamentos nascem vencidos e valem na hora (S7, Q-7).
            novos.forEach(reavaliador::reavaliar);
        }
        return new Resultado(criadas, total, lista(ignoradas));
    }

    private Plano planejar(String competencia) {
        YearMonth mes = Competencia.lerParaGerar(competencia, LocalDate.now(relogio));
        Configuracao cfg = configuracao.atual();
        exigirConfiguracao(cfg);
        Regra regra = cfg.regraCobranca();
        // Usa primeiro, paga depois (PP-1): vence no dia configurado do mês seguinte.
        LocalDate vencimento = Competencia.vencimento(mes, cfg.diaVencimento());
        Set<Long> jaTem = jdbc.sql("""
                SELECT associado_id FROM lancamento
                WHERE tipo = 'MENSALIDADE' AND competencia = :competencia AND estado <> 'CANCELADO'
                """).param("competencia", Date.valueOf(mes.atDay(1))).query(Long.class).set();

        List<AGerar> gerar = new ArrayList<>();
        Map<MotivoIgnorada, Integer> ignoradas = new EnumMap<>(MotivoIgnorada.class);
        List<AssociadoParaCobranca> todos = boxes.todos().stream()
                .sorted(Comparator.comparingLong(AssociadoParaCobranca::id)).toList();
        List<CalculoPorDia.Feira> datas = regra.porDia() ? datasDoMes(mes, cfg) : List.of();
        Map<Long, List<Periodo>> periodos = regra.porDia() ? feiras.periodos() : Map.of();
        for (AssociadoParaCobranca a : todos) {
            if (a.suspenso()) {
                ignoradas.merge(MotivoIgnorada.SUSPENSO, 1, Integer::sum);
            } else if (jaTem.contains(a.id())) {
                ignoradas.merge(MotivoIgnorada.JA_GERADA, 1, Integer::sum);
            } else if (regra.porDia()) {
                if (isentoEmTodosOsBoxes(a)) {
                    // Associado isento continua isento na regra por dia (todos os boxes com valor zero).
                    ignoradas.merge(MotivoIgnorada.ISENTO, 1, Integer::sum);
                    continue;
                }
                List<Periodo> dele = periodos.getOrDefault(a.id(), List.of());
                var calculo = CalculoPorDia.calcular(datas, d -> dele.stream().anyMatch(p -> p.valeEm(d)));
                if (calculo.gera()) {
                    gerar.add(new AGerar(a.id(), calculo.valor(), calculo.itens()));
                } else {
                    ignoradas.merge(calculo.motivo().orElseThrow(), 1, Integer::sum);
                }
            } else {
                var calculo = CalculoMensalidade.calcular(
                        a.boxes().stream().map(BoxCobravel::valorIndividual).collect(Collectors.toList()),
                        cfg.valorPadraoBox());
                if (calculo.gera()) {
                    gerar.add(new AGerar(a.id(), calculo.valor(), itensDosBoxes(a, cfg.valorPadraoBox())));
                } else {
                    ignoradas.merge(calculo.motivo().orElseThrow(), 1, Integer::sum);
                }
            }
        }
        return new Plano(mes, vencimento, gerar, ignoradas, regra);
    }

    /** FI-S5: o valor de cada data é o do lugar (regra por dia e por lugar) ou o valor por feira geral. */
    private List<CalculoPorDia.Feira> datasDoMes(YearMonth mes, Configuracao cfg) {
        boolean porLugar = cfg.regraCobranca() == Regra.POR_DIA_E_LOCAL;
        return feiras.datas(mes).stream()
                .map(d -> new CalculoPorDia.Feira(d.data(), d.lugar(),
                        porLugar && d.valorDoLugar() != null ? d.valorDoLugar() : cfg.valorPorFeira(),
                        d.cancelada()))
                .toList();
    }

    private static boolean isentoEmTodosOsBoxes(AssociadoParaCobranca a) {
        return !a.boxes().isEmpty() && a.boxes().stream()
                .allMatch(b -> b.valorIndividual() != null && b.valorIndividual().signum() == 0);
    }

    /** Regra mensal por box: um item por box, com o valor próprio ou o padrão. */
    private static List<ItemDaConta> itensDosBoxes(AssociadoParaCobranca a, BigDecimal valorPadrao) {
        return a.boxes().stream().map(b -> {
            BigDecimal v = (b.valorIndividual() != null ? b.valorIndividual() : valorPadrao).setScale(2);
            return new ItemDaConta("Box " + b.numero() + ": " + ItemDaConta.dinheiro(v), v);
        }).toList();
    }

    private void gravarItens(long lancamentoId, List<ItemDaConta> itens) {
        for (int i = 0; i < itens.size(); i++) {
            ItemDaConta item = itens.get(i);
            jdbc.sql("""
                    INSERT INTO lancamento_item (lancamento_id, ordem, descricao, valor)
                    VALUES (:lancamento, :ordem, :descricao, :valor)
                    """)
                    .param("lancamento", lancamentoId)
                    .param("ordem", i + 1)
                    .param("descricao", item.descricao())
                    .param("valor", item.valor())
                    .update();
        }
    }

    /**
     * Q-3: sem valor e vencimento não se gera nada, em vez de inventar um valor. A regra por dia (FI-S5) pede o valor
     * por feira no lugar do valor padrão por box.
     */
    private static void exigirConfiguracao(Configuracao cfg) {
        List<String> faltando = new ArrayList<>();
        if (cfg.regraCobranca().porDia()) {
            if (cfg.valorPorFeira() == null) {
                faltando.add("valorPorFeira");
            }
        } else if (cfg.valorPadraoBox() == null) {
            faltando.add("valorPadraoBox");
        }
        if (cfg.diaVencimento() == null) {
            faltando.add("diaVencimento");
        }
        if (!faltando.isEmpty()) {
            String quais = faltando.stream().map(f -> switch (f) {
                case "valorPadraoBox" -> "o valor padrão por box";
                case "valorPorFeira" -> "o valor por feira";
                default -> "o dia de vencimento";
            }).collect(Collectors.joining(" e "));
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "CONFIGURACAO_INCOMPLETA",
                    "Antes de gerar, preencha " + quais + " na configuração de cobrança.",
                    Map.of("faltando", faltando));
        }
    }

    private static List<PorMotivo> lista(Map<MotivoIgnorada, Integer> mapa) {
        return mapa.entrySet().stream().filter(e -> e.getValue() > 0)
                .sorted(Map.Entry.comparingByKey())
                .map(e -> new PorMotivo(e.getKey(), e.getValue())).toList();
    }
}
