package br.org.associacaofeirantes.arquivo.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** F2-S6 (C-8): o PDF é conferido pelo conteúdo, nunca pela extensão. */
class ConferenciaDePdfTest {

    private static byte[] bytes(String texto) {
        return texto.getBytes(StandardCharsets.ISO_8859_1);
    }

    static byte[] pdfMinimo() {
        return bytes("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n");
    }

    @Test
    void aceitaPdfComFimNoUltimoKb() {
        assertThat(ConferenciaDePdf.ehPdf(pdfMinimo())).isTrue();
        assertThat(ConferenciaDePdf.ehPdf(bytes("%PDF-1.7\n%%EOF"))).isTrue();
        byte[] comSobraNoFim = Arrays.copyOf(pdfMinimo(), pdfMinimo().length + 1000);
        assertThat(ConferenciaDePdf.ehPdf(comSobraNoFim)).as("até 1 KB depois do %%EOF").isTrue();
    }

    @Test
    void recusaOQueNaoComecaComoPdf() {
        assertThat(ConferenciaDePdf.ehPdf(null)).isFalse();
        assertThat(ConferenciaDePdf.ehPdf(new byte[0])).isFalse();
        assertThat(ConferenciaDePdf.ehPdf(bytes("não sou um PDF %%EOF"))).isFalse();
        assertThat(ConferenciaDePdf.ehPdf(bytes(" %PDF-1.4\n%%EOF"))).as("começo deslocado").isFalse();
        assertThat(ConferenciaDePdf.ehPdf(bytes("ÿØÿà JFIF %%EOF"))).as("foto JPEG").isFalse();
        assertThat(ConferenciaDePdf.ehPdf(bytes("MZ\u0090\u0000 %PDF-1.4 %%EOF"))).as("executável").isFalse();
    }

    @Test
    void recusaPdfCortadoNoMeio() {
        byte[] pdf = pdfMinimo();
        assertThat(ConferenciaDePdf.ehPdf(Arrays.copyOf(pdf, pdf.length - 8))).isFalse();
        assertThat(ConferenciaDePdf.ehPdf(Arrays.copyOf(pdf, pdf.length + 1100))).as("fim longe demais").isFalse();
        assertThat(ConferenciaDePdf.ehPdf(bytes("%PDF-"))).isFalse();
    }
}
