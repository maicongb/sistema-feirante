package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.associacao.api.AgendaDasBancas;
import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.associacao.api.ProximoDiaDeFeira;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.BancaDetalhada;
import br.org.associacaofeirantes.feirante.api.CatalogoPublico.ProdutoDaBanca;
import br.org.associacaofeirantes.reserva.domain.CodigoDeReserva;
import br.org.associacaofeirantes.reserva.domain.EstadoReserva;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Unidade;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Reserva do cliente, sem cadastro (US-30 e US-31). A chave de idempotência garante que reenviar depois de uma
 * resposta perdida no 4G devolve a mesma reserva (Arquitetura 5.4). A checagem do limite de pendentes e a gravação
 * rodam com a linha da banca bloqueada, para duas reservas simultâneas do mesmo telefone não furarem o limite (P-4).
 */
@Service
public class ReservaClienteService {

    static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
    private static final int ITENS_MAXIMO = 20;

    private final DiretorioPublico diretorio;
    private final CatalogoPublico catalogo;
    private final AgendaDasBancas agenda;
    private final JdbcClient jdbc;
    private final Clock relogio;
    private final ApplicationEventPublisher eventos;

    ReservaClienteService(DiretorioPublico diretorio, CatalogoPublico catalogo, AgendaDasBancas agenda,
            JdbcClient jdbc, Clock relogio, ApplicationEventPublisher eventos) {
        this.diretorio = diretorio;
        this.catalogo = catalogo;
        this.agenda = agenda;
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.eventos = eventos;
    }

    /**
     * Banca de associado oculto (suspenso ou inadimplente além da tolerância) não recebe reserva nova: 422
     * {@code RESERVA_BLOQUEADA} (Arquitetura 6.9). Banca que não existe, ou sem produto, segue 404.
     */
    private NegocioException bancaIndisponivel(long bancaId, Set<Long> visiveis) {
        Long dono = jdbc.sql("SELECT associado_id FROM banca WHERE id = :id").param("id", bancaId)
                .query(Long.class).optional().orElse(null);
        if (dono != null && !visiveis.contains(dono)) {
            return new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "RESERVA_BLOQUEADA",
                    "Esta banca não está recebendo reservas agora.");
        }
        return new NegocioException(HttpStatus.NOT_FOUND, "BANCA_NAO_ENCONTRADA", "Banca não encontrada.");
    }

    /** O pedido já normalizado: telefone em E.164, horário lido, textos aparados. */
    public record Pedido(String clienteNome, String clienteTelefone, LocalTime retirada, String observacao,
            List<ItemPedido> itens, boolean isca) {
    }

    /**
     * {@code quantidadeNumero}: a quantidade em número, na unidade do preço do produto (etapa 2 do Pix da banca).
     * Vale só para produto com preço em número; aí o texto da quantidade é montado aqui ("1,5 kg"). Sem ela, ou em
     * produto sem preço, o item fica só com o texto, como antes.
     */
    public record ItemPedido(long produtoId, String quantidade, BigDecimal quantidadeNumero) {
        public ItemPedido(long produtoId, String quantidade) {
            this(produtoId, quantidade, null);
        }
    }

    /** {@code precoUnitario}, {@code unidade} e {@code subtotal}: só no item com preço em número. */
    public record ItemCriado(String nome, String quantidade, BigDecimal precoUnitario, String unidade,
            BigDecimal subtotal) {
    }

    /** Onde retirar (FI-S4): o lugar da feira naquela data. O endereço pode faltar. */
    public record Lugar(String nome, String endereco) {
        static Lugar de(String nome, String endereco) {
            return nome == null ? null : new Lugar(nome, endereco);
        }
    }

    /**
     * {@code local}: nulo nas reservas feitas antes da feira itinerante. {@code somaDosItens}: soma dos itens com
     * preço em número, nula se nenhum tem; {@code itensSemPreco}: quantos ficaram fora da soma. Com zero, a soma é o
     * total estimado da reserva; o feirante ainda pode dar desconto no valor do Pix. {@code boxes}: os boxes da banca
     * nesse lugar, hoje, com a posição no mapa quando existe (vazio se a feira foi para outro lugar).
     */
    public record Criada(String codigo, String estado, LocalDate diaFeira, String retiradaHorario,
            List<ItemCriado> itens, String whatsappBanca, boolean repetida, Lugar local, BigDecimal somaDosItens,
            int itensSemPreco, List<DiretorioPublico.BoxPublico> boxes) {
    }

    @Transactional
    public Criada criar(long bancaId, UUID chave, Pedido pedido) {
        Map<Long, List<DiretorioPublico.BoxPublico>> boxesDosVisiveis = diretorio.visiveis();
        Set<Long> visiveis = boxesDosVisiveis.keySet();
        BancaDetalhada banca = catalogo.banca(bancaId, visiveis).orElseThrow(() -> bancaIndisponivel(bancaId, visiveis));
        validarItens(pedido);
        if (pedido.isca()) {
            return falsaParaRobo(banca, pedido);
        }

        // A linha da banca serializa os pedidos dela: idempotência e limite de pendentes sem corrida.
        jdbc.sql("SELECT id FROM banca WHERE id = :id FOR UPDATE").param("id", bancaId).query(Long.class).single();

        String hash = hashDe(pedido);
        var existente = jdbc.sql("SELECT id, hash_requisicao FROM reserva WHERE chave_idempotencia = :chave")
                .param("chave", chave)
                .query((rs, i) -> new Object[] {rs.getLong("id"), rs.getString("hash_requisicao")}).optional();
        if (existente.isPresent()) {
            if (!hash.equals(existente.get()[1])) {
                throw new NegocioException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSADA",
                        "Este envio já foi usado com outros dados. Atualize a página e reserve de novo.");
            }
            return carregar((Long) existente.get()[0], banca, true,
                    boxesDosVisiveis.getOrDefault(banca.associadoId(), List.of()));
        }

        // FI-S4 (DI-9): a reserva vai para a próxima data da banca, com o horário e o lugar daquela data.
        ProximoDiaDeFeira.Dia dia = agenda.proximaData(banca.associadoId()).orElseThrow(() -> new NegocioException(
                HttpStatus.UNPROCESSABLE_CONTENT, "SEM_DIA_DE_FEIRA",
                "A feira não tem dia de funcionamento aberto agora. Tente mais tarde."));
        if (pedido.retirada().isBefore(dia.abertura()) || pedido.retirada().isAfter(dia.fechamento())) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "HORARIO_FORA_DO_FUNCIONAMENTO",
                    "Escolha um horário entre " + dia.abertura().format(HORA) + " e " + dia.fechamento().format(HORA)
                            + ".",
                    Map.of("abertura", dia.abertura().format(HORA), "fechamento", dia.fechamento().format(HORA)));
        }

        Map<Long, ProdutoDaBanca> produtos = banca.produtos().stream()
                .collect(Collectors.toMap(ProdutoDaBanca::id, Function.identity()));
        if (produtos.values().stream().noneMatch(ProdutoDaBanca::disponivel)) {
            throw indisponivel("Esta banca não tem produto disponível agora.");
        }
        for (ItemPedido item : pedido.itens()) {
            ProdutoDaBanca p = produtos.get(item.produtoId());
            if (p == null || !p.disponivel()) {
                throw indisponivel(p == null ? "Um dos produtos não está mais na banca."
                        : p.nome() + " não está disponível agora. Tire da reserva e tente de novo.");
            }
            if (p.preco() != null && item.quantidadeNumero() != null) {
                String problema = p.unidade().problemaNaQuantidade(item.quantidadeNumero());
                if (problema != null) {
                    throw NegocioException.campoInvalido("itens", p.nome() + ": " + problema);
                }
            }
        }

        int limite = jdbc.sql("SELECT limite_reservas_pendentes FROM configuracao_associacao WHERE id = 1")
                .query(Integer.class).single();
        long pendentes = jdbc.sql("""
                SELECT count(*) FROM reserva
                WHERE banca_id = :banca AND cliente_telefone = :telefone AND estado = 'PENDENTE'
                """).param("banca", bancaId).param("telefone", pedido.clienteTelefone()).query(Long.class).single();
        if (pendentes >= limite) {
            throw new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "LIMITE_RESERVAS_PENDENTES",
                    "Você já tem " + limite + " reservas aguardando resposta desta banca. Espere o feirante responder.");
        }

        Instant agora = relogio.instant();
        Instant fechamento = ZonedDateTime.of(dia.data(), dia.fechamento(), relogio.getZone()).toInstant();
        String codigo = codigoLivre();
        long id = jdbc.sql("""
                INSERT INTO reserva (codigo, banca_id, dia_feira, retirada_horario, fechamento_em, estado,
                    cliente_nome, cliente_telefone, observacao, chave_idempotencia, hash_requisicao,
                    criado_em, atualizado_em, local_nome, local_endereco)
                VALUES (:codigo, :banca, :dia, :retirada, :fechamento, :estado, :nome, :telefone, :obs, :chave,
                    :hash, :agora, :agora, :localNome, :localEndereco)
                RETURNING id
                """)
                .param("codigo", codigo).param("banca", bancaId).param("dia", dia.data())
                .param("retirada", pedido.retirada()).param("fechamento", Timestamp.from(fechamento))
                .param("estado", EstadoReserva.PENDENTE.name()).param("nome", pedido.clienteNome())
                .param("telefone", pedido.clienteTelefone()).param("obs", pedido.observacao())
                .param("chave", chave).param("hash", hash).param("agora", Timestamp.from(agora))
                .param("localNome", dia.localNome()).param("localEndereco", dia.localEndereco())
                .query(Long.class).single();

        int ordem = 0;
        for (ItemPedido item : pedido.itens()) {
            ProdutoDaBanca p = produtos.get(item.produtoId());
            // Etapa 2 do Pix da banca: o preço e a unidade vêm do produto, nunca do pedido.
            boolean comPreco = p.preco() != null && item.quantidadeNumero() != null;
            jdbc.sql("""
                    INSERT INTO reserva_item (reserva_id, produto_id, nome_produto, quantidade, ordem,
                        preco_unitario, unidade, quantidade_numero)
                    VALUES (:reserva, :produto, :nome, :quantidade, :ordem, :preco, :unidade, :numero)
                    """)
                    .param("reserva", id).param("produto", item.produtoId()).param("nome", p.nome())
                    .param("quantidade", comPreco ? p.unidade().quantidade(item.quantidadeNumero()) : item.quantidade())
                    .param("ordem", ordem++)
                    .param("preco", comPreco ? p.preco() : null)
                    .param("unidade", comPreco ? p.unidade().name() : null)
                    .param("numero", comPreco ? item.quantidadeNumero().stripTrailingZeros() : null)
                    .update();
        }
        // A banca vê a reserva nova na hora, sem sair e voltar (depois do commit; sem dado pessoal no aviso).
        AvisosDeReserva.nova(eventos, banca.associadoId());
        return carregar(id, banca, false, boxesDosVisiveis.getOrDefault(banca.associadoId(), List.of()));
    }

    private Criada carregar(long id, BancaDetalhada banca, boolean repetida,
            List<DiretorioPublico.BoxPublico> boxesDaBanca) {
        var linha = jdbc.sql("""
                SELECT codigo, estado, dia_feira, retirada_horario, local_nome, local_endereco
                FROM reserva WHERE id = :id
                """)
                .param("id", id)
                .query((rs, i) -> new Object[] {rs.getString("codigo").trim(), rs.getString("estado"),
                        rs.getObject("dia_feira", LocalDate.class), rs.getObject("retirada_horario", LocalTime.class),
                        Lugar.de(rs.getString("local_nome"), rs.getString("local_endereco"))})
                .single();
        List<ItensDaReserva.Lido> lidos = ItensDaReserva.ler(jdbc, id);
        List<ItemCriado> itens = lidos.stream().map(i -> new ItemCriado(i.nome(), i.quantidade(), i.precoUnitario(),
                i.nomeDaUnidade(), i.subtotal())).toList();
        ItensDaReserva.Conta conta = ItensDaReserva.Conta.de(lidos);
        return new Criada((String) linha[0], (String) linha[1], (LocalDate) linha[2],
                ((LocalTime) linha[3]).format(HORA), itens, banca.whatsappComercial(), repetida, (Lugar) linha[4],
                conta.soma(), conta.semPreco(), boxesNoLugar(boxesDaBanca, ((Lugar) linha[4]) == null ? null : ((Lugar) linha[4]).nome()));
    }

    /** Os boxes da banca no lugar da retirada; sem lugar (reserva antiga) ou em outro lugar, nenhum. */
    private static List<DiretorioPublico.BoxPublico> boxesNoLugar(List<DiretorioPublico.BoxPublico> boxes, String lugar) {
        return lugar == null ? List.of() : boxes.stream().filter(b -> lugar.equalsIgnoreCase(b.local())).toList();
    }

    /** Campo isca preenchido: responde como se tivesse criado, sem gravar nada (Arquitetura 4.4). */
    private Criada falsaParaRobo(BancaDetalhada banca, Pedido pedido) {
        var proxima = agenda.proximaData(banca.associadoId());
        LocalDate dia = proxima.map(ProximoDiaDeFeira.Dia::data).orElse(LocalDate.now(relogio));
        Lugar lugar = proxima.map(d -> Lugar.de(d.localNome(), d.localEndereco())).orElse(null);
        List<ItemCriado> itens = pedido.itens().stream()
                .map(i -> new ItemCriado("Item", i.quantidade(), null, null, null)).toList();
        return new Criada(CodigoDeReserva.novo(), EstadoReserva.PENDENTE.name(), dia, pedido.retirada().format(HORA),
                itens, banca.whatsappComercial(), false, lugar, null, itens.size(), List.of());
    }

    private static void validarItens(Pedido pedido) {
        if (pedido.itens().isEmpty() || pedido.itens().size() > ITENS_MAXIMO) {
            throw NegocioException.campoInvalido("itens", "Escolha de 1 a " + ITENS_MAXIMO + " produtos.");
        }
        Set<Long> vistos = new HashSet<>();
        for (ItemPedido item : pedido.itens()) {
            if (!vistos.add(item.produtoId())) {
                throw NegocioException.campoInvalido("itens", "Cada produto só pode aparecer uma vez.");
            }
        }
    }

    private String codigoLivre() {
        for (int tentativa = 0; tentativa < 5; tentativa++) {
            String codigo = CodigoDeReserva.novo();
            Long usado = jdbc.sql("SELECT count(*) FROM reserva WHERE codigo = :codigo").param("codigo", codigo)
                    .query(Long.class).single();
            if (usado == 0) {
                return codigo;
            }
        }
        throw new IllegalStateException("Não foi possível gerar um código de reserva livre.");
    }

    private static NegocioException indisponivel(String mensagem) {
        return new NegocioException(HttpStatus.UNPROCESSABLE_CONTENT, "PRODUTO_INDISPONIVEL", mensagem);
    }

    /** SHA-256 do corpo normalizado: itens em ordem fixa, sem o campo isca. */
    static String hashDe(Pedido p) {
        List<ItemPedido> ordenados = new ArrayList<>(p.itens());
        ordenados.sort(Comparator.comparingLong(ItemPedido::produtoId));
        StringBuilder sb = new StringBuilder();
        sb.append(p.clienteNome()).append('\u0001').append(p.clienteTelefone()).append('\u0001')
                .append(p.retirada().format(HORA)).append('\u0001')
                .append(p.observacao() == null ? "" : p.observacao());
        for (ItemPedido i : ordenados) {
            sb.append('\u0002').append(i.produtoId()).append(':').append(i.quantidade());
            if (i.quantidadeNumero() != null) {
                // Só entra quando vem: a impressão dos pedidos de antes da etapa 2 não muda.
                sb.append('\u0003').append(i.quantidadeNumero().stripTrailingZeros().toPlainString());
            }
        }
        try {
            byte[] resumo = MessageDigest.getInstance("SHA-256").digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(resumo);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
