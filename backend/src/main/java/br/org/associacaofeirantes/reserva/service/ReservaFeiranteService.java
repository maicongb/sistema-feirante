package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import br.org.associacaofeirantes.reserva.domain.AcaoDoFeirante;
import br.org.associacaofeirantes.reserva.domain.EstadoReserva;
import br.org.associacaofeirantes.reserva.domain.MensagemDeReserva;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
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
    private final AgendaDasBancas agenda;
    private final JdbcClient jdbc;
    private final Clock relogio;
    private final ApplicationEventPublisher eventos;

    ReservaFeiranteService(BancaParaReserva bancas, AgendaDasBancas agenda, JdbcClient jdbc, Clock relogio,
            ApplicationEventPublisher eventos) {
        this.bancas = bancas;
        this.agenda = agenda;
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.eventos = eventos;
    }

    /** {@code precoUnitario}, {@code unidade} e {@code subtotal}: só no item com preço em número (etapa 2). */
    public record Item(String nome, String quantidade, BigDecimal precoUnitario, String unidade, BigDecimal subtotal) {
    }

    /**
     * Telefone e nome ficam nulos depois da anonimização (S5). {@code local}: onde retirar, nulo nas reservas antigas
     * (FI-S4). {@code aviso}: {@code FEIRA_CANCELADA} quando a feira daquela data foi cancelada depois, ou
     * {@code NAO_VAI} quando a Diretoria marcou que a banca não vai nela; o feirante avisa o cliente (DI-2).
     * {@code valorPix}: o valor que o feirante pôs para o cliente pagar no Pix da banca (com desconto, se quis);
     * {@code pagoEm}: quando o feirante marcou que recebeu o pagamento; nulos se não pôs ou não marcou.
     * {@code somaDosItens}: soma dos itens com preço em número, nula se nenhum tem; {@code itensSemPreco}: quantos
     * ficaram fora da soma (etapa 2).
     */
    public record Reserva(long id, String codigo, String estado, LocalDate diaFeira, String retiradaHorario,
            String clienteNome, String clienteTelefone, String observacao, List<Item> itens, Instant criadoEm,
            Instant fechamentoEm, String mensagemSugerida, ReservaClienteService.Lugar local, String aviso,
            BigDecimal valorPix, Instant pagoEm, BigDecimal somaDosItens, int itensSemPreco) {
    }

    /** Teto do valor do Pix de uma reserva: um engano de vírgula (4550 em vez de 45,50) para aqui. */
    static final BigDecimal VALOR_MAXIMO = new BigDecimal("9999.99");

    @Transactional(readOnly = true)
    public List<Reserva> listar(long associadoId, String estado, LocalDate diaFeira) {
        var banca = bancas.doAssociado(associadoId);
        if (banca.isEmpty()) {
            return List.of();
        }
        String filtroEstado = estado == null || estado.isBlank() ? null : estadoValido(estado).name();
        List<Linha> linhas = jdbc.sql("""
                SELECT id, codigo, estado, dia_feira, retirada_horario, cliente_nome, cliente_telefone, observacao,
                       criado_em, fechamento_em, local_nome, local_endereco, valor_pix, pago_em
                FROM reserva
                WHERE banca_id = :banca
                  AND (CAST(:estado AS varchar) IS NULL OR estado = :estado)
                  AND (CAST(:dia AS date) IS NULL OR dia_feira = :dia)
                ORDER BY dia_feira, retirada_horario, id
                """)
                .param("banca", banca.get().id()).param("estado", filtroEstado).param("dia", diaFeira)
                .query(ReservaFeiranteService::linha).list();
        Map<Long, List<ItensDaReserva.Lido>> itens = ItensDaReserva.ler(jdbc, linhas.stream().map(Linha::id).toList());
        Map<LocalDate, String> avisos = new HashMap<>();
        return linhas.stream().map(l -> montar(l, itens.getOrDefault(l.id(), List.of()), banca.get().nome(),
                avisos.computeIfAbsent(l.dia(), d -> aviso(associadoId, d)))).toList();
    }

    @Transactional(readOnly = true)
    public Reserva detalhe(long associadoId, long id) {
        var banca = bancas.doAssociado(associadoId).orElseThrow(ReservaFeiranteService::naoEncontrada);
        return montarDe(id, associadoId, banca.id(), banca.nome());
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
            return montarDe(id, associadoId, banca.id(), banca.nome());
        }
        if (estado != acao.origem()) {
            throw incompativel(estado, acao);
        }
        if (!fechamento.isAfter(agora)) {
            // Defesa na consulta: vencida é tratada como expirada ou encerrada mesmo antes da rotina rodar (S5, Q-3).
            throw acao.origem() == EstadoReserva.PENDENTE ? expirada() : encerrada();
        }
        // Etapa 2 do Pix da banca: ao confirmar, se todos os itens têm preço em número, a soma vira o valor do Pix.
        // O feirante pode trocar depois (desconto); um valor que ele já pôs nunca é apagado.
        BigDecimal soma = acao == AcaoDoFeirante.CONFIRMAR
                ? ItensDaReserva.Conta.de(ItensDaReserva.ler(jdbc, id)).total() : null;
        BigDecimal valorAutomatico = soma != null && soma.signum() > 0 && soma.compareTo(VALOR_MAXIMO) <= 0
                ? soma : null;
        jdbc.sql("""
                UPDATE reserva SET estado = :novo, atualizado_em = :agora,
                       respondido_em = CASE WHEN :responde THEN :agora ELSE respondido_em END,
                       valor_pix = COALESCE(valor_pix, CAST(:valor AS numeric))
                WHERE id = :id
                """)
                .param("novo", acao.destino().name()).param("agora", Timestamp.from(agora))
                .param("responde", acao != AcaoDoFeirante.CONCLUIR).param("valor", valorAutomatico).param("id", id)
                .update();
        return avisandoOCliente(associadoId, montarDe(id, associadoId, banca.id(), banca.nome()));
    }

    /** A reserva mudou de fato: a banca (outros aparelhos) e o cliente que acompanha buscam de novo. */
    private Reserva avisandoOCliente(long associadoId, Reserva reserva) {
        AvisosDeReserva.mudou(eventos, associadoId, reserva.codigo());
        return reserva;
    }

    /**
     * Pix da banca: o feirante confere o extrato e marca que recebeu (ou desfaz a marca). O sistema não confere o
     * Pix. Vale para reserva confirmada, retirada ou encerrada: as outras nunca mostraram a chave ao cliente.
     * Repetir a marca devolve a reserva sem mudar a data. Fica fora da fila de envio: só com conexão.
     */
    @Transactional
    public Reserva marcarPagamento(long associadoId, long id, boolean pago) {
        var banca = bancas.doAssociado(associadoId).orElseThrow(ReservaFeiranteService::naoEncontrada);
        var atual = jdbc.sql("SELECT estado, pago_em FROM reserva WHERE id = :id AND banca_id = :banca FOR UPDATE")
                .param("id", id).param("banca", banca.id())
                .query((rs, i) -> new Object[] {EstadoReserva.valueOf(rs.getString("estado")),
                        rs.getTimestamp("pago_em")})
                .optional().orElseThrow(ReservaFeiranteService::naoEncontrada);
        EstadoReserva estado = (EstadoReserva) atual[0];
        boolean jaPaga = atual[1] != null;
        if (jaPaga != pago) {
            if (pago && estado != EstadoReserva.CONFIRMADA && estado != EstadoReserva.CONCLUIDA
                    && estado != EstadoReserva.ENCERRADA) {
                throw new NegocioException(HttpStatus.CONFLICT, "RESERVA_ESTADO_INCOMPATIVEL",
                        "Só dá para marcar como paga uma reserva confirmada.");
            }
            Instant agora = relogio.instant();
            jdbc.sql("UPDATE reserva SET pago_em = :pago, atualizado_em = :agora WHERE id = :id")
                    .param("pago", pago ? Timestamp.from(agora) : null)
                    .param("agora", Timestamp.from(agora)).param("id", id).update();
            return avisandoOCliente(associadoId, montarDe(id, associadoId, banca.id(), banca.nome()));
        }
        return montarDe(id, associadoId, banca.id(), banca.nome());
    }

    /**
     * Pix da banca: o feirante põe (ou troca, ou tira com {@code null}) o valor que o cliente vai pagar, com desconto
     * se quiser. Só na reserva confirmada e ainda não paga, que é quando o cliente vê o Pix. Fora da fila de envio.
     */
    @Transactional
    public Reserva definirValor(long associadoId, long id, BigDecimal valor) {
        if (valor != null && (valor.signum() <= 0 || valor.scale() > 2 || valor.compareTo(VALOR_MAXIMO) > 0)) {
            throw NegocioException.campoInvalido("valor", valor.signum() <= 0 ? "Informe um valor maior que zero."
                    : valor.scale() > 2 ? "Use no máximo 2 casas depois da vírgula."
                    : "Valor alto demais. Confira a vírgula.");
        }
        var banca = bancas.doAssociado(associadoId).orElseThrow(ReservaFeiranteService::naoEncontrada);
        var atual = jdbc.sql("SELECT estado, pago_em FROM reserva WHERE id = :id AND banca_id = :banca FOR UPDATE")
                .param("id", id).param("banca", banca.id())
                .query((rs, i) -> new Object[] {EstadoReserva.valueOf(rs.getString("estado")),
                        rs.getTimestamp("pago_em")})
                .optional().orElseThrow(ReservaFeiranteService::naoEncontrada);
        if (atual[0] != EstadoReserva.CONFIRMADA) {
            throw new NegocioException(HttpStatus.CONFLICT, "RESERVA_ESTADO_INCOMPATIVEL",
                    "Só dá para pôr o valor do Pix numa reserva confirmada.");
        }
        if (atual[1] != null) {
            throw new NegocioException(HttpStatus.CONFLICT, "RESERVA_JA_PAGA",
                    "Esta reserva já está marcada como paga. Desfaça a marca para mudar o valor.");
        }
        jdbc.sql("UPDATE reserva SET valor_pix = :valor, atualizado_em = :agora WHERE id = :id")
                .param("valor", valor == null ? null : valor.setScale(2))
                .param("agora", Timestamp.from(relogio.instant())).param("id", id).update();
        return avisandoOCliente(associadoId, montarDe(id, associadoId, banca.id(), banca.nome()));
    }

    /** Só reserva que ainda pode ser retirada ganha aviso; data passada não interessa mais. */
    private String aviso(long associadoId, LocalDate dia) {
        if (dia.isBefore(LocalDate.now(relogio))) {
            return null;
        }
        if (agenda.cancelada(dia)) {
            return "FEIRA_CANCELADA";
        }
        return agenda.naoVai(associadoId, dia) ? "NAO_VAI" : null;
    }

    private Reserva montarDe(long id, long associadoId, long bancaId, String bancaNome) {
        Linha linha = jdbc.sql("""
                SELECT id, codigo, estado, dia_feira, retirada_horario, cliente_nome, cliente_telefone, observacao,
                       criado_em, fechamento_em, local_nome, local_endereco, valor_pix, pago_em
                FROM reserva WHERE id = :id AND banca_id = :banca
                """)
                .param("id", id).param("banca", bancaId).query(ReservaFeiranteService::linha).optional()
                .orElseThrow(ReservaFeiranteService::naoEncontrada);
        return montar(linha, ItensDaReserva.ler(jdbc, id), bancaNome, aviso(associadoId, linha.dia()));
    }

    private record Linha(long id, String codigo, EstadoReserva estado, LocalDate dia, LocalTime retirada, String nome,
            String telefone, String observacao, Instant criadoEm, Instant fechamentoEm, String localNome,
            String localEndereco, BigDecimal valorPix, Instant pagoEm) {
    }

    private static Linha linha(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
        return new Linha(rs.getLong("id"), rs.getString("codigo").trim(), EstadoReserva.valueOf(rs.getString("estado")),
                rs.getObject("dia_feira", LocalDate.class), rs.getObject("retirada_horario", LocalTime.class),
                rs.getString("cliente_nome"), rs.getString("cliente_telefone"), rs.getString("observacao"),
                rs.getTimestamp("criado_em").toInstant(), rs.getTimestamp("fechamento_em").toInstant(),
                rs.getString("local_nome"), rs.getString("local_endereco"), rs.getBigDecimal("valor_pix"),
                rs.getTimestamp("pago_em") == null ? null : rs.getTimestamp("pago_em").toInstant());
    }

    private static Reserva montar(Linha l, List<ItensDaReserva.Lido> lidos, String bancaNome, String aviso) {
        List<Item> itens = lidos.stream().map(i -> new Item(i.nome(), i.quantidade(), i.precoUnitario(),
                i.nomeDaUnidade(), i.subtotal())).toList();
        ItensDaReserva.Conta conta = ItensDaReserva.Conta.de(lidos);
        String horario = l.retirada().format(ReservaClienteService.HORA);
        String mensagem = l.telefone() == null ? null
                : MensagemDeReserva.para(l.estado(), l.nome(), bancaNome, l.codigo(), l.dia(), horario,
                        itens.stream().map(i -> new MensagemDeReserva.Item(i.nome(), i.quantidade())).toList(),
                        l.localNome(), l.localEndereco());
        return new Reserva(l.id(), l.codigo(), l.estado().name(), l.dia(), horario, l.nome(), l.telefone(),
                l.observacao(), itens, l.criadoEm(), l.fechamentoEm(), mensagem,
                ReservaClienteService.Lugar.de(l.localNome(), l.localEndereco()), aviso, l.valorPix(), l.pagoEm(),
                conta.soma(), conta.semPreco());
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
