package br.org.associacaofeirantes.cobranca.service;

import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.ReavaliadorDeInadimplencia;
import br.org.associacaofeirantes.cobranca.domain.EstadoLancamento;
import br.org.associacaofeirantes.cobranca.domain.FormaPagamento;
import br.org.associacaofeirantes.cobranca.domain.ItemDaConta;
import br.org.associacaofeirantes.cobranca.domain.Vencimento;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Pagina;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Lançamentos: taxa avulsa, listagem, baixa, estorno e cancelamento (US-14 e US-15). Cada operação sobre um
 * lançamento bloqueia a linha e confere o estado na mesma transação; repetir uma operação já feita dá 409.
 * Baixa, estorno, cancelamento e taxa avulsa reavaliam a inadimplência do associado na mesma transação (S7).
 */
@Service
public class LancamentoService {

    public static final int TAMANHO_MAXIMO_PAGINA = 50;

    private final JdbcClient jdbc;
    private final DadosDoAssociado associados;
    private final ReavaliadorDeInadimplencia reavaliador;
    private final AuditoriaService auditoria;
    private final Clock relogio;
    private final ItensDosLancamentos itensDaConta;

    LancamentoService(JdbcClient jdbc, DadosDoAssociado associados, ReavaliadorDeInadimplencia reavaliador,
            AuditoriaService auditoria, Clock relogio, ItensDosLancamentos itensDaConta) {
        this.itensDaConta = itensDaConta;
        this.jdbc = jdbc;
        this.associados = associados;
        this.reavaliador = reavaliador;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    /** Filtro de estado da listagem. {@code VENCIDO} é o calculado (em aberto com vencimento antes de hoje). */
    public enum FiltroEstado {
        EM_ABERTO, VENCIDO, PAGO, CANCELADO
    }

    public record Lancamento(long id, long associadoId, String associadoNome, String tipo, String competencia,
            String descricao, BigDecimal valor, LocalDate vencimento, String estado, boolean vencido,
            LocalDate pagoEm, String forma, String observacao, Long baixaUsuarioId, Instant criadoEm,
            Instant pagamentoInformadoEm, UUID comprovanteId, List<ItemDaConta> itens) {
    }

    private record Linha(long id, long associadoId, String tipo, LocalDate competencia, String descricao,
            BigDecimal valor, LocalDate vencimento, String estado, LocalDate pagoEm, String forma,
            String observacao, Long baixaUsuarioId, Instant criadoEm, Instant pagamentoInformadoEm,
            UUID comprovanteId) {
    }

    private static final String COLUNAS = """
            id, associado_id, tipo, competencia, descricao, valor, vencimento, estado, pago_em, forma_pagamento,
            observacao, baixa_usuario_id, criado_em, pagamento_informado_em, comprovante_arquivo_id
            """;

    // ----- Taxa avulsa (US-14) -----

    @Transactional
    public Lancamento criarAvulsa(long associadoId, String descricao, BigDecimal valor, LocalDate vencimento,
            long autorUsuarioId) {
        if (associados.resumo(associadoId).isEmpty()) {
            throw NegocioException.naoEncontrado("Associado não encontrado.");
        }
        Timestamp agora = Timestamp.from(relogio.instant());
        Long id = jdbc.sql("""
                INSERT INTO lancamento (associado_id, tipo, descricao, valor, vencimento, estado, criado_em,
                                        atualizado_em)
                VALUES (:associado, 'TAXA', :descricao, :valor, :vencimento, 'EM_ABERTO', :agora, :agora)
                RETURNING id
                """)
                .param("associado", associadoId).param("descricao", descricao.trim())
                .param("valor", valor.setScale(2)).param("vencimento", Date.valueOf(vencimento))
                .param("agora", agora).query(Long.class).single();
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("tipo", "TAXA");
        detalhe.put("valor", valor.setScale(2).toPlainString());
        detalhe.put("vencimento", vencimento.toString());
        auditoria.registrar("lancamento", id, "LANCAMENTO_CRIADO", autorUsuarioId, detalhe);
        reavaliador.reavaliar(associadoId);
        return visao(carregar(id));
    }

    // ----- Listagem -----

    @Transactional(readOnly = true)
    public Pagina<Lancamento> listar(Long associadoId, FiltroEstado estado, String competencia,
            boolean pagamentoInformado, int pagina, int tamanho) {
        int tam = Math.min(Math.max(tamanho, 1), TAMANHO_MAXIMO_PAGINA);
        int pg = Math.max(pagina, 0);
        LocalDate hoje = LocalDate.now(relogio);
        StringBuilder onde = new StringBuilder(" WHERE 1 = 1");
        Map<String, Object> params = new LinkedHashMap<>();
        if (associadoId != null) {
            onde.append(" AND associado_id = :associado");
            params.put("associado", associadoId);
        }
        if (competencia != null && !competencia.isBlank()) {
            YearMonth mes;
            try {
                mes = YearMonth.parse(competencia.trim());
            } catch (java.time.format.DateTimeParseException e) {
                throw NegocioException.campoInvalido("competencia", "Escolha o mês no formato AAAA-MM.");
            }
            onde.append(" AND tipo = 'MENSALIDADE' AND competencia = :competencia");
            params.put("competencia", Date.valueOf(mes.atDay(1)));
        }
        if (estado == FiltroEstado.VENCIDO) {
            onde.append(" AND estado = 'EM_ABERTO' AND vencimento < :hoje");
            params.put("hoje", Date.valueOf(hoje));
        } else if (estado != null) {
            onde.append(" AND estado = :estado");
            params.put("estado", estado.name());
        }
        if (pagamentoInformado) {
            onde.append(" AND estado = 'EM_ABERTO' AND pagamento_informado_em IS NOT NULL");
        }
        var contagem = jdbc.sql("SELECT count(*) FROM lancamento" + onde);
        params.forEach(contagem::param);
        long total = contagem.query(Long.class).single();

        var consulta = jdbc.sql("SELECT " + COLUNAS + " FROM lancamento" + onde
                + (pagamentoInformado ? " ORDER BY pagamento_informado_em, id" : " ORDER BY vencimento, id")
                + " LIMIT :limite OFFSET :deslocamento");
        params.forEach(consulta::param);
        List<Linha> linhas = consulta.param("limite", tam).param("deslocamento", (long) pg * tam)
                .query((rs, n) -> linha(rs)).list();
        Map<Long, String> nomes = associados.nomes(linhas.stream().map(Linha::associadoId).distinct().toList());
        Map<Long, List<ItemDaConta>> contas = itensDaConta.de(linhas.stream().map(Linha::id).toList());
        List<Lancamento> itens = new ArrayList<>();
        for (Linha l : linhas) {
            itens.add(visao(l, nomes.get(l.associadoId()), hoje, contas.getOrDefault(l.id(), List.of())));
        }
        return new Pagina<>(itens, pg, tam, total);
    }

    /** Mensalidade paga de uma competência, para a Diretoria acertar com o feirante (DI-3 da FI-S5). */
    public record Paga(long lancamentoId, long associadoId, String associadoNome, BigDecimal valor) {
    }

    /** Mensalidades já geradas de uma competência: quantas em aberto e quais pagas (DI-3 da FI-S5). */
    public record MensalidadesDaCompetencia(String competencia, int emAberto, List<Paga> pagas) {
    }

    /**
     * Para avisar a Diretoria ao cancelar uma data de feira depois de gerar o mês: as em aberto ela cancela e gera de
     * novo; as pagas ela acerta com o feirante.
     */
    @Transactional(readOnly = true)
    public MensalidadesDaCompetencia daCompetencia(String competencia) {
        YearMonth mes;
        try {
            mes = YearMonth.parse(competencia == null ? "" : competencia.trim());
        } catch (java.time.format.DateTimeParseException e) {
            throw NegocioException.campoInvalido("competencia", "Escolha o mês no formato AAAA-MM.");
        }
        Date primeiroDia = Date.valueOf(mes.atDay(1));
        int emAberto = jdbc.sql("""
                SELECT count(*) FROM lancamento
                WHERE tipo = 'MENSALIDADE' AND competencia = :competencia AND estado = 'EM_ABERTO'
                """).param("competencia", primeiroDia).query(Integer.class).single();
        record PagaNoBanco(long id, long associadoId, BigDecimal valor) {
        }
        List<PagaNoBanco> pagas = jdbc.sql("""
                SELECT id, associado_id, valor FROM lancamento
                WHERE tipo = 'MENSALIDADE' AND competencia = :competencia AND estado = 'PAGO'
                ORDER BY id
                """).param("competencia", primeiroDia)
                .query((rs, n) -> new PagaNoBanco(rs.getLong("id"), rs.getLong("associado_id"), rs.getBigDecimal("valor")))
                .list();
        Map<Long, String> nomes = associados.nomes(pagas.stream().map(PagaNoBanco::associadoId).distinct().toList());
        return new MensalidadesDaCompetencia(mes.toString(), emAberto, pagas.stream()
                .map(p -> new Paga(p.id(), p.associadoId(), nomes.get(p.associadoId()), p.valor())).toList());
    }

    // ----- Baixa, estorno e cancelamento (US-15) -----

    @Transactional
    public Lancamento darBaixa(long id, LocalDate dataPagamento, FormaPagamento forma, String observacao,
            long autorUsuarioId) {
        Linha l = bloquear(id);
        if (l.estado().equals(EstadoLancamento.PAGO.name())) {
            throw new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_JA_PAGO", "Este lançamento já recebeu baixa.");
        }
        if (!l.estado().equals(EstadoLancamento.EM_ABERTO.name())) {
            throw incompativel("Este lançamento foi cancelado e não pode receber baixa.");
        }
        if (dataPagamento.isAfter(LocalDate.now(relogio))) {
            throw NegocioException.campoInvalido("dataPagamento", "A data do pagamento não pode ser no futuro.");
        }
        String obs = observacao == null || observacao.isBlank() ? null : observacao.trim();
        jdbc.sql("""
                UPDATE lancamento
                SET estado = 'PAGO', pago_em = :data, forma_pagamento = :forma, observacao = :obs,
                    baixa_usuario_id = :autor, atualizado_em = :agora,
                    comprovante_apagar_em = CASE WHEN comprovante_arquivo_id IS NULL THEN NULL ELSE CAST(:apagar AS timestamptz) END
                WHERE id = :id
                """)
                .param("data", Date.valueOf(dataPagamento)).param("forma", forma.name()).param("obs", obs)
                .param("autor", autorUsuarioId).param("agora", Timestamp.from(relogio.instant()))
                .param("apagar", apagarComprovanteEm()).param("id", id).update();
        // A observação é texto livre e fica só no lançamento; a auditoria guarda valor, data e forma.
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("valor", l.valor().toPlainString());
        detalhe.put("pagoEm", dataPagamento.toString());
        detalhe.put("forma", forma.name());
        auditoria.registrar("lancamento", id, "BAIXA_REGISTRADA", autorUsuarioId, detalhe);
        reavaliador.reavaliar(l.associadoId());
        return visao(carregar(id));
    }

    /** Volta a em aberto e limpa a baixa; o que foi estornado fica na auditoria. */
    @Transactional
    public Lancamento estornar(long id, String motivo, long autorUsuarioId) {
        Linha l = bloquear(id);
        if (!l.estado().equals(EstadoLancamento.PAGO.name())) {
            throw incompativel("Só é possível estornar um lançamento pago.");
        }
        jdbc.sql("""
                UPDATE lancamento
                SET estado = 'EM_ABERTO', pago_em = NULL, forma_pagamento = NULL, observacao = NULL,
                    baixa_usuario_id = NULL, pagamento_informado_em = NULL, atualizado_em = :agora,
                    comprovante_apagar_em = NULL
                WHERE id = :id
                """).param("agora", Timestamp.from(relogio.instant())).param("id", id).update();
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("valor", l.valor().toPlainString());
        detalhe.put("pagoEm", l.pagoEm().toString());
        detalhe.put("forma", l.forma());
        detalhe.put("baixaUsuarioId", l.baixaUsuarioId());
        detalhe.put("motivo", limpar(motivo));
        auditoria.registrar("lancamento", id, "BAIXA_ESTORNADA", autorUsuarioId, detalhe);
        reavaliador.reavaliar(l.associadoId());
        return visao(carregar(id));
    }

    @Transactional
    public Lancamento cancelar(long id, String motivo, long autorUsuarioId) {
        Linha l = bloquear(id);
        if (l.estado().equals(EstadoLancamento.PAGO.name())) {
            throw incompativel("Este lançamento está pago. Estorne a baixa antes de cancelar.");
        }
        if (l.estado().equals(EstadoLancamento.CANCELADO.name())) {
            throw incompativel("Este lançamento já está cancelado.");
        }
        jdbc.sql("""
                UPDATE lancamento
                SET estado = 'CANCELADO', atualizado_em = :agora,
                    comprovante_apagar_em = CASE WHEN comprovante_arquivo_id IS NULL THEN NULL ELSE CAST(:apagar AS timestamptz) END
                WHERE id = :id
                """).param("agora", Timestamp.from(relogio.instant())).param("apagar", apagarComprovanteEm())
                .param("id", id).update();
        Map<String, Object> detalhe = new LinkedHashMap<>();
        detalhe.put("valor", l.valor().toPlainString());
        detalhe.put("motivo", limpar(motivo));
        auditoria.registrar("lancamento", id, "LANCAMENTO_CANCELADO", autorUsuarioId, detalhe);
        reavaliador.reavaliar(l.associadoId());
        return visao(carregar(id));
    }

    // ----- Apoio -----

    /** F2-S4 (RN-ARQ-06): o comprovante fica 90 dias depois da baixa ou do cancelamento. */
    private Timestamp apagarComprovanteEm() {
        return Timestamp.from(relogio.instant().plus(Comprovantes.RETENCAO));
    }

    private Linha bloquear(long id) {
        return jdbc.sql("SELECT " + COLUNAS + " FROM lancamento WHERE id = :id FOR UPDATE").param("id", id)
                .query((rs, n) -> linha(rs)).optional()
                .orElseThrow(() -> NegocioException.naoEncontrado("Lançamento não encontrado."));
    }

    private Linha carregar(long id) {
        return jdbc.sql("SELECT " + COLUNAS + " FROM lancamento WHERE id = :id").param("id", id)
                .query((rs, n) -> linha(rs)).single();
    }

    private Lancamento visao(Linha l) {
        String nome = associados.nomes(List.of(l.associadoId())).get(l.associadoId());
        return visao(l, nome, LocalDate.now(relogio), itensDaConta.de(l.id()));
    }

    private static Lancamento visao(Linha l, String nome, LocalDate hoje, List<ItemDaConta> conta) {
        boolean vencido = Vencimento.vencido(EstadoLancamento.valueOf(l.estado()), l.vencimento(), hoje);
        return new Lancamento(l.id(), l.associadoId(), nome, l.tipo(),
                l.competencia() == null ? null : YearMonth.from(l.competencia()).toString(), l.descricao(),
                l.valor(), l.vencimento(), l.estado(), vencido, l.pagoEm(), l.forma(), l.observacao(),
                l.baixaUsuarioId(), l.criadoEm(), l.pagamentoInformadoEm(), l.comprovanteId(), conta);
    }

    private static Linha linha(java.sql.ResultSet rs) throws java.sql.SQLException {
        Date competencia = rs.getDate("competencia");
        Date pago = rs.getDate("pago_em");
        return new Linha(rs.getLong("id"), rs.getLong("associado_id"), rs.getString("tipo"),
                competencia == null ? null : competencia.toLocalDate(), rs.getString("descricao"),
                rs.getBigDecimal("valor"), rs.getDate("vencimento").toLocalDate(), rs.getString("estado"),
                pago == null ? null : pago.toLocalDate(), rs.getString("forma_pagamento"),
                rs.getString("observacao"), rs.getObject("baixa_usuario_id", Long.class),
                rs.getTimestamp("criado_em").toInstant(),
                rs.getTimestamp("pagamento_informado_em") == null ? null
                        : rs.getTimestamp("pagamento_informado_em").toInstant(),
                rs.getObject("comprovante_arquivo_id", UUID.class));
    }

    private static String limpar(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    private static NegocioException incompativel(String mensagem) {
        return new NegocioException(HttpStatus.CONFLICT, "LANCAMENTO_ESTADO_INCOMPATIVEL", mensagem);
    }
}
