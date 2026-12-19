package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/** US-13 (critérios 8 a 16 e 13 da S6). */
class GeracaoMensalidadesIT extends CobrancaBase {

    private static final String PREVIA = ADMIN + "/mensalidades/previa?competencia=";

    @Test
    void geraUmaMensalidadePorAssociadoComASomaDosBoxesEOVencimentoConfigurado() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1", "A2");
        long jose = associadoComBoxes("José", "11987654322", "B1");
        definirValorDoBox("A2", "50.25");

        gerar(competenciaAtual()).andExpect(status().isOk())
                .andExpect(jsonPath("$.criadas").value(2)).andExpect(jsonPath("$.ignoradas").value(0));

        assertThat(valor(maria)).isEqualByComparingTo("150.25");
        assertThat(valor(jose)).isEqualByComparingTo("100.00");
        YearMonth mes = YearMonth.now(FUSO);
        // Usa primeiro, paga depois: a mensalidade do mês vence no dia configurado do mês seguinte.
        assertThat(jdbc.queryForObject("SELECT vencimento FROM lancamento WHERE associado_id = ?", LocalDate.class,
                maria)).isEqualTo(mes.plusMonths(1).atDay(10));
        assertThat(jdbc.queryForObject("SELECT competencia FROM lancamento WHERE associado_id = ?", LocalDate.class,
                maria)).isEqualTo(mes.atDay(1));
        assertThat(jdbc.queryForObject("SELECT descricao FROM lancamento WHERE associado_id = ?", String.class,
                maria)).isEqualTo(String.format("Mensalidade %02d/%d", mes.getMonthValue(), mes.getYear()));
        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE associado_id = ?", String.class, maria))
                .isEqualTo("EM_ABERTO");
    }

    @Test
    void boxInativoOuSemVinculoAbertoNaoCobra() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1", "A2");
        jdbc.update("UPDATE box SET ativo = false WHERE numero = 'A2'");
        long jose = associadoComBoxes("José", "11987654322", "B1");
        apagar(ADMIN + "/boxes/" + idDoBox("B1") + "/vinculo", tokenDiretoria()).andExpect(status().isNoContent());

        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(1))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].motivo").value("SEM_BOX"));
        assertThat(valor(maria)).isEqualByComparingTo("100.00");
        assertThat(contarDe(jose)).isZero();
    }

    @Test
    void gerarDuasVezesNaoDuplicaERespondeJaGerada() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(1));

        gerar(competenciaAtual()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(0))
                .andExpect(jsonPath("$.ignoradas").value(1))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].motivo").value("JA_GERADA"))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].quantidade").value(1));
        assertThat(contarDe(maria)).isEqualTo(1);
    }

    @Test
    void suspensoSemBoxEIsentoNaoRecebemEAtivoEInadimplenteSim() throws Exception {
        configurar("100.00", 10);
        long ativo = associadoComBoxes("Ativo", "11987654321", "A1");
        long suspenso = associadoComBoxes("Suspenso", "11987654322", "B1");
        long semBox = associadoComBoxes("Sem box", "11987654323");
        long isento = associadoComBoxes("Isento", "11987654324", "C1");
        long inadimplente = associadoComBoxes("Inadimplente", "11987654325", "D1");
        definirValorDoBox("C1", "0");
        mudarStatus(suspenso, "suspenso").andExpect(status().isOk());
        jdbc.update("UPDATE associado SET status = 'inadimplente' WHERE id = ?", inadimplente);

        gerar(competenciaAtual()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(2))
                .andExpect(jsonPath("$.ignoradas").value(3))
                .andExpect(jsonPath("$.ignoradasPorMotivo.length()").value(3));
        assertThat(contarDe(ativo)).isEqualTo(1);
        assertThat(contarDe(inadimplente)).isEqualTo(1);
        assertThat(contarDe(suspenso) + contarDe(semBox) + contarDe(isento)).isZero();
    }

    @Test
    void semConfiguracaoMinimaPreviaEGeracaoDao422ENadaECriado() throws Exception {
        associadoComBoxes("Maria", "11987654321", "A1");
        gerar(competenciaAtual()).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("CONFIGURACAO_INCOMPLETA"))
                .andExpect(jsonPath("$.faltando.length()").value(2))
                .andExpect(jsonPath("$.detail").value(containsString("valor padrão")));
        buscar(PREVIA + competenciaAtual(), tokenDiretoria()).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("CONFIGURACAO_INCOMPLETA"));
        assertThat(contar("lancamento")).isZero();

        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":100}").andExpect(status().isOk());
        gerar(competenciaAtual()).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.faltando[0]").value("diaVencimento"));
        assertThat(contar("lancamento")).isZero();
    }

    @Test
    void competenciaForaDaFaixaOuInvalidaEhRecusada() throws Exception {
        configurar("100.00", 10);
        YearMonth atual = YearMonth.now(FUSO);
        // PP-2: o mês que vem ainda não foi usado, então não se gera.
        gerar(atual.plusMonths(1).toString()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.competencia").exists());
        gerar(atual.plusMonths(2).toString()).andExpect(status().isBadRequest());
        gerar(atual.minusMonths(13).toString()).andExpect(status().isBadRequest());
        gerar("dezembro").andExpect(status().isBadRequest());
        postar(ADMIN + "/mensalidades/geracao", tokenDiretoria(), "{}").andExpect(status().isBadRequest());
        gerar(atual.toString()).andExpect(status().isOk());
        gerar(atual.minusMonths(12).toString()).andExpect(status().isOk());
    }

    /** Q-5: mês de dois meses atrás (vencido no mês passado) cria lançamentos já vencidos. */
    @Test
    void competenciaPassadaCriaLancamentosJaVencidos() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        gerar(YearMonth.now(FUSO).minusMonths(2).toString()).andExpect(jsonPath("$.criadas").value(1));
        buscar(ADMIN + "/lancamentos?associadoId=" + maria, tokenDiretoria())
                .andExpect(jsonPath("$.content[0].vencido").value(true));
    }

    @Test
    void previaTrazOsMesmosNumerosDaGeracaoENaoGravaNada() throws Exception {
        configurar("100.00", 12);
        associadoComBoxes("Maria", "11987654321", "A1", "A2");
        associadoComBoxes("José", "11987654322", "B1");
        long suspenso = associadoComBoxes("Susp", "11987654323", "C1");
        mudarStatus(suspenso, "suspenso").andExpect(status().isOk());

        buscar(PREVIA + competenciaAtual(), tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.associadosAbrangidos").value(2))
                .andExpect(jsonPath("$.valorTotal").value(300.0))
                .andExpect(jsonPath("$.jaGeradas").value(0))
                .andExpect(jsonPath("$.vencimento").value(YearMonth.now(FUSO).plusMonths(1).atDay(12).toString()))
                .andExpect(jsonPath("$.vencimentoJaPassou").value(false))
                .andExpect(jsonPath("$.mesAindaNaoTerminou").value(true))
                .andExpect(jsonPath("$.ignoradasPorMotivo[0].motivo").value("SUSPENSO"));
        assertThat(contar("lancamento")).isZero();
        assertThat(contar("auditoria WHERE acao = 'MENSALIDADES_GERADAS'")).isZero();

        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(2));
        buscar(PREVIA + competenciaAtual(), tokenDiretoria())
                .andExpect(jsonPath("$.associadosAbrangidos").value(0)).andExpect(jsonPath("$.jaGeradas").value(2));
    }

    /** Critério 16: cancelar e gerar de novo cria a mensalidade com o valor atual. */
    @Test
    void cancelarEGerarDeNovoUsaOValorAtual() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        gerar(competenciaAtual());
        long antigo = lancamentoDe(maria);
        configurar("130.00", 10);
        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(0));

        postar(ADMIN + "/lancamentos/" + antigo + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(1));
        assertThat(jdbc.queryForObject("SELECT valor FROM lancamento WHERE associado_id = ? AND estado = 'EM_ABERTO'",
                BigDecimal.class, maria)).isEqualByComparingTo("130.00");
        assertThat(contarDe(maria)).isEqualTo(2);
    }

    /** Critério 11: duas gerações ao mesmo tempo resultam em um lançamento por associado. */
    @Test
    void duasGeracoesSimultaneasNaoDuplicam() throws Exception {
        configurar("100.00", 10);
        for (int i = 0; i < 12; i++) {
            associadoComBoxes("Associado " + i, "119876543" + String.format("%02d", i), "X" + i);
        }
        String token = tokenDiretoria();
        String competencia = competenciaAtual();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch largada = new CountDownLatch(1);
        List<Callable<Integer>> tarefas = new ArrayList<>();
        for (int i = 0; i < 2; i++) {
            tarefas.add(() -> {
                largada.await();
                String corpo = postar(ADMIN + "/mensalidades/geracao", token, json("competencia", competencia))
                        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
                return com.jayway.jsonpath.JsonPath.<Integer>read(corpo, "$.criadas");
            });
        }
        List<Future<Integer>> futuros = new ArrayList<>();
        tarefas.forEach(t -> futuros.add(pool.submit(t)));
        largada.countDown();
        int criadas = 0;
        for (Future<Integer> f : futuros) {
            criadas += f.get();
        }
        pool.shutdown();
        assertThat(criadas).isEqualTo(12);
        assertThat(contar("lancamento")).isEqualTo(12);
    }

    /** FI-S2, pronto 4: com box em dois lugares, "mensal por box" soma os dois, como antes (DI-5). */
    @Test
    void boxEmDoisLugaresComMesmoNumeroSomaOsDois() throws Exception {
        configurar("130.00", 10);
        String token = tokenDiretoria();
        long samambaia = Long.parseLong(lerCampo(postar(ADMIN + "/lugares", token, json("nome", "Samambaia")), "$.id"));
        long estadio = Long.parseLong(lerCampo(postar(ADMIN + "/lugares", token, json("nome", "Estádio")), "$.id"));
        long setorSamambaia = Long.parseLong(lerCampo(postar(ADMIN + "/setores", token,
                "{\"nome\":\"Setor B\",\"localId\":" + samambaia + "}"), "$.id"));
        long setorEstadio = Long.parseLong(lerCampo(postar(ADMIN + "/setores", token,
                "{\"nome\":\"Setor B\",\"localId\":" + estadio + "}"), "$.id"));
        long maria = cadastrar("Maria", "11987654321", "483915");
        vincular(token, criarBox(token, "12", setorSamambaia), maria).andExpect(status().isCreated());
        vincular(token, criarBox(token, "12", setorEstadio), maria).andExpect(status().isCreated());

        gerar(competenciaAtual()).andExpect(status().isOk()).andExpect(jsonPath("$.criadas").value(1));

        assertThat(valor(maria)).isEqualByComparingTo("260.00");
    }

    private BigDecimal valor(long associado) {
        return jdbc.queryForObject("SELECT valor FROM lancamento WHERE associado_id = ?", BigDecimal.class,
                associado);
    }

    private long contarDe(long associado) {
        return jdbc.queryForObject("SELECT count(*) FROM lancamento WHERE associado_id = ?", Long.class, associado);
    }
}
