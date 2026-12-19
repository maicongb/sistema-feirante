package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico.BoxPublico;
import br.org.associacaofeirantes.associacao.api.ResumoFinanceiroDoAssociado;
import br.org.associacaofeirantes.cobranca.domain.Competencia;
import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.cobranca.domain.FormaPagamento;
import br.org.associacaofeirantes.cobranca.domain.PlanilhaCsv;
import br.org.associacaofeirantes.cobranca.domain.Vencimento;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import java.math.BigDecimal;
import java.sql.Date;
import java.text.Collator;
import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resumo financeiro do mês e planilha para o contador (F2-S7, US-50 e US-51, DF-13). Decisão do dono em 19/12/2026
 * (docs/plano-cobranca-pos-paga.md, seção 11): o lançamento pago conta no mês em que o dinheiro entrou (a data do
 * pagamento da baixa) e faz referência ao mês do serviço (a competência); o que ainda não foi pago, e o cancelado,
 * contam no mês do vencimento. Previsto = recebido + em aberto; cancelado fica à parte (C-2); vencido e a lista de
 * inadimplentes e suspensos são de hoje (C-3, C-4). Só leitura, menos a auditoria do download (C-9).
 */
@Service
public class ResumoDoMes {

    private static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2);

    /**
     * Seção 11 do plano da cobrança pós-paga (substitui a C-1): pago pela data do pagamento; em aberto e cancelado
     * pelo vencimento. Mensalidade e taxa seguem a mesma regra.
     */
    private static final String DO_MES = """
            ((estado = 'PAGO' AND pago_em >= :inicio AND pago_em < :fim)
             OR (estado <> 'PAGO' AND vencimento >= :inicio AND vencimento < :fim))
            """;

    private final JdbcClient jdbc;
    private final DadosDoAssociado associados;
    private final ResumoFinanceiroDoAssociado financeiro;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    ResumoDoMes(JdbcClient jdbc, DadosDoAssociado associados, ResumoFinanceiroDoAssociado financeiro,
            AuditoriaService auditoria, Clock relogio) {
        this.jdbc = jdbc;
        this.associados = associados;
        this.financeiro = financeiro;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    public record Total(long quantidade, BigDecimal total) {
    }

    public record PorForma(String forma, long quantidade, BigDecimal total) {
    }

    /** Situação de hoje, com o valor em aberto de todos os meses. Sem telefone. */
    public record EmAtencao(long id, String nome, String status, LocalDate inadimplenteDesde, BigDecimal emAberto) {
    }

    /** O recebido do mês por mês de referência: {@code referencia} "AAAA-MM" da mensalidade, nula nas taxas. */
    public record PorReferencia(String referencia, long quantidade, BigDecimal total) {
    }

    public record Resumo(String competencia, Total previsto, Total recebido, Total emAberto, Total vencido,
            Total cancelado, List<PorForma> recebidoPorForma, List<PorReferencia> recebidoPorReferencia,
            List<EmAtencao> inadimplentesESuspensos) {
    }

    public record Planilha(String nomeDoArquivo, byte[] conteudo, int linhas) {
    }

    // ----- Resumo (US-50) -----

    @Transactional(readOnly = true)
    public Resumo resumo(String competencia) {
        LocalDate hoje = LocalDate.now(relogio);
        YearMonth mes = Competencia.ler(competencia, hoje);
        Somador previsto = new Somador();
        Somador recebido = new Somador();
        Somador emAberto = new Somador();
        Somador vencido = new Somador();
        Somador cancelado = new Somador();
        Map<FormaPagamento, Somador> porForma = new EnumMap<>(FormaPagamento.class);
        for (FormaPagamento f : FormaPagamento.values()) {
            porForma.put(f, new Somador());
        }
        jdbc.sql("""
                SELECT estado, forma_pagamento, (estado = 'EM_ABERTO' AND vencimento < :hoje) AS vencido,
                       count(*) AS quantidade, sum(valor) AS total
                FROM lancamento
                """ + " WHERE " + DO_MES + " GROUP BY 1, 2, 3")
                .param("hoje", Date.valueOf(hoje)).param("inicio", Date.valueOf(mes.atDay(1)))
                .param("fim", Date.valueOf(mes.plusMonths(1).atDay(1)))
                .query((rs, n) -> {
                    EstadoLancamento estado = EstadoLancamento.valueOf(rs.getString("estado"));
                    long quantidade = rs.getLong("quantidade");
                    BigDecimal total = rs.getBigDecimal("total");
                    switch (estado) {
                        case PAGO -> {
                            previsto.somar(quantidade, total);
                            recebido.somar(quantidade, total);
                            porForma.get(FormaPagamento.valueOf(rs.getString("forma_pagamento")))
                                    .somar(quantidade, total);
                        }
                        case EM_ABERTO -> {
                            previsto.somar(quantidade, total);
                            emAberto.somar(quantidade, total);
                            if (rs.getBoolean("vencido")) {
                                vencido.somar(quantidade, total);
                            }
                        }
                        case CANCELADO -> cancelado.somar(quantidade, total);
                    }
                    return null;
                }).list();
        List<PorForma> formas = new ArrayList<>();
        porForma.forEach((f, s) -> formas.add(new PorForma(f.name(), s.quantidade, s.total)));
        return new Resumo(mes.toString(), previsto.total(), recebido.total(), emAberto.total(), vencido.total(),
                cancelado.total(), formas, porReferencia(mes), emAtencao());
    }

    /** Mensalidades do mês de serviço mais novo para o mais antigo; as taxas por último. */
    private List<PorReferencia> porReferencia(YearMonth mes) {
        return jdbc.sql("""
                SELECT competencia, count(*) AS quantidade, sum(valor) AS total
                FROM lancamento
                WHERE estado = 'PAGO' AND pago_em >= :inicio AND pago_em < :fim
                GROUP BY competencia
                ORDER BY competencia DESC NULLS LAST
                """)
                .param("inicio", Date.valueOf(mes.atDay(1))).param("fim", Date.valueOf(mes.plusMonths(1).atDay(1)))
                .query((rs, n) -> {
                    Date comp = rs.getDate("competencia");
                    return new PorReferencia(comp == null ? null : YearMonth.from(comp.toLocalDate()).toString(),
                            rs.getLong("quantidade"), rs.getBigDecimal("total").setScale(2));
                }).list();
    }

    private List<EmAtencao> emAtencao() {
        List<DadosDoAssociado.Resumo> lista = associados.inadimplentesESuspensos();
        Map<Long, ResumoFinanceiroDoAssociado.Resumo> valores = financeiro.resumos(
                lista.stream().map(DadosDoAssociado.Resumo::id).toList());
        Collator collator = Collator.getInstance(Locale.forLanguageTag("pt-BR"));
        return lista.stream()
                .sorted(Comparator.comparing(DadosDoAssociado.Resumo::nome, collator)
                        .thenComparingLong(DadosDoAssociado.Resumo::id))
                .map(a -> new EmAtencao(a.id(), a.nome(), a.status(), a.inadimplenteDesde(),
                        valores.getOrDefault(a.id(), ResumoFinanceiroDoAssociado.Resumo.ZERO).emAberto()))
                .toList();
    }

    // ----- Planilha (US-51) -----

    /** Monta o CSV do mês e registra quem baixou, o mês e quantas linhas (C-9). */
    @Transactional
    public Planilha planilha(String competencia, long autorUsuarioId) {
        LocalDate hoje = LocalDate.now(relogio);
        YearMonth mes = Competencia.ler(competencia, hoje);
        record Bruta(long id, long associadoId, String tipo, LocalDate competencia, String descricao,
                BigDecimal valor, LocalDate vencimento, EstadoLancamento estado, LocalDate pagoEm, String forma) {
        }
        List<Bruta> brutas = jdbc.sql("""
                SELECT id, associado_id, tipo, competencia, descricao, valor, vencimento, estado, pago_em,
                       forma_pagamento
                FROM lancamento
                """ + " WHERE " + DO_MES)
                .param("inicio", Date.valueOf(mes.atDay(1))).param("fim", Date.valueOf(mes.plusMonths(1).atDay(1)))
                .query((rs, n) -> {
                    Date comp = rs.getDate("competencia");
                    Date pago = rs.getDate("pago_em");
                    return new Bruta(rs.getLong("id"), rs.getLong("associado_id"), rs.getString("tipo"),
                            comp == null ? null : comp.toLocalDate(), rs.getString("descricao"),
                            rs.getBigDecimal("valor"), rs.getDate("vencimento").toLocalDate(),
                            EstadoLancamento.valueOf(rs.getString("estado")),
                            pago == null ? null : pago.toLocalDate(), rs.getString("forma_pagamento"));
                }).list();
        List<Long> ids = brutas.stream().map(Bruta::associadoId).distinct().toList();
        Map<Long, String> nomes = ids.isEmpty() ? Map.of() : associados.nomes(ids);
        Map<Long, List<BoxPublico>> boxes = ids.isEmpty() ? Map.of() : associados.boxesComSetor(ids);
        List<PlanilhaCsv.Linha> linhas = new ArrayList<>();
        for (Bruta b : brutas) {
            linhas.add(new PlanilhaCsv.Linha(b.id(), nomes.get(b.associadoId()),
                    boxes.getOrDefault(b.associadoId(), List.of()).stream().map(BoxPublico::numero).toList(),
                    b.tipo(), b.descricao(), b.competencia(), b.vencimento(), b.valor(), b.estado(),
                    Vencimento.vencido(b.estado(), b.vencimento(), hoje), b.pagoEm(),
                    b.forma() == null ? null : FormaPagamento.valueOf(b.forma())));
        }
        byte[] conteudo = PlanilhaCsv.gerar(linhas);
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("competencia", mes.toString());
        detalhe.put("linhas", linhas.size());
        auditoria.registrar("planilha_cobranca", mes.getYear() * 100L + mes.getMonthValue(), "PLANILHA_BAIXADA",
                autorUsuarioId, detalhe);
        return new Planilha(PlanilhaCsv.nomeDoArquivo(mes), conteudo, linhas.size());
    }

    private static final class Somador {
        private long quantidade;
        private BigDecimal total = ZERO;

        void somar(long q, BigDecimal valor) {
            quantidade += q;
            total = total.add(valor);
        }

        Total total() {
            return new Total(quantidade, total.setScale(2));
        }
    }
}
