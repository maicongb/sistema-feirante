package br.org.associacaofeirantes.feirante.api;

import java.util.Optional;

/** O que a reserva precisa saber da banca de um feirante (a leitura pública vem de {@link CatalogoPublico}). */
public interface BancaParaReserva {

    Optional<Banca> doAssociado(long associadoId);

    /** Id e nome da banca, mesmo oculta na vitrine: o cliente acompanha a própria reserva (F2-S9, C-5). */
    Optional<Banca> porId(long bancaId);

    /** Pix da banca, para a página da reserva confirmada. Vazio quando o feirante não cadastrou chave. */
    Optional<Pix> pixDaBanca(long bancaId);

    /** {@code associadoId}: o dono da banca, para a reserva achar o box dele no lugar da retirada. */
    record Banca(long id, String nome, long associadoId) {
    }

    /**
     * {@code chave} no formato do padrão do Pix; {@code tipo}: ALEATORIA, EMAIL, TELEFONE, CPF ou CNPJ; titular e
     * cidade como vão no Pix Copia e Cola.
     */
    record Pix(String chave, String tipo, String titular, String cidade) {
    }
}
