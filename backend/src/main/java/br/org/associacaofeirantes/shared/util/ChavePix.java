package br.org.associacaofeirantes.shared.util;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * F2-S8: reconhece a chave Pix da associação, que a configuração guarda como texto livre (S6), e a escreve como o
 * padrão do Pix pede dentro do código Copia e Cola. O que não é reconhecido fica de fora: o Pix com valor desliga e a
 * configuração mostra o motivo (C-6). Telefone só com {@code +55}: sem ele, 11 números se confundem com CPF.
 */
public final class ChavePix {

    public enum Tipo { ALEATORIA, EMAIL, TELEFONE, CPF, CNPJ }

    /** A chave reconhecida, no formato do padrão. */
    public record Reconhecida(Tipo tipo, String valor) {
    }

    private static final int TAMANHO_MAXIMO = 77;
    private static final Pattern ALEATORIA =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    private static final Pattern EMAIL =
            Pattern.compile("^[a-z0-9._%+-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$");
    private static final Pattern CPF_COM_MASCARA = Pattern.compile("^[0-9.\\- ]+$");
    private static final Pattern CNPJ_COM_MASCARA = Pattern.compile("^[0-9./\\- ]+$");

    private ChavePix() {
    }

    public static Optional<Reconhecida> reconhecer(String entrada) {
        if (entrada == null || entrada.isBlank()) {
            return Optional.empty();
        }
        String chave = entrada.trim();
        String minusculas = chave.toLowerCase(Locale.ROOT);
        if (ALEATORIA.matcher(minusculas).matches()) {
            return Optional.of(new Reconhecida(Tipo.ALEATORIA, minusculas));
        }
        if (chave.contains("@")) {
            return minusculas.length() <= TAMANHO_MAXIMO && EMAIL.matcher(minusculas).matches()
                    ? Optional.of(new Reconhecida(Tipo.EMAIL, minusculas))
                    : Optional.empty();
        }
        if (chave.startsWith("+")) {
            if (!chave.startsWith("+55") || !chave.substring(1).matches("[0-9()\\- ]+")) {
                return Optional.empty();
            }
            // A chave de telefone é de celular: +55, DDD e 9 números.
            return Telefone.normalizar(chave).filter(t -> t.length() == 14)
                    .map(t -> new Reconhecida(Tipo.TELEFONE, t));
        }
        String digitos = chave.replaceAll("\\D", "");
        if (digitos.length() == 14 && CNPJ_COM_MASCARA.matcher(chave).matches() && cnpjValido(digitos)) {
            return Optional.of(new Reconhecida(Tipo.CNPJ, digitos));
        }
        if (digitos.length() == 11 && CPF_COM_MASCARA.matcher(chave).matches() && cpfValido(digitos)) {
            return Optional.of(new Reconhecida(Tipo.CPF, digitos));
        }
        return Optional.empty();
    }

    /**
     * Pix da banca: a chave para a auditoria, sem mostrar tudo. Ficam os 3 primeiros e os 2 últimos caracteres
     * (por exemplo {@code 123******09}); chave curta vira só asteriscos.
     */
    public static String mascarar(String chave) {
        if (chave == null) {
            return null;
        }
        if (chave.length() <= 8) {
            return "*".repeat(chave.length());
        }
        return chave.substring(0, 3) + "*".repeat(chave.length() - 5) + chave.substring(chave.length() - 2);
    }

    static boolean cpfValido(String d) {
        if (d.chars().distinct().count() == 1) {
            return false;
        }
        return digito(d, 9, 10) == d.charAt(9) - '0' && digito(d, 10, 11) == d.charAt(10) - '0';
    }

    private static int digito(String d, int quantos, int pesoInicial) {
        int soma = 0;
        for (int i = 0; i < quantos; i++) {
            soma += (d.charAt(i) - '0') * (pesoInicial - i);
        }
        int resto = (soma * 10) % 11;
        return resto == 10 ? 0 : resto;
    }

    static boolean cnpjValido(String d) {
        if (d.chars().distinct().count() == 1) {
            return false;
        }
        int[] pesos1 = {5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2};
        int[] pesos2 = {6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2};
        return digitoCnpj(d, pesos1) == d.charAt(12) - '0' && digitoCnpj(d, pesos2) == d.charAt(13) - '0';
    }

    private static int digitoCnpj(String d, int[] pesos) {
        int soma = 0;
        for (int i = 0; i < pesos.length; i++) {
            soma += (d.charAt(i) - '0') * pesos[i];
        }
        int resto = soma % 11;
        return resto < 2 ? 0 : 11 - resto;
    }
}
