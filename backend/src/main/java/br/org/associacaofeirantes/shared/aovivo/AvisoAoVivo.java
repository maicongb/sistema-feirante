package br.org.associacaofeirantes.shared.aovivo;

/**
 * Aviso para quem está com a tela aberta (reservas e vitrine ao vivo). É só um sinal: o corpo nunca leva dado
 * pessoal, e a tela busca de novo pelo endereço de sempre. Publicado com {@code ApplicationEventPublisher} dentro da
 * transação e entregue só depois do commit, para nunca avisar do que não foi gravado.
 *
 * @param topico         para quem vai (veja {@link Topicos})
 * @param evento         nome do evento SSE
 * @param dados          corpo do evento, um JSON curto sem dado pessoal
 * @param chaveDeJuncao  quando não é nula, avisos seguidos com a mesma chave viram um só por janela (o feirante que
 *                       zera dez produtos de uma vez gera um aviso, não dez)
 */
public record AvisoAoVivo(String topico, String evento, String dados, String chaveDeJuncao) {

    public static final String RESERVA_MUDOU = "reserva-mudou";
    public static final String DISPONIBILIDADE_MUDOU = "disponibilidade-mudou";

    /** A reserva mudou: a banca (e os outros aparelhos do feirante) ou o cliente que a acompanha buscam de novo. */
    public static AvisoAoVivo reservaMudou(String topico) {
        return new AvisoAoVivo(topico, RESERVA_MUDOU, "{}", null);
    }

    /** Um produto da banca ficou disponível ou indisponível: quem está na vitrine busca de novo. */
    public static AvisoAoVivo disponibilidadeMudou(long bancaId) {
        return new AvisoAoVivo(Topicos.VITRINE, DISPONIBILIDADE_MUDOU, "{\"bancaId\":" + bancaId + "}",
                "disponibilidade:" + bancaId);
    }
}
