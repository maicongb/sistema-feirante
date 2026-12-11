package br.org.associacaofeirantes.comunicado.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Regra pura de vigência (RN de comunicados, plano S8 seção 6.1). Sem banco e sem relógio próprio: quem chama
 * passa o "agora". A validade é uma data: vale durante o dia inteiro, então o limite gravado é o início do dia
 * seguinte no fuso da feira, e o comunicado só vence nesse instante (limite exclusivo).
 */
public final class VigenciaDoComunicado {

    private VigenciaDoComunicado() {
    }

    /** Retirado vale mais que vencido; sem validade vale até ser retirado. */
    public static SituacaoDoComunicado situacao(boolean ativo, Instant validoAte, Instant agora) {
        if (!ativo) {
            return SituacaoDoComunicado.RETIRADO;
        }
        if (validoAte != null && !agora.isBefore(validoAte)) {
            return SituacaoDoComunicado.VENCIDO;
        }
        return SituacaoDoComunicado.VIGENTE;
    }

    /** Instante gravado para a data digitada: 00:00 do dia seguinte no fuso da feira. Nulo continua nulo. */
    public static Instant limiteDaData(LocalDate ultimoDia, ZoneId fuso) {
        return ultimoDia == null ? null : ultimoDia.plusDays(1).atStartOfDay(fuso).toInstant();
    }

    /** A data que a Diretoria digitou (o último dia de validade), recuperada do limite gravado. */
    public static LocalDate ultimoDia(Instant validoAte, ZoneId fuso) {
        return validoAte == null ? null : validoAte.atZone(fuso).toLocalDate().minusDays(1);
    }

    /** A validade informada não pode estar no passado; "hoje" vale. */
    public static boolean dataJaPassou(LocalDate ultimoDia, Instant agora, ZoneId fuso) {
        return ultimoDia != null && ultimoDia.isBefore(agora.atZone(fuso).toLocalDate());
    }
}
