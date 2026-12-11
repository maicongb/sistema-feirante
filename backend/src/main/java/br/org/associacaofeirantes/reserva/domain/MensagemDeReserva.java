package br.org.associacaofeirantes.reserva.domain;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

/** Texto sugerido para o feirante avisar o cliente pelo WhatsApp (RN-RES-05). Montado no servidor (P-5). */
public final class MensagemDeReserva {

    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("EEEE, dd/MM",
            Locale.forLanguageTag("pt-BR"));

    private MensagemDeReserva() {
    }

    public record Item(String nome, String quantidade) {
    }

    /** Nulo quando não há o que avisar (reserva ainda pendente, concluída, expirada ou encerrada). */
    public static String para(EstadoReserva estado, String clienteNome, String banca, String codigo, LocalDate dia,
            String horario, List<Item> itens) {
        if (estado == EstadoReserva.CONFIRMADA) {
            String lista = itens.stream().map(i -> i.quantidade() + " de " + i.nome())
                    .collect(Collectors.joining(", "));
            return "Olá, " + primeiroNome(clienteNome) + "! Sua reserva " + codigo + " na banca " + banca
                    + " foi confirmada para " + DIA.format(dia) + ", às " + horario + ": " + lista
                    + ". Pode retirar na banca.";
        }
        if (estado == EstadoReserva.RECUSADA) {
            return "Olá, " + primeiroNome(clienteNome) + "! Infelizmente não conseguimos atender sua reserva "
                    + codigo + " na banca " + banca + ". Obrigado pelo interesse.";
        }
        return null;
    }

    private static String primeiroNome(String nome) {
        String limpo = nome == null ? "" : nome.trim();
        int espaco = limpo.indexOf(' ');
        return espaco > 0 ? limpo.substring(0, espaco) : limpo;
    }
}
