package br.org.associacaofeirantes.cobranca.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Collator;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Planilha do mês para o contador (F2-S7, US-51). CSV que o Excel em português abre com os acentos certos: BOM
 * UTF-8, separador {@code ;}, fim de linha CRLF, valores com vírgula e datas dd/mm/aaaa. Sem telefone, sem
 * observação da baixa e sem quem deu a baixa (C-6). Texto que começa como fórmula ganha um apóstrofo (P-2). A coluna
 * "Referente a" é o mês do serviço da mensalidade (a competência), vazia na taxa (plano da cobrança pós-paga, seção
 * 11).
 */
public final class PlanilhaCsv {

    public static final byte[] BOM = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};

    public static final List<String> CABECALHO = List.of("Nome", "Box", "Tipo", "Descrição", "Referente a",
            "Vencimento", "Valor", "Situação", "Data da baixa", "Forma da baixa");

    private static final String SEPARADOR = ";";
    private static final String FIM_DE_LINHA = "\r\n";
    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter MES = DateTimeFormatter.ofPattern("MM/yyyy");
    private static final Locale PORTUGUES = Locale.forLanguageTag("pt-BR");

    private PlanilhaCsv() {
    }

    /**
     * Um lançamento do mês. {@code tipo} é o gravado ({@code MENSALIDADE} ou {@code TAXA}); {@code competencia} é o
     * primeiro dia do mês, nulo na taxa; {@code pagoEm} e {@code forma} só no pago.
     */
    public record Linha(long id, String nome, List<String> boxes, String tipo, String descricao,
            LocalDate competencia, LocalDate vencimento, BigDecimal valor, EstadoLancamento estado, boolean vencido,
            LocalDate pagoEm, FormaPagamento forma) {
    }

    /** O arquivo inteiro, com o BOM: cabeçalho e uma linha por lançamento, por nome, vencimento e id. */
    public static byte[] gerar(List<Linha> linhas) {
        Collator collator = Collator.getInstance(PORTUGUES);
        List<Linha> ordenadas = new ArrayList<>(linhas);
        ordenadas.sort(Comparator.comparing((Linha l) -> l.nome() == null ? "" : l.nome(), collator)
                .thenComparing(Linha::vencimento).thenComparingLong(Linha::id));
        StringBuilder csv = new StringBuilder();
        csv.append(linha(CABECALHO));
        for (Linha l : ordenadas) {
            csv.append(linha(List.of(texto(l.nome()), texto(String.join(", ", l.boxes())), tipo(l.tipo()),
                    texto(l.descricao()), l.competencia() == null ? "" : l.competencia().format(MES),
                    l.vencimento().format(DATA), valor(l.valor()), situacao(l.estado(), l.vencido()),
                    l.pagoEm() == null ? "" : l.pagoEm().format(DATA), forma(l.forma()))));
        }
        byte[] corpo = csv.toString().getBytes(StandardCharsets.UTF_8);
        byte[] arquivo = new byte[BOM.length + corpo.length];
        System.arraycopy(BOM, 0, arquivo, 0, BOM.length);
        System.arraycopy(corpo, 0, arquivo, BOM.length, corpo.length);
        return arquivo;
    }

    /** "cobranca-2026-12.csv". */
    public static String nomeDoArquivo(YearMonth mes) {
        return "cobranca-" + mes + ".csv";
    }

    /** 1234.5 → "1234,50": vírgula decimal e sem separador de milhar (C-8). */
    static String valor(BigDecimal valor) {
        return valor.setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',');
    }

    static String situacao(EstadoLancamento estado, boolean vencido) {
        return switch (estado) {
            case PAGO -> "Pago";
            case CANCELADO -> "Cancelado";
            case EM_ABERTO -> vencido ? "Vencido" : "Em aberto";
        };
    }

    static String forma(FormaPagamento forma) {
        if (forma == null) {
            return "";
        }
        return switch (forma) {
            case PIX -> "Pix";
            case DINHEIRO -> "Dinheiro";
            case BOLETO -> "Boleto";
            case OUTRO -> "Outro";
        };
    }

    private static String tipo(String tipo) {
        return "MENSALIDADE".equals(tipo) ? "Mensalidade" : "Taxa";
    }

    /**
     * Texto digitado por alguém (nome, descrição, box): quebra de linha vira espaço e o que começa com {@code =},
     * {@code +}, {@code -}, {@code @}, tabulação ou retorno ganha um apóstrofo, para o Excel não executar (P-2).
     */
    static String texto(String valor) {
        if (valor == null || valor.isEmpty()) {
            return "";
        }
        String limpo = valor.replace("\r\n", " ").replace('\n', ' ').replace('\r', ' ');
        char primeiro = valor.charAt(0);
        if (primeiro == '=' || primeiro == '+' || primeiro == '-' || primeiro == '@' || primeiro == '\t'
                || primeiro == '\r') {
            return "'" + limpo;
        }
        return limpo;
    }

    /** Todos os campos entre aspas, com as aspas internas dobradas. */
    private static String linha(List<String> campos) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < campos.size(); i++) {
            if (i > 0) {
                sb.append(SEPARADOR);
            }
            sb.append('"').append(campos.get(i).replace("\"", "\"\"")).append('"');
        }
        return sb.append(FIM_DE_LINHA).toString();
    }
}
