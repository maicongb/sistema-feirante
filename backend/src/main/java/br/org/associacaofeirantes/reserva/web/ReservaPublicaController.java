package br.org.associacaofeirantes.reserva.web;

import br.org.associacaofeirantes.associacao.api.DiretorioPublico;
import br.org.associacaofeirantes.reserva.service.ReservaClienteService;
import br.org.associacaofeirantes.reserva.service.ReservaClienteService.Criada;
import br.org.associacaofeirantes.reserva.service.ReservaClienteService.ItemCriado;
import br.org.associacaofeirantes.reserva.service.ReservaClienteService.ItemPedido;
import br.org.associacaofeirantes.reserva.service.ReservaClienteService.Pedido;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Reserva pública, sem login (US-30). Limite por IP vem do filtro; idempotência, do cabeçalho. */
@RestController
@RequestMapping("/api/v1/public/bancas")
class ReservaPublicaController {

    private final ReservaClienteService servico;

    ReservaPublicaController(ReservaClienteService servico) {
        this.servico = servico;
    }

    record ItemRequisicao(
            @NotNull(message = "Escolha o produto.") Long produtoId,
            @NotBlank(message = "Informe a quantidade.") @Size(max = 30, message = "Use até 30 letras.")
            String quantidade,
            /** Etapa 2 do Pix da banca: a quantidade em número, na unidade do preço do produto. */
            BigDecimal quantidadeNumero) {
    }

    record ReservaRequisicao(
            @NotBlank(message = "Informe seu nome.") @Size(min = 2, max = 60, message = "Use de 2 a 60 letras.")
            String clienteNome,
            @NotBlank(message = "Informe seu telefone com DDD.") @Size(max = 30, message = "Telefone inválido.")
            String clienteTelefone,
            @NotBlank(message = "Escolha o horário de retirada.") String retiradaHorario,
            @Size(max = 300, message = "Use até 300 letras.") String observacao,
            @NotNull(message = "Escolha os produtos.") @Size(max = 20, message = "Escolha no máximo 20 produtos.")
            List<@Valid @NotNull ItemRequisicao> itens,
            /** Campo isca: invisível para gente. Preenchido só por robô. */
            String contato) {
    }

    record ItemResposta(String nome, String quantidade, BigDecimal precoUnitario, String unidade,
            BigDecimal subtotal) {
        static ItemResposta de(ItemCriado i) {
            return new ItemResposta(i.nome(), i.quantidade(), i.precoUnitario(), i.unidade(), i.subtotal());
        }
    }

    /**
     * {@code local}: onde retirar (FI-S4); não vem nas reservas antigas. {@code somaDosItens}: não vem quando nenhum
     * item tem preço em número; com {@code itensSemPreco} zero, é o total estimado. {@code boxes}: os boxes da banca
     * nesse lugar, com a posição no mapa quando o feirante informou.
     */
    record ReservaResposta(String codigo, String estado, LocalDate diaFeira, String retiradaHorario,
            List<ItemResposta> itens, String whatsappBanca, ReservaClienteService.Lugar local,
            BigDecimal somaDosItens, int itensSemPreco, List<DiretorioPublico.BoxPublico> boxes) {
    }

    @PostMapping("/{bancaId}/reservas")
    ResponseEntity<ReservaResposta> reservar(@PathVariable long bancaId,
            @RequestHeader(value = "Idempotency-Key", required = false) String chave,
            @Valid @RequestBody ReservaRequisicao r) {
        UUID uuid = chaveValida(chave);
        String telefone = Telefone.normalizar(r.clienteTelefone()).orElseThrow(
                () -> NegocioException.campoInvalido("clienteTelefone", "Telefone inválido. Use DDD e número."));
        Pedido pedido = new Pedido(r.clienteNome().trim(), telefone, horario(r.retiradaHorario()),
                r.observacao() == null || r.observacao().isBlank() ? null : r.observacao().trim(),
                r.itens().stream().map(i -> new ItemPedido(i.produtoId(), i.quantidade().trim(),
                        i.quantidadeNumero())).toList(),
                r.contato() != null && !r.contato().isBlank());
        Criada c = servico.criar(bancaId, uuid, pedido);
        ResponseEntity.BodyBuilder b = ResponseEntity.status(HttpStatus.CREATED);
        if (c.repetida()) {
            b.header("Idempotent-Replayed", "true");
        }
        return b.body(new ReservaResposta(c.codigo(), c.estado(), c.diaFeira(), c.retiradaHorario(),
                c.itens().stream().map(ItemResposta::de).toList(), c.whatsappBanca(), c.local(), c.somaDosItens(),
                c.itensSemPreco(), c.boxes()));
    }

    private static UUID chaveValida(String chave) {
        try {
            if (chave != null) {
                return UUID.fromString(chave.trim());
            }
        } catch (IllegalArgumentException e) {
            // cai no erro abaixo
        }
        throw NegocioException.campoInvalido("Idempotency-Key", "Atualize a página e tente de novo.");
    }

    private static LocalTime horario(String texto) {
        try {
            return LocalTime.parse(texto.trim());
        } catch (DateTimeParseException e) {
            throw NegocioException.campoInvalido("retiradaHorario", "Horário inválido. Use hora e minuto.");
        }
    }
}
