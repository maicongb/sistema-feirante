package br.org.associacaofeirantes.shared.push;

/**
 * Pedido de aviso no celular do feirante (com o app fechado). Publicado dentro da transação e entregue só depois do
 * commit, como o aviso ao vivo. Não leva dado algum da reserva: o texto é sempre o mesmo.
 */
public record AvisoDePush(long associadoId) {
}
