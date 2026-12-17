package br.org.associacaofeirantes.shared.push;

/** Um aparelho do feirante que autorizou os avisos. {@code p256dh} e {@code auth} são as chaves que ele entregou. */
public record InscricaoDePush(long id, long associadoId, String endpoint, String p256dh, String auth) {
}
