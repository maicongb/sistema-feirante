package br.org.associacaofeirantes.shared.util;

import java.text.Normalizer;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * F2-S8 (C-7): nome do recebedor e cidade do Pix com valor. Na gravação, só letras (com ou sem acento), números,
 * espaço, ponto e hífen. No código, sem acento nem cedilha, porque o padrão usa só os caracteres básicos e há banco que
 * recusa acento.
 */
public final class TextoDoPix {

    private static final Pattern PERMITIDO = Pattern.compile("^[A-Za-z0-9 .\\-]+$");

    private TextoDoPix() {
    }

    /** Tira espaços das pontas e junta os repetidos; vazio vira vazio. */
    public static Optional<String> limpar(String entrada) {
        if (entrada == null) {
            return Optional.empty();
        }
        String limpo = entrada.trim().replaceAll("\\s+", " ");
        return limpo.isEmpty() ? Optional.empty() : Optional.of(limpo);
    }

    /** Só letras, números, espaço, ponto e hífen (acentos e cedilha valem). */
    public static boolean aceito(String texto) {
        return texto != null && !texto.isBlank() && PERMITIDO.matcher(semAcento(texto)).matches();
    }

    /** Como vai no código: sem acento e sem cedilha, espaços juntados, cortado no tamanho do campo. */
    public static String paraOCodigo(String texto, int tamanhoMaximo) {
        String limpo = semAcento(limpar(texto).orElse("")).replaceAll("[^A-Za-z0-9 .\\-]", "").trim();
        return limpo.length() <= tamanhoMaximo ? limpo : limpo.substring(0, tamanhoMaximo).trim();
    }

    private static String semAcento(String texto) {
        return Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    }
}
