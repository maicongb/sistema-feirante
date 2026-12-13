package br.org.associacaofeirantes.cobranca.domain;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Predicate;

/**
 * Mensalidade por dia de feira (FI-S5, seção 5 do plano da feira itinerante). Função pura, sem banco. Conta 1 feira
 * em cada data do mês em que a banca estava marcada para ir e que não foi cancelada. "Não vai" conta (DD-2). O total
 * pode ser arredondado para baixo até o real inteiro (DD-5, DI-4).
 */
public final class CalculoPorDia {

    private static final String[] PLURAL = {"Segundas", "Terças", "Quartas", "Quintas", "Sextas", "Sábados",
        "Domingos"};
    private static final String[] SINGULAR = {"Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"};
    private static final DateTimeFormatter DIA_MES = DateTimeFormatter.ofPattern("dd/MM");

    private CalculoPorDia() {
    }

    /** Uma data de feira do mês com o valor que vale nela (o do lugar ou o geral). */
    public record Feira(LocalDate data, String lugar, BigDecimal valor, boolean cancelada) {
    }

    /** {@code valor} e {@code itens} vêm preenchidos quando há mensalidade; senão {@code motivo} diz por quê. */
    public record Calculo(BigDecimal valor, Optional<MotivoIgnorada> motivo, List<ItemDaConta> itens) {
        public boolean gera() {
            return motivo.isEmpty();
        }
    }

    /**
     * @param feiras              as datas de feira do mês, em ordem
     * @param vai                 se a banca estava marcada para ir na data (dia da banca vigente naquela data)
     * @param arredondarParaBaixo arredonda o total para baixo até o real inteiro
     */
    public static Calculo calcular(List<Feira> feiras, Predicate<LocalDate> vai, boolean arredondarParaBaixo) {
        Map<Grupo, List<LocalDate>> grupos = new LinkedHashMap<>();
        List<LocalDate> canceladas = new ArrayList<>();
        for (Feira f : feiras) {
            if (!vai.test(f.data())) {
                continue;
            }
            if (f.cancelada()) {
                canceladas.add(f.data());
            } else {
                grupos.computeIfAbsent(new Grupo(f.data().getDayOfWeek().getValue(), f.lugar(),
                        f.valor().setScale(2)), g -> new ArrayList<>()).add(f.data());
            }
        }
        if (grupos.isEmpty()) {
            return new Calculo(BigDecimal.ZERO.setScale(2), Optional.of(MotivoIgnorada.SEM_FEIRA_NO_MES), List.of());
        }
        List<ItemDaConta> itens = new ArrayList<>();
        BigDecimal soma = BigDecimal.ZERO.setScale(2);
        for (Map.Entry<Grupo, List<LocalDate>> e : grupos.entrySet()) {
            Grupo g = e.getKey();
            List<LocalDate> datas = e.getValue();
            BigDecimal subtotal = g.valor().multiply(BigDecimal.valueOf(datas.size())).setScale(2);
            soma = soma.add(subtotal);
            String dia = (datas.size() == 1 ? SINGULAR : PLURAL)[g.diaSemana() - 1];
            String onde = g.lugar() == null ? "" : " · " + g.lugar();
            itens.add(new ItemDaConta(dia + onde + " (" + listaDeDatas(datas) + "): " + datas.size() + " × "
                    + ItemDaConta.dinheiro(g.valor()) + " = " + ItemDaConta.dinheiro(subtotal), subtotal));
        }
        for (LocalDate c : canceladas) {
            itens.add(new ItemDaConta("Feira de " + c.format(DIA_MES) + " cancelada: não cobrada", null));
        }
        BigDecimal total = soma;
        if (arredondarParaBaixo) {
            total = soma.setScale(0, RoundingMode.FLOOR).setScale(2);
            BigDecimal diferenca = total.subtract(soma);
            if (diferenca.signum() != 0) {
                itens.add(new ItemDaConta("Arredondamento: −" + ItemDaConta.dinheiro(diferenca.negate()),
                        diferenca));
            }
        }
        if (total.signum() <= 0) {
            return new Calculo(total, Optional.of(MotivoIgnorada.ISENTO), List.of());
        }
        return new Calculo(total, Optional.empty(), List.copyOf(itens));
    }

    /** "01, 08, 15, 22, 29/04": dias com dois dígitos e o mês no fim (as datas são do mesmo mês). */
    static String listaDeDatas(List<LocalDate> datas) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < datas.size(); i++) {
            if (i > 0) {
                sb.append(", ");
            }
            sb.append(String.format("%02d", datas.get(i).getDayOfMonth()));
        }
        return sb.append(String.format("/%02d", datas.getLast().getMonthValue())).toString();
    }

    private record Grupo(int diaSemana, String lugar, BigDecimal valor) {
        Grupo {
            Objects.requireNonNull(valor);
        }
    }
}
