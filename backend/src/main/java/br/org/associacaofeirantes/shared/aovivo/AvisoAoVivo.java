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
    public static final String VITRINE_MUDOU = "vitrine-mudou";
    public static final String BANCA_DO_FEIRANTE_MUDOU = "banca-do-feirante-mudou";

    /** A reserva mudou: a banca (e os outros aparelhos do feirante) ou o cliente que a acompanha buscam de novo. */
    public static AvisoAoVivo reservaMudou(String topico) {
        return new AvisoAoVivo(topico, RESERVA_MUDOU, "{}", null);
    }

    /**
     * Algo que o cliente vê na vitrine mudou (produto, preço, foto, dados da banca, banca oculta ou de volta): quem
     * está com a vitrine aberta busca de novo. Leva só o id da banca; quem tem aquela banca aberta reage, as outras
     * telas da vitrine também refazem a lista.
     */
    public static AvisoAoVivo vitrineMudou(long bancaId) {
        return new AvisoAoVivo(Topicos.VITRINE, VITRINE_MUDOU, "{\"bancaId\":" + bancaId + "}", "vitrine:" + bancaId);
    }

    /**
     * Produtos ou dados da banca mudaram: os outros aparelhos do mesmo feirante (Produtos, Minha banca) buscam de novo.
     * Dez toques seguidos viram um aviso só.
     */
    public static AvisoAoVivo bancaDoFeiranteMudou(long associadoId) {
        return new AvisoAoVivo(Topicos.feirante(associadoId), BANCA_DO_FEIRANTE_MUDOU, "{}",
                "banca-do-feirante:" + associadoId);
    }

    /**
     * A mudança vale para várias bancas ou nasce onde a banca não é conhecida (feira cancelada, lugar, dias, box,
     * banca oculta pela Diretoria): sem {@code bancaId}, toda tela da vitrine busca de novo.
     */
    public static AvisoAoVivo vitrineMudouParaTodas() {
        return new AvisoAoVivo(Topicos.VITRINE, VITRINE_MUDOU, "{}", "vitrine:todas");
    }
}
