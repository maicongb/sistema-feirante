package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.feirante.api.BancaParaReserva;
import br.org.associacaofeirantes.reserva.domain.CodigoDeReserva;
import br.org.associacaofeirantes.shared.erro.NegocioException;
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
    private final JdbcClient jdbc;
    private final Clock relogio;

    AcompanhamentoDaReserva(BancaParaReserva bancas, AgendaDasBancas agenda, JdbcClient jdbc, Clock relogio) {
        this.bancas = bancas;
        this.agenda = agenda;
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    public record Banca(long id, String nome) {
    }

    public record Item(String nome, String quantidade) {
    }

    /**
     * O que o cliente vê. Nunca ganha nome, telefone, observação nem o id interno da reserva. {@code local}: onde
     * retirar, nulo nas reservas antigas (FI-S4). {@code feiraCancelada}: a feira daquela data foi cancelada depois
     * da reserva (DI-2).
     */
    public record Situacao(String codigo, String estado, Banca banca, LocalDate diaFeira, String retiradaHorario,
            List<Item> itens, Instant disponivelAte, ReservaClienteService.Lugar local, boolean feiraCancelada) {
    }

    private record Linha(long id, String codigo, String estado, long bancaId, LocalDate diaFeira,
            LocalTime retirada, Instant criadoEm, String localNome, String localEndereco) {
    }

    @Transactional(readOnly = true)
    public Situacao consultar(String texto) {
        String codigo = CodigoDeReserva.normalizar(texto).orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        Instant agora = relogio.instant();
        Linha linha = jdbc.sql("""
                SELECT id, codigo, estado, banca_id, dia_feira, retirada_horario, criado_em, local_nome,
                       local_endereco
                FROM reserva
                WHERE codigo = :codigo AND anonimizado_em IS NULL AND criado_em > :limite
                """)
                .param("codigo", codigo)
                .param("limite", Timestamp.from(agora.minus(CicloDeVidaDaReserva.RETENCAO)))
                .query((rs, i) -> new Linha(rs.getLong("id"), rs.getString("codigo").trim(), rs.getString("estado"),
                        rs.getLong("banca_id"), rs.getObject("dia_feira", LocalDate.class),
                        rs.getObject("retirada_horario", LocalTime.class), rs.getTimestamp("criado_em").toInstant(),
                        rs.getString("local_nome"), rs.getString("local_endereco")))
                .optional().orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        BancaParaReserva.Banca banca = bancas.porId(linha.bancaId())
                .orElseThrow(AcompanhamentoDaReserva::naoEncontrada);
        List<Item> itens = jdbc.sql(
                        "SELECT nome_produto, quantidade FROM reserva_item WHERE reserva_id = :id ORDER BY ordem")
                .param("id", linha.id())
                .query((rs, i) -> new Item(rs.getString("nome_produto"), rs.getString("quantidade"))).list();
        return new Situacao(linha.codigo(), linha.estado(), new Banca(banca.id(), banca.nome()), linha.diaFeira(),
                linha.retirada().format(ReservaClienteService.HORA), itens,
                linha.criadoEm().plus(CicloDeVidaDaReserva.RETENCAO),
                ReservaClienteService.Lugar.de(linha.localNome(), linha.localEndereco()),
                !linha.diaFeira().isBefore(LocalDate.now(relogio)) && agenda.cancelada(linha.diaFeira()));
    }

    private static NegocioException naoEncontrada() {
        return new NegocioException(HttpStatus.NOT_FOUND, "RESERVA_NAO_ENCONTRADA", "Reserva não encontrada.");
    }
}
