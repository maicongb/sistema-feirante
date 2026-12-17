package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import br.org.associacaofeirantes.reserva.domain.CodigoDeReserva;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.PixCopiaECola;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Acompanhamento da reserva pelo cliente, pelo código (US-49, F2-S9). Só leitura, e só do que a página pode
 * mostrar: nome, telefone e observação do cliente nem são lidos (pronto 1). A reserva anonimizada, ou criada há
 * 30 dias ou mais, responde como se não existisse, mesmo antes da rotina diária passar (pronto 3, C-6).
 */
@Service
public class AcompanhamentoDaReserva {

    private final BancaParaReserva bancas;
    private final AgendaDasBancas agenda;
    private final DadosDoAssociado associados;
    private final JdbcClient jdbc;
    private final Clock relogio;

    AcompanhamentoDaReserva(BancaParaReserva bancas, AgendaDasBancas agenda, DadosDoAssociado associados,
            JdbcClient jdbc, Clock relogio) {
        this.bancas = bancas;
        this.agenda = agenda;
        this.associados = associados;
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    public record Banca(long id, String nome) {
    }

    /** {@code precoUnitario}, {@code unidade} e {@code subtotal}: só no item com preço em número (etapa 2). */
    public record Item(String nome, String quantidade, BigDecimal precoUnitario, String unidade, BigDecimal subtotal) {
    }

    /**
     * O que o cliente vê. Nunca ganha nome, telefone, observação nem o id interno da reserva. {@code local}: onde
     * retirar, nulo nas reservas antigas (FI-S4). {@code boxes}: os boxes da banca nesse lugar, hoje, com a posição no mapa quando
     * o feirante informou (vazio quando a feira foi para outro lugar ou a banca não tem box lá). {@code feiraCancelada}: a feira daquela data foi cancelada depois
     * da reserva (DI-2). {@code pix}: a chave Pix da banca, só na reserva confirmada, ainda não paga, com a feira
     * de pé e a chave cadastrada. {@code pagamentoRecebido}: o feirante marcou que recebeu. {@code somaDosItens} e
     * {@code itensSemPreco}: a conta dos itens com preço em número (etapa 2); o valor a pagar é o do Pix.
     */
    public record Situacao(String codigo, String estado, Banca banca, LocalDate diaFeira, String retiradaHorario,
            List<Item> itens, Instant disponivelAte, ReservaClienteService.Lugar local, List<DiretorioPublico.BoxPublico> boxes,
            boolean feiraCancelada, Pix pix, boolean pagamentoRecebido, BigDecimal somaDosItens, int itensSemPreco) {
    }

    /**
     * Pix da banca como o cliente vê: chave, tipo e nome do titular para conferir no app do banco. {@code valor} e
     * {@code copiaECola} só quando o feirante pôs o valor da reserva; o código leva {@code RES} e o código da reserva
     * como identificador, para o feirante achar no extrato.
     */
    public record Pix(String chave, String tipo, String titular, BigDecimal valor, String copiaECola) {
    }

    private record Linha(long id, String codigo, String estado, long bancaId, LocalDate diaFeira,
            LocalTime retirada, Instant criadoEm, String localNome, String localEndereco, boolean pago,
            BigDecimal valor) {
    }

    @Transactional(readOnly = true)
    public Situacao consultar(String texto) {
        String codigo = CodigoDeReserva.normalizar(texto).orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        Instant agora = relogio.instant();
        Linha linha = jdbc.sql("""
                SELECT id, codigo, estado, banca_id, dia_feira, retirada_horario, criado_em, local_nome,
                       local_endereco, pago_em, valor_pix
                FROM reserva
                WHERE codigo = :codigo AND anonimizado_em IS NULL AND criado_em > :limite
                """)
                .param("codigo", codigo)
                .param("limite", Timestamp.from(agora.minus(CicloDeVidaDaReserva.RETENCAO)))
                .query((rs, i) -> new Linha(rs.getLong("id"), rs.getString("codigo").trim(), rs.getString("estado"),
                        rs.getLong("banca_id"), rs.getObject("dia_feira", LocalDate.class),
                        rs.getObject("retirada_horario", LocalTime.class), rs.getTimestamp("criado_em").toInstant(),
                        rs.getString("local_nome"), rs.getString("local_endereco"), rs.getTimestamp("pago_em") != null,
                        rs.getBigDecimal("valor_pix")))
                .optional().orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        BancaParaReserva.Banca banca = bancas.porId(linha.bancaId())
                .orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        List<ItensDaReserva.Lido> lidos = ItensDaReserva.ler(jdbc, linha.id());
        List<Item> itens = lidos.stream().map(i -> new Item(i.nome(), i.quantidade(), i.precoUnitario(),
                i.nomeDaUnidade(), i.subtotal())).toList();
        ItensDaReserva.Conta conta = ItensDaReserva.Conta.de(lidos);
        boolean feiraCancelada = !linha.diaFeira().isBefore(LocalDate.now(relogio)) && agenda.cancelada(linha.diaFeira());
        Pix pix = "CONFIRMADA".equals(linha.estado()) && !linha.pago() && !feiraCancelada
                ? bancas.pixDaBanca(banca.id()).map(p -> paraOCliente(p, linha)).orElse(null)
                : null;
        return new Situacao(linha.codigo(), linha.estado(), new Banca(banca.id(), banca.nome()), linha.diaFeira(),
                linha.retirada().format(ReservaClienteService.HORA), itens,
                linha.criadoEm().plus(CicloDeVidaDaReserva.RETENCAO),
                ReservaClienteService.Lugar.de(linha.localNome(), linha.localEndereco()),
                boxesNoLugar(banca.associadoId(), linha.localNome()), feiraCancelada, pix,
                linha.pago(), conta.soma(), conta.semPreco());
    }

    /** Os boxes do dono da banca no lugar da retirada, como a vitrine e o cartaz mostram (sem lugar, sem box). */
    private List<DiretorioPublico.BoxPublico> boxesNoLugar(long associadoId, String lugar) {
        if (lugar == null) {
            return List.of();
        }
        return associados.boxesComSetor(List.of(associadoId)).getOrDefault(associadoId, List.of()).stream()
                .filter(b -> lugar.equalsIgnoreCase(b.local())).toList();
    }

    private static Pix paraOCliente(BancaParaReserva.Pix p, Linha linha) {
        String copiaECola = linha.valor() == null ? null
                : PixCopiaECola.gerar(p.chave(), p.titular(), p.cidade(), linha.valor(), "RES" + linha.codigo());
        return new Pix(p.chave(), p.tipo(), p.titular(), linha.valor(), copiaECola);
    }

    private static NegocioException naoEncontrada() {
        return new NegocioException(HttpStatus.NOT_FOUND, "RESERVA_NAO_ENCONTRADA", "Reserva não encontrada.");
    }
}
