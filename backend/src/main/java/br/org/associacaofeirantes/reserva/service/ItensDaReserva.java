package br.org.associacaofeirantes.reserva.service;

import br.org.associacaofeirantes.shared.util.Unidade;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Itens da reserva com a conta (etapa 2 do Pix da banca). O preço e a unidade são os da hora do pedido: trocar o
 * preço do produto depois não muda a reserva. Item sem preço (produto sem preço em número, ou pedido feito antes)
 * fica fora da soma e é contado à parte, para a tela avisar que o total depende do feirante.
 */
final class ItensDaReserva {

    private ItensDaReserva() {
    }

    /** Um item como está gravado. {@code precoUnitario}, {@code unidade} e {@code numero}: os três ou nenhum. */
    record Lido(String nome, String quantidade, BigDecimal precoUnitario, Unidade unidade, BigDecimal numero) {

        BigDecimal subtotal() {
            return precoUnitario == null ? null : Unidade.subtotal(precoUnitario, numero);
        }

        String nomeDaUnidade() {
            return unidade == null ? null : unidade.name();
        }
    }

    /**
     * {@code soma}: dos itens com preço, nula se nenhum tem; {@code semPreco}: quantos ficaram de fora.
     * {@code total()}: a soma quando todos têm preço, que é quando o sistema sabe quanto o cliente paga.
     */
    record Conta(BigDecimal soma, int semPreco) {

        BigDecimal total() {
            return semPreco == 0 ? soma : null;
        }

        static Conta de(List<Lido> itens) {
            BigDecimal soma = null;
            int semPreco = 0;
            for (Lido i : itens) {
                BigDecimal sub = i.subtotal();
                if (sub == null) {
                    semPreco++;
                } else {
                    soma = soma == null ? sub : soma.add(sub);
                }
            }
            return new Conta(soma, semPreco);
        }
    }

    static Map<Long, List<Lido>> ler(JdbcClient jdbc, List<Long> reservas) {
        Map<Long, List<Lido>> mapa = new HashMap<>();
        if (reservas.isEmpty()) {
            return mapa;
        }
        jdbc.sql("""
                SELECT reserva_id, nome_produto, quantidade, preco_unitario, unidade, quantidade_numero
                FROM reserva_item WHERE reserva_id IN (:ids) ORDER BY reserva_id, ordem
                """)
                .param("ids", reservas)
                .query((rs, i) -> {
                    String unidade = rs.getString("unidade");
                    mapa.computeIfAbsent(rs.getLong("reserva_id"), k -> new ArrayList<>())
                            .add(new Lido(rs.getString("nome_produto"), rs.getString("quantidade"),
                                    rs.getBigDecimal("preco_unitario"), unidade == null ? null : Unidade.valueOf(unidade),
                                    rs.getBigDecimal("quantidade_numero")));
                    return 0;
                }).list();
        return mapa;
    }

    static List<Lido> ler(JdbcClient jdbc, long reserva) {
        return ler(jdbc, List.of(reserva)).getOrDefault(reserva, List.of());
    }
}
