package br.org.associacaofeirantes.shared.aovivo;

/** Nomes dos canais. Quem avisa e quem escuta usa o mesmo nome, sem depender um do outro. */
public final class Topicos {

    /** Todo cliente com a vitrine aberta. */
    public static final String VITRINE = "vitrine";

    private Topicos() {
    }

    /** As reservas da banca de um associado (todos os aparelhos dele). */
    public static String feirante(long associadoId) {
        return "feirante:" + associadoId;
    }

    /** Quem acompanha uma reserva pelo código (já normalizado, como fica gravado). */
    public static String reserva(String codigo) {
        return "reserva:" + codigo;
    }
}
