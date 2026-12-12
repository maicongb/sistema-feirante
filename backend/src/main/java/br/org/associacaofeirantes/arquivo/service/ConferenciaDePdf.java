package br.org.associacaofeirantes.arquivo.service;

import java.nio.charset.StandardCharsets;

/**
 * Confere pelo conteúdo que o arquivo é um PDF inteiro (F2-S6, C-8): começa com {@code %PDF-} e tem {@code %%EOF}
 * no último 1 KB, onde os leitores de PDF procuram o fim. Recusa o que não é PDF (uma foto ou um executável com o nome
 * trocado) e o PDF cortado no meio do envio. Não abre nem interpreta o PDF: o documento sempre baixa (DF-10).
 */
final class ConferenciaDePdf {

    private static final byte[] COMECO = "%PDF-".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] FIM = "%%EOF".getBytes(StandardCharsets.US_ASCII);
    private static final int JANELA_DO_FIM = 1024;

    private ConferenciaDePdf() {
    }

    static boolean ehPdf(byte[] conteudo) {
        if (conteudo == null || conteudo.length < COMECO.length + FIM.length) {
            return false;
        }
        for (int i = 0; i < COMECO.length; i++) {
            if (conteudo[i] != COMECO[i]) {
                return false;
            }
        }
        int inicio = Math.max(COMECO.length, conteudo.length - JANELA_DO_FIM);
        for (int i = conteudo.length - FIM.length; i >= inicio; i--) {
            if (comecaEm(conteudo, i)) {
                return true;
            }
        }
        return false;
    }

    private static boolean comecaEm(byte[] conteudo, int posicao) {
        for (int j = 0; j < FIM.length; j++) {
            if (conteudo[posicao + j] != FIM[j]) {
                return false;
            }
        }
        return true;
    }
}
