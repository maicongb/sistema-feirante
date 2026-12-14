package br.org.associacaofeirantes.shared.util;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;

/**
 * F2-S8 (US-48): código Pix "Copia e Cola" estático com valor, no padrão BR Code do Banco Central
 * (EMV de QR Code para pagamento). Sem banco no meio: o código só leva a chave, o recebedor, a cidade, o valor e o
 * identificador; ninguém confirma o pagamento por ele (D2). Cada campo é ID (2 dígitos), tamanho (2 dígitos) e valor.
 * Serve à mensalidade da associação (identificador {@code LANC<id>}) e à reserva paga no Pix da banca
 * ({@code RES<código>}, docs/pix-da-banca.md).
 */
public final class PixCopiaECola {

    static final String GUI_PIX = "br.gov.bcb.pix";
    static final int TAMANHO_NOME = 25;
    static final int TAMANHO_CIDADE = 15;
    static final int TAMANHO_IDENTIFICADOR = 25;

    private PixCopiaECola() {
    }

    /**
     * Código com valor. {@code chave} já no formato do padrão ({@code ChavePix}); nome e cidade como foram digitados,
     * que saem sem acento e cortados no tamanho do campo; {@code identificador} só letras e números, até 25.
     */
    public static String gerar(String chave, String nomeRecebedor, String cidade, BigDecimal valor,
            String identificador) {
        if (valor == null || valor.signum() <= 0) {
            throw new IllegalArgumentException("O valor do Pix precisa ser maior que zero.");
        }
        return montar(chave, TextoDoPix.paraOCodigo(nomeRecebedor, TAMANHO_NOME),
                TextoDoPix.paraOCodigo(cidade, TAMANHO_CIDADE), valor.setScale(2, RoundingMode.UNNECESSARY),
                identificador);
    }

    /** Monta os campos na ordem do manual e põe o CRC no fim. Sem valor, o campo 54 fica de fora (exemplo do manual). */
    static String montar(String chave, String nome, String cidade, BigDecimal valor, String identificador) {
        exigir(chave != null && !chave.isBlank(), "chave");
        exigir(nome != null && !nome.isBlank() && nome.length() <= TAMANHO_NOME, "nome do recebedor");
        exigir(cidade != null && !cidade.isBlank() && cidade.length() <= TAMANHO_CIDADE, "cidade");
        exigir(identificador.equals("***") || identificador.matches("[A-Za-z0-9]{1," + TAMANHO_IDENTIFICADOR + "}"),
                "identificador");
        StringBuilder codigo = new StringBuilder()
                .append(campo("00", "01"))
                .append(campo("26", campo("00", GUI_PIX) + campo("01", chave)))
                .append(campo("52", "0000"))
                .append(campo("53", "986"));
        if (valor != null) {
            codigo.append(campo("54", valor.toPlainString()));
        }
        codigo.append(campo("58", "BR"))
                .append(campo("59", nome))
                .append(campo("60", cidade))
                .append(campo("62", campo("05", identificador)))
                .append("6304");
        return codigo + crc16(codigo.toString());
    }

    /** CRC16-CCITT-FALSE (polinômio 0x1021, início 0xFFFF), em 4 dígitos hexadecimais maiúsculos. */
    static String crc16(String texto) {
        int crc = 0xFFFF;
        for (byte b : texto.getBytes(StandardCharsets.UTF_8)) {
            crc ^= (b & 0xFF) << 8;
            for (int i = 0; i < 8; i++) {
                crc = (crc & 0x8000) != 0 ? (crc << 1) ^ 0x1021 : crc << 1;
                crc &= 0xFFFF;
            }
        }
        return String.format("%04X", crc);
    }

    private static String campo(String id, String valor) {
        if (valor.length() > 99) {
            throw new IllegalArgumentException("Campo " + id + " passa de 99 caracteres.");
        }
        return id + String.format("%02d", valor.length()) + valor;
    }

    private static void exigir(boolean condicao, String nome) {
        if (!condicao) {
            throw new IllegalArgumentException("Pix com valor sem " + nome + " válido.");
        }
    }
}
