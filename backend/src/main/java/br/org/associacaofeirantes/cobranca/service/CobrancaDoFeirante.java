package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.ConfiguracaoDaAssociacao;
import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.ResumoFinanceiroDoAssociado;
import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.cobranca.domain.ItemDaConta;
import br.org.associacaofeirantes.cobranca.domain.MensagemDePagamento;
import br.org.associacaofeirantes.cobranca.domain.SituacaoDeInadimplencia;
import br.org.associacaofeirantes.cobranca.domain.Vencimento;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.ChavePix;
import br.org.associacaofeirantes.shared.util.PixCopiaECola;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A cobrança vista pelo próprio feirante (US-17 a US-19): situação, lançamentos, chave Pix e "informar pagamento".
 * Informar só marca o lançamento: quem dá a baixa é a Diretoria (RN-MEN-07), e a marca não reavalia nada (Q-2).
 * Desde a F2-S8, cada lançamento em aberto traz o Pix Copia e Cola com o valor dele, quando a configuração permite; o
 * código é montado a cada leitura e copiar não muda nada aqui (US-48).
 */
@Service
public class CobrancaDoFeirante {

    static final int LIMITE_LANCAMENTOS = 100;

    private final JdbcClient jdbc;
    private final DadosDoAssociado associados;
    private final ConfiguracaoDaAssociacao configuracao;
    private final ResumoFinanceiroDoAssociado financeiro;
    private final Clock relogio;
    private final ItensDosLancamentos itensDaConta;

    CobrancaDoFeirante(JdbcClient jdbc, DadosDoAssociado associados, ConfiguracaoDaAssociacao configuracao,
            ResumoFinanceiroDoAssociado financeiro, Clock relogio, ItensDosLancamentos itensDaConta) {
        this.itensDaConta = itensDaConta;
        this.jdbc = jdbc;
        this.associados = associados;
        this.configuracao = configuracao;
        this.financeiro = financeiro;
        this.relogio = relogio;
    }

    public record Situacao(String status, LocalDate inadimplenteDesde, Integer diasToleranciaRestantes,
            boolean visivelNaVitrine, BigDecimal totalEmAberto, BigDecimal totalVencido) {
    }

    public record Lancamento(long id, String tipo, String competencia, String descricao, BigDecimal valor,
            LocalDate vencimento, String estado, boolean vencido, LocalDate pagoEm, String forma,
            Instant pagamentoInformadoEm, String mensagemSugerida, UUID comprovanteId, String pixCopiaECola,
            List<ItemDaConta> itens) {
    }

    public record Pagamento(String chavePix, String whatsappAssociacao) {
    }

    public record Informado(Instant informadoEm, String whatsappAssociacao, String mensagemSugerida) {
    }

    private record Linha(long id, String tipo, LocalDate competencia, String descricao, BigDecimal valor,
            LocalDate vencimento, String estado, LocalDate pagoEm, String forma, Instant informadoEm,
            UUID comprovanteId) {
    }

    private static final String COLUNAS = """
            id, tipo, competencia, descricao, valor, vencimento, estado, pago_em, forma_pagamento,
            pagamento_informado_em, comprovante_arquivo_id
            """;

    /** Leitura pura: o estado vem do que está gravado, não é recalculado aqui. */
    @Transactional(readOnly = true)
    public Situacao situacao(long associadoId) {
        var associado = associados.resumo(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Cadastro não encontrado."));
        var resumo = financeiro.resumos(List.of(associadoId))
                .getOrDefault(associadoId, ResumoFinanceiroDoAssociado.Resumo.ZERO);
        Integer dias = "inadimplente".equals(associado.status())
                ? SituacaoDeInadimplencia.diasRestantes(associado.inadimplenteDesde(),
                        configuracao.atual().toleranciaDias(), LocalDate.now(relogio))
                : null;
        return new Situacao(associado.status(), associado.inadimplenteDesde(), dias, associado.visivelNaVitrine(),
                resumo.emAberto(), resumo.vencido());
    }

    /** Em aberto (todos) e pagos ou cancelados dos últimos 12 meses, no máximo 100; em aberto primeiro. */
    @Transactional(readOnly = true)
    public List<Lancamento> lancamentos(long associadoId) {
        LocalDate hoje = LocalDate.now(relogio);
        LocalDate corte = YearMonth.from(hoje).minusMonths(12).atDay(1);
        List<Linha> linhas = jdbc.sql("SELECT " + COLUNAS + """
                FROM lancamento
                WHERE associado_id = :associado AND (estado = 'EM_ABERTO' OR vencimento >= :corte)
                ORDER BY (estado <> 'EM_ABERTO'),
                         CASE WHEN estado = 'EM_ABERTO' THEN vencimento END ASC NULLS LAST,
                         vencimento DESC, id
                LIMIT :limite
                """).param("associado", associadoId).param("corte", Date.valueOf(corte))
                .param("limite", LIMITE_LANCAMENTOS).query((rs, n) -> linha(rs)).list();
        var associado = associados.resumo(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Cadastro não encontrado."));
        List<String> boxes = associados.boxes(associadoId);
        Optional<DadosDoPix> pix = dadosDoPix();
        Map<Long, List<ItemDaConta>> contas = itensDaConta.de(linhas.stream().map(Linha::id).toList());
        return linhas.stream().map(l -> visao(l, associado.nome(), boxes, hoje, pix,
                contas.getOrDefault(l.id(), List.of()))).toList();
    }

    /** Chave reconhecida, nome do recebedor e cidade; vazio se falta algum (pronto 2 da F2-S8). */
    private record DadosDoPix(String chave, String nomeRecebedor, String cidade) {
    }

    private Optional<DadosDoPix> dadosDoPix() {
        var cfg = configuracao.atual();
        if (cfg.pixNomeRecebedor() == null || cfg.pixCidade() == null) {
            return Optional.empty();
        }
        return ChavePix.reconhecer(cfg.chavePix())
                .map(chave -> new DadosDoPix(chave.valor(), cfg.pixNomeRecebedor(), cfg.pixCidade()));
    }

    @Transactional(readOnly = true)
    public Pagamento pagamento() {
        var cfg = configuracao.atual();
        return new Pagamento(cfg.chavePix(), cfg.whatsappAssociacao());
    }

    /** Idempotente: repetir devolve a data do primeiro informe. Lançamento de outro associado é 404. */
    @Transactional
    public Informado informarPagamento(long associadoId, long lancamentoId) {
        Linha l = jdbc.sql("SELECT " + COLUNAS + " FROM lancamento WHERE id = :id AND associado_id = :associado FOR UPDATE")
                .param("id", lancamentoId).param("associado", associadoId).query((rs, n) -> linha(rs)).optional()
                .orElseThrow(() -> NegocioException.naoEncontrado("Lançamento não encontrado."));
        if (l.estado().equals(EstadoLancamento.PAGO.name())) {
            throw new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_JA_PAGO",
                    "Esta cobrança já foi paga. Não precisa informar.");
        }
        if (!l.estado().equals(EstadoLancamento.EM_ABERTO.name())) {
            throw new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_ESTADO_INCOMPATIVEL",
                    "Esta cobrança foi cancelada. Não precisa informar.");
        }
        Instant informadoEm = l.informadoEm();
        if (informadoEm == null) {
            informadoEm = relogio.instant();
            jdbc.sql("UPDATE lancamento SET pagamento_informado_em = :agora, atualizado_em = :agora WHERE id = :id")
                    .param("agora", Timestamp.from(informadoEm)).param("id", lancamentoId).update();
        }
        var associado = associados.resumo(associadoId).orElseThrow();
        String mensagem = MensagemDePagamento.para(associado.nome(), associados.boxes(associadoId), l.descricao(),
                l.vencimento(), l.valor());
        return new Informado(informadoEm, configuracao.atual().whatsappAssociacao(), mensagem);
    }

    private static Lancamento visao(Linha l, String nome, List<String> boxes, LocalDate hoje,
            Optional<DadosDoPix> pix, List<ItemDaConta> conta) {
        boolean aberto = l.estado().equals(EstadoLancamento.EM_ABERTO.name());
        boolean vencido = Vencimento.vencido(EstadoLancamento.valueOf(l.estado()), l.vencimento(), hoje);
        String mensagem = aberto ? MensagemDePagamento.para(nome, boxes, l.descricao(), l.vencimento(), l.valor())
                : null;
        return new Lancamento(l.id(), l.tipo(), l.competencia() == null ? null : YearMonth.from(l.competencia()).toString(),
                l.descricao(), l.valor(), l.vencimento(), l.estado(), vencido, l.pagoEm(), l.forma(),
                l.informadoEm(), mensagem, l.comprovanteId(),
                aberto ? pix.map(p -> PixCopiaECola.gerar(p.chave(), p.nomeRecebedor(), p.cidade(), l.valor(),
                        "LANC" + l.id())).orElse(null) : null, conta);
    }

    private static Linha linha(java.sql.ResultSet rs) throws java.sql.SQLException {
        Date competencia = rs.getDate("competencia");
        Date pago = rs.getDate("pago_em");
        Timestamp informado = rs.getTimestamp("pagamento_informado_em");
        return new Linha(rs.getLong("id"), rs.getString("tipo"),
                competencia == null ? null : competencia.toLocalDate(), rs.getString("descricao"),
                rs.getBigDecimal("valor"), rs.getDate("vencimento").toLocalDate(), rs.getString("estado"),
                pago == null ? null : pago.toLocalDate(), rs.getString("forma_pagamento"),
                informado == null ? null : informado.toInstant(),
                rs.getObject("comprovante_arquivo_id", UUID.class));
    }
}
