package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import br.org.associacaofeirantes.reserva.domain.AcaoDoFeirante;
import br.org.associacaofeirantes.reserva.domain.EstadoReserva;
import br.org.associacaofeirantes.reserva.domain.MensagemDeReserva;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reservas da banca do feirante (US-32 e US-34). O associado vem sempre do token: reserva de outra banca responde
 * 404 como se não existisse. Repetir uma ação já aplicada devolve a reserva sem mudar nada (Arquitetura 3.4).
 */
@Service
public class ReservaFeiranteService {

    private final BancaParaReserva bancas;
    private final JdbcClient jdbc;
    private final Clock relogio;

    ReservaFeiranteService(BancaParaReserva bancas, JdbcClient jdbc, Clock relogio) {
        this.bancas = bancas;
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    public record Item(String nome, String quantidade) {
    }

    /** Telefone e nome ficam nulos depois da anonimização (S5). */
    public record Reserva(long id, String codigo, String estado, LocalDate diaFeira, String retiradaHorario,
            String clienteNome, String clienteTelefone, String observacao, List<Item> itens, Instant criadoEm,
            Instant fechamentoEm, String mensagemSugerida) {
    }

    @Transactional(readOnly = true)
    public List<Reserva> listar(long associadoId, String estado, LocalDate diaFeira) {
        var banca = bancas.doAssociado(associadoId);
        if (banca.isEmpty()) {
            return List.of();
        }
        String filtroEstado = estado == null || estado.isBlank() ? null : estadoValido(estado).name();
        List<Linha> linhas = jdbc.sql("""
                SELECT id, codigo, estado, dia_feira, retirada_horario, cliente_nome, cliente_telefone, observacao,
                       criado_em, fechamento_em
                FROM reserva
                WHERE banca_id = :banca
                  AND (CAST(:estado AS varchar) IS NULL OR estado = :estado)
                  AND (CAST(:dia AS date) IS NULL OR dia_feira = :dia)
                ORDER BY dia_feira, retirada_horario, id
                """)
                .param("banca", banca.get().id()).param("estado", filtroEstado).param("dia", diaFeira)
                .query(ReservaFeiranteService::linha).list();
        Map<Long, List<Item>> itens = itensDe(linhas.stream().map(Linha::id).toList());
        return linhas.stream().map(l -> montar(l, itens.getOrDefault(l.id(), List.of()), banca.get().nome()))
                .toList();
    }

    @Transactional(readOnly = true)
    public Reserva detalhe(long associadoId, long id) {
        var banca = bancas.doAssociado(associadoId).orElseThrow(ReservaFeiranteService::naoEncontrada);
        return montarDe(id, banca.id(), banca.nome(), false);
    }

    @Transactional
    public Reserva responder(long associadoId, long id, AcaoDoFeirante acao) {
        var banca = bancas.doAssociado(associadoId).orElseThrow(ReservaFeiranteService::naoEncontrada);
        // A linha fica bloqueada: duas respostas ao mesmo tempo não se atropelam.
        var atual = jdbc.sql("SELECT estado, fechamento_em FROM reserva WHERE id = :id AND banca_id = :banca FOR UPDATE")
                .param("id", id).param("banca", banca.id())
                .query((rs, i) -> new Object[] {EstadoReserva.valueOf(rs.getString("estado")),
                        rs.getTimestamp("fechamento_em").toInstant()})
                .optional().orElseThrow(ReservaFeiranteService::naoEncontrada);
        EstadoReserva estado = (EstadoReserva) atual[0];
        Instant fechamento = (Instant) atual[1];
        Instant agora = relogio.instant();

        if (estado == acao.destino()) {
            return montarDe(id, banca.id(), banca.nome(), false);
        }
        if (estado != acao.origem()) {
            throw incompativel(estado, acao);
        }
        if (!fechamento.isAfter(agora)) {
            // Defesa na consulta: vencida é tratada como expirada ou encerrada mesmo antes da rotina rodar (S5, Q-3).
            throw acao.origem() == EstadoReserva.PENDENTE ? expirada() : encerrada();
        }
        jdbc.sql("""
                UPDATE reserva SET estado = :novo, atualizado_em = :agora,
                       respondido_em = CASE WHEN :responde THEN :agora ELSE respondido_em END
                WHERE id = :id
                """)
                .param("novo", acao.destino().name()).param("agora", Timestamp.from(agora))
                .param("responde", acao != AcaoDoFeirante.CONCLUIR).param("id", id).update();
        return montarDe(id, banca.id(), banca.nome(), false);
    }

    private Reserva montarDe(long id, long bancaId, String bancaNome, boolean ignorado) {
        Linha linha = jdbc.sql("""
                SELECT id, codigo, estado, dia_feira, retirada_horario, cliente_nome, cliente_telefone, observacao,
                       criado_em, fechamento_em
                FROM reserva WHERE id = :id AND banca_id = :banca
                """)
                .param("id", id).param("banca", bancaId).query(ReservaFeiranteService::linha).optional()
                .orElseThrow(ReservaFeiranteService::naoEncontrada);
        return montar(linha, itensDe(List.of(id)).getOrDefault(id, List.of()), bancaNome);
    }

    private Map<Long, List<Item>> itensDe(List<Long> ids) {
        Map<Long, List<Item>> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        jdbc.sql("SELECT reserva_id, nome_produto, quantidade FROM reserva_item WHERE reserva_id IN (:ids) ORDER BY reserva_id, ordem")
                .param("ids", ids)
                .query((rs, i) -> {
                    mapa.computeIfAbsent(rs.getLong("reserva_id"), k -> new ArrayList<>())
                            .add(new Item(rs.getString("nome_produto"), rs.getString("quantidade")));
                    return 0;
                }).list();
        return mapa;
    }

    private record Linha(long id, String codigo, EstadoReserva estado, LocalDate dia, LocalTime retirada, String nome,
            String telefone, String observacao, Instant criadoEm, Instant fechamentoEm) {
    }

    private static Linha linha(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
        return new Linha(rs.getLong("id"), rs.getString("codigo").trim(), EstadoReserva.valueOf(rs.getString("estado")),
                rs.getObject("dia_feira", LocalDate.class), rs.getObject("retirada_horario", LocalTime.class),
                rs.getString("cliente_nome"), rs.getString("cliente_telefone"), rs.getString("observacao"),
                rs.getTimestamp("criado_em").toInstant(), rs.getTimestamp("fechamento_em").toInstant());
    }

    private static Reserva montar(Linha l, List<Item> itens, String bancaNome) {
        String horario = l.retirada().format(ReservaClienteService.HORA);
        String mensagem = l.telefone() == null ? null
                : MensagemDeReserva.para(l.estado(), l.nome(), bancaNome, l.codigo(), l.dia(), horario,
                        itens.stream().map(i -> new MensagemDeReserva.Item(i.nome(), i.quantidade())).toList());
        return new Reserva(l.id(), l.codigo(), l.estado().name(), l.dia(), horario, l.nome(), l.telefone(),
                l.observacao(), itens, l.criadoEm(), l.fechamentoEm(), mensagem);
    }

    private static EstadoReserva estadoValido(String texto) {
        try {
            return EstadoReserva.valueOf(texto.trim().toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw NegocioException.campoInvalido("estado", "Estado inválido.");
        }
    }

    private static NegocioException naoEncontrada() {
        return NegocioException.naoEncontrado("Reserva não encontrada.");
    }

    private static NegocioException expirada() {
        return new NegocioException(HttpStatus.CONFLICT, "RESERVA_EXPIRADA", "Esta reserva expirou.");
    }

    private static NegocioException encerrada() {
        return new NegocioException(HttpStatus.CONFLICT, "RESERVA_ENCERRADA", "Esta reserva foi encerrada ao fim da feira.");
    }

    private static NegocioException incompativel(EstadoReserva estado, AcaoDoFeirante acao) {
        if (estado == EstadoReserva.ENCERRADA) {
            return encerrada();
        }
        if (estado == EstadoReserva.EXPIRADA && acao != AcaoDoFeirante.CONCLUIR) {
            return expirada();
        }
        String mensagem = acao == AcaoDoFeirante.CONCLUIR
                ? "Só dá para marcar como retirada uma reserva confirmada."
                : "Esta reserva já foi respondida.";
        return new NegocioException(HttpStatus.CONFLICT, "RESERVA_ESTADO_INCOMPATIVEL", mensagem);
    }
}
