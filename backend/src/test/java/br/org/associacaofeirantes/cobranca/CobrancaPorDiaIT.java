package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/**
 * FI-S5: cobrança por dia de feira e por dia e lugar, com a conta detalhada guardada na mensalidade e mostrada à
 * Diretoria e ao feirante. O mês usado é o de dois meses atrás, para as datas já terem passado.
 */
class CobrancaPorDiaIT extends CobrancaBase {

    private static final String CONFIG = ADMIN + "/configuracao";
    private static final YearMonth MES = YearMonth.now(FUSO).minusMonths(2);

    private static List<LocalDate> datasDo(DayOfWeek dia) {
        List<LocalDate> datas = new ArrayList<>();
        for (LocalDate d = MES.atDay(1); !d.isAfter(MES.atEndOfMonth()); d = d.plusDays(1)) {
            if (d.getDayOfWeek() == dia) {
                datas.add(d);
            }
        }
        return datas;
    }

    /** Feira na segunda (lugar padrão) e na quinta (Samambaia). Devolve o id de Samambaia. */
    private long feiraNaSegundaENaQuinta(String token) throws Exception {
        long samambaia = Long.parseLong(lerCampo(postar(ADMIN + "/lugares", token,
                json("nome", "Estacionamento de Samambaia")).andExpect(status().isCreated()), "$.id"));
        colocar(ADMIN + "/feira/dias", token, "[{\"diaSemana\":1,\"abertura\":\"07:00\",\"fechamento\":\"13:00\","
                + "\"ativo\":true},{\"diaSemana\":4,\"abertura\":\"07:00\",\"fechamento\":\"13:00\",\"ativo\":true,"
                + "\"localId\":" + samambaia + "}]").andExpect(status().isOk());
        return samambaia;
    }

    private void participa(long associado, int diaSemana, LocalDate inicio) {
        jdbc.update("INSERT INTO participacao (associado_id, dia_semana, inicio) VALUES (?, ?, ?)", associado,
                diaSemana, inicio);
    }

    private void cancelar(LocalDate data) {
        jdbc.update("INSERT INTO feira_data_excecao (data, tipo, criado_em) VALUES (?, 'CANCELADA', now())", data);
    }

    private void porDia(String regra, String valorPorFeira) throws Exception {
        colocar(CONFIG, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":100.00,\"diaVencimento\":10,\"regraCobranca\":\""
                + regra + "\",\"valorPorFeira\":" + valorPorFeira + "}")
                .andExpect(status().isOk());
    }

    private BigDecimal valor(long associado) {
        return jdbc.queryForObject("SELECT valor FROM lancamento WHERE associado_id = ?", BigDecimal.class,
                associado);
    }

    private List<String> itens(long associado) {
        return jdbc.queryForList("""
                SELECT i.descricao FROM lancamento_item i JOIN lancamento l ON l.id = i.lancamento_id
                WHERE l.associado_id = ? ORDER BY i.ordem
                """, String.class, associado);
    }

    private static BigDecimal vezes(int quantidade, String valor) {
        return new BigDecimal(valor).multiply(BigDecimal.valueOf(quantidade));
    }

    @Test
    void porDiaContaAsDatasDoMesSemACanceladaComNaoVaiNoValorExato() throws Exception {
        String token = tokenDiretoria();
        feiraNaSegundaENaQuinta(token);
        long maria = cadastrar("Maria", "11987654321", "483915");
        long joao = cadastrar("João", "11987654322", "483915");
        participa(maria, 4, MES.atDay(1));
        participa(joao, 1, MES.atDay(1));
        participa(joao, 4, MES.atDay(1));
        List<LocalDate> quintas = datasDo(DayOfWeek.THURSDAY);
        List<LocalDate> segundas = datasDo(DayOfWeek.MONDAY);
        cancelar(quintas.get(1));
        // "Não vai" da Maria na última quinta: continua paga (DD-2).
        jdbc.update("INSERT INTO ausencia (associado_id, data, criado_em) VALUES (?, ?, now())", maria,
                quintas.getLast());
        porDia("POR_DIA", "32.50");

        buscar(ADMIN + "/mensalidades/previa?competencia=" + MES, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.regra").value("POR_DIA"))
                .andExpect(jsonPath("$.associadosAbrangidos").value(2));
        gerar(MES.toString()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(2));

        int quintasCobradas = quintas.size() - 1;
        // Valor exato, sem arredondar (pedido do usuário em 13/12/2026).
        assertThat(valor(maria)).isEqualByComparingTo(vezes(quintasCobradas, "32.50"));
        assertThat(valor(joao)).isEqualByComparingTo(vezes(quintasCobradas + segundas.size(), "32.50"));
        assertThat(itens(maria)).noneMatch(t -> t.startsWith("Arredondamento"));
        assertThat(itens(joao)).noneMatch(t -> t.startsWith("Arredondamento"));
        assertThat(itens(maria).getFirst()).startsWith("Quintas · Estacionamento de Samambaia (")
                .endsWith(quintasCobradas + " × R$ 32,50 = R$ "
                        + String.format(java.util.Locale.of("pt", "BR"), "%,.2f", vezes(quintasCobradas, "32.50")));
        assertThat(itens(maria)).contains(String.format("Feira de %02d/%02d cancelada: não cobrada",
                quintas.get(1).getDayOfMonth(), quintas.get(1).getMonthValue()));

        buscar(ADMIN + "/lancamentos?associadoId=" + maria, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].itens[0].descricao", startsWith("Quintas · ")))
                .andExpect(jsonPath("$.content[0].itens[1].valor").doesNotExist());
        buscar("/api/v1/feirante/lancamentos", tokenFeirante("11987654321", "483915")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].itens[0].descricao", startsWith("Quintas · ")));
    }

    @Test
    void diaMarcadoNoMeioDoMesContaSoDaliEmDianteESemDataNaoGera() throws Exception {
        String token = tokenDiretoria();
        feiraNaSegundaENaQuinta(token);
        long maria = cadastrar("Maria", "11987654321", "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        List<LocalDate> segundas = datasDo(DayOfWeek.MONDAY);
        participa(maria, 1, segundas.get(2));
        // José só começa no mês seguinte: nenhuma data conta.
        participa(jose, 4, MES.plusMonths(1).atDay(1));
        porDia("POR_DIA", "32.50");

        gerar(MES.toString()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].motivo").value("SEM_FEIRA_NO_MES"));
        assertThat(valor(maria)).isEqualByComparingTo(vezes(segundas.size() - 2, "32.50"));
        assertThat(itens(maria)).noneMatch(t -> t.startsWith("Arredondamento"));
        assertThat(contarDe(jose)).isZero();
    }

    @Test
    void porDiaEPorLugarUsaOValorDoLugarQuandoTem() throws Exception {
        String token = tokenDiretoria();
        long samambaia = feiraNaSegundaENaQuinta(token);
        colocar(ADMIN + "/lugares/" + samambaia + "/valor-por-feira", token, "{\"valorPorFeira\":40}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.valorPorFeira").value(40.0));
        long joao = cadastrar("João", "11987654322", "483915");
        participa(joao, 1, MES.atDay(1));
        participa(joao, 4, MES.atDay(1));
        porDia("POR_DIA_E_LOCAL", "32.50");

        gerar(MES.toString()).andExpect(jsonPath("$.criadas").value(1));
        // Uma mensalidade só no mês, com a soma dos dois lugares e uma linha para cada lugar na conta.
        BigDecimal esperado = vezes(datasDo(DayOfWeek.THURSDAY).size(), "40.00")
                .add(vezes(datasDo(DayOfWeek.MONDAY).size(), "32.50"));
        assertThat(contarDe(joao)).isEqualTo(1);
        assertThat(valor(joao)).isEqualByComparingTo(esperado);
        assertThat(itens(joao)).anyMatch(t -> t.startsWith("Quintas · Estacionamento de Samambaia")
                && t.contains("× R$ 40,00"));
        assertThat(itens(joao)).anyMatch(t -> t.startsWith("Segundas · Local da feira") && t.contains("× R$ 32,50"));

        colocar(ADMIN + "/lugares/" + samambaia + "/valor-por-feira", token, "{\"valorPorFeira\":null}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.valorPorFeira").doesNotExist());
        colocar(ADMIN + "/lugares/" + samambaia + "/valor-por-feira", token, "{\"valorPorFeira\":0}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.valorPorFeira").exists());
    }

    @Test
    void mensalPorBoxContinuaIgualEGanhaUmItemPorBox() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1", "A2");
        definirValorDoBox("A2", "50.25");

        gerar(MES.toString()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(valor(maria)).isEqualByComparingTo("150.25");
        assertThat(itens(maria)).containsExactly("Box A1: R$ 100,00", "Box A2: R$ 50,25");
        buscar(ADMIN + "/mensalidades/previa?competencia=" + MES, tokenDiretoria())
                .andExpect(jsonPath("$.regra").value("MENSAL_POR_BOX"));
    }

    @Test
    void porDiaSemValorPorFeiraERecusadoNaConfiguracao() throws Exception {
        colocar(CONFIG, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":100.00,\"diaVencimento\":10,"
                + "\"regraCobranca\":\"POR_DIA\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valorPorFeira", containsString("valor por feira")));
        colocar(CONFIG, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"diaVencimento\":10,\"regraCobranca\":\"OUTRA\",\"valorPorFeira\":30}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.regraCobranca").exists());

        // Valor padrão por box não é preciso na regra por dia; a regra omitida fica como está. Um app antigo que
        // ainda mande o campo do arredondamento (tirado em 13/12/2026) não é recusado: o campo é ignorado.
        colocar(CONFIG, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"diaVencimento\":10,\"regraCobranca\":\"POR_DIA\",\"valorPorFeira\":30,"
                + "\"arredondarParaBaixo\":true}").andExpect(status().isOk())
                .andExpect(jsonPath("$.regraCobranca").value("POR_DIA"))
                .andExpect(jsonPath("$.valorPorFeira").value(30.0))
                .andExpect(jsonPath("$.arredondarParaBaixo").doesNotExist());
        colocar(CONFIG, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"diaVencimento\":10,\"valorPorFeira\":30}").andExpect(status().isOk())
                .andExpect(jsonPath("$.regraCobranca").value("POR_DIA"));
        buscar(CONFIG, tokenDiretoria()).andExpect(jsonPath("$.regraCobranca").value("POR_DIA"));
    }

    @Test
    void geracaoPorDiaSemValorConfiguradoERecusadaEContinuaIdempotente() throws Exception {
        String token = tokenDiretoria();
        feiraNaSegundaENaQuinta(token);
        long maria = cadastrar("Maria", "11987654321", "483915");
        participa(maria, 4, MES.atDay(1));
        porDia("POR_DIA", "32.50");
        // Valor apagado direto no banco (a tela não deixa): a geração pede o valor em vez de inventar.
        jdbc.update("UPDATE configuracao_associacao SET valor_por_feira = NULL");
        gerar(MES.toString()).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail", containsString("valor por feira")));

        porDia("POR_DIA", "32.50");
        gerar(MES.toString()).andExpect(jsonPath("$.criadas").value(1));
        gerar(MES.toString()).andExpect(jsonPath("$.criadas").value(0))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].motivo").value("JA_GERADA"));
        assertThat(contarDe(maria)).isEqualTo(1);
        // 4 ou 5 quintas, conforme o mês, sempre no valor exato.
        List<String> conta = itens(maria);
        assertThat(conta).isNotEmpty();
        assertThat(conta.getFirst()).startsWith("Quintas");
        buscar(ADMIN + "/lancamentos?associadoId=" + maria, token).andExpect(jsonPath("$.content", hasSize(1)));
    }

    /** DI-3: ao cancelar uma data já cobrada, a Diretoria vê quantas estão em aberto e quais foram pagas. */
    @Test
    void mostraAsMensalidadesDoMesEmAbertoEPagas() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        associadoComBoxes("José", "11987654322", "B1");
        String token = tokenDiretoria();
        buscar(ADMIN + "/mensalidades/da-competencia?competencia=" + MES, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.emAberto").value(0)).andExpect(jsonPath("$.pagas", hasSize(0)));
        gerar(MES.toString()).andExpect(jsonPath("$.criadas").value(2));
        baixar(lancamentoDe(maria), hoje().toString(), "PIX").andExpect(status().isOk());

        buscar(ADMIN + "/mensalidades/da-competencia?competencia=" + MES, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.competencia").value(MES.toString()))
                .andExpect(jsonPath("$.emAberto").value(1))
                .andExpect(jsonPath("$.pagas", hasSize(1)))
                .andExpect(jsonPath("$.pagas[0].associadoNome").value("Maria"))
                .andExpect(jsonPath("$.pagas[0].valor").value(100.0));
        buscar(ADMIN + "/mensalidades/da-competencia?competencia=abril", token)
                .andExpect(status().isBadRequest());
        buscar(ADMIN + "/mensalidades/da-competencia?competencia=" + MES,
                tokenFeirante("11987654321", "483915")).andExpect(status().isForbidden());
    }

    private long contarDe(long associado) {
        return jdbc.queryForObject("SELECT count(*) FROM lancamento WHERE associado_id = ?", Long.class, associado);
    }
}
