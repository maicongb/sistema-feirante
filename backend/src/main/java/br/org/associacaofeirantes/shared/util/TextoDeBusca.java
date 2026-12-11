package br.org.associacaofeirantes.shared.util;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Forma de busca de um nome: minúsculas, sem acentos e com espaços únicos (RN-VIT-06). Vale para a coluna
 * {@code nome_busca} e para o termo digitado, assim "maca" encontra "Maçã".
 */
public final class TextoDeBusca {

    private static final Pattern MARCAS = Pattern.compile("\\p{M}+");
    private static final Pattern ESPACOS = Pattern.compile("\\s+");

    private TextoDeBusca() {
    }

    public static String normalizar(String texto) {
        String semAcento = MARCAS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("");
        return ESPACOS.matcher(semAcento.toLowerCase(Locale.ROOT)).replaceAll(" ").trim();
    }

    /** Padrão "contém" para {@code LIKE ... ESCAPE '\'}, com % e _ do usuário tratados como texto. */
    public static String padraoContem(String termoNormalizado) {
        String escapado = termoNormalizado.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escapado + "%";
    }
}
