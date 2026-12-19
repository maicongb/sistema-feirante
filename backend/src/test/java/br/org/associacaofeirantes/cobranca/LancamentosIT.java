package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import org.junit.jupiter.api.Test;

/** US-14 e listagem (critérios 17, 18 e 19 da S6). */
class LancamentosIT extends CobrancaBase {

    private static final String URL = ADMIN + "/lancamentos";

    @Test
    void taxaAvulsaNasceEmAbertoEPodeSerDeSuspensoEComVencimentoPassado() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        LocalDate ontem = hoje().minusDays(1);

        postar(URL, tokenDiretoria(), "{\"associadoId\":" + maria + ",\"descricao\":\"  Taxa de limpeza \","
                + "\"valor\":35.5,\"vencimento\":\"" + ontem + "\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tipo").value("TAXA")).andExpect(jsonPath("$.estado").value("EM_ABERTO"))
                .andExpect(jsonPath("$.descricao").value("Taxa de limpeza"))
                .andExpect(jsonPath("$.valor").value(35.5)).andExpect(jsonPath("$.vencido").value(true))
                .andExpect(jsonPath("$.competencia").doesNotExist())
                .andExpect(jsonPath("$.associadoNome").value("Maria"));
    }

    @Test
    void avulsaRecusaValorInvalidoDescricaoVaziaEAssociadoInexistente() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        String venc = hoje().plusDays(5).toString();
        for (String valor : new String[] {"0", "-1", "1.234"}) {
            postar(URL, tokenDiretoria(), "{\"associadoId\":" + maria + ",\"descricao\":\"x\",\"valor\":" + valor
                    + ",\"vencimento\":\"" + venc + "\"}").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.campos.valor").exists());
        }
        postar(URL, tokenDiretoria(), "{\"associadoId\":" + maria + ",\"descricao\":\" \",\"valor\":5,"
                + "\"vencimento\":\"" + venc + "\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.descricao").exists());
        postar(URL, tokenDiretoria(), "{\"associadoId\":" + maria + ",\"descricao\":\"" + "x".repeat(121)
                + "\",\"valor\":5,\"vencimento\":\"" + venc + "\"}").andExpect(status().isBadRequest());
        postar(URL, tokenDiretoria(), "{\"associadoId\":" + maria + ",\"descricao\":\"x\",\"valor\":5}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.vencimento").exists());
        postar(URL, tokenDiretoria(), "{\"associadoId\":999,\"descricao\":\"x\",\"valor\":5,\"vencimento\":\""
                + venc + "\"}").andExpect(status().isNotFound());
        assertThat(contar("lancamento")).isZero();
    }

    @Test
    void listaFiltraPorAssociadoEstadoECompetenciaPaginaEOrdenaPorVencimento() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        long jose = associadoComBoxes("José", "11987654322", "B1");
        // A mensalidade do mês atual vence no dia 10 do mês que vem (usa primeiro, paga depois).
        String atual = YearMonth.now(FUSO).toString();
        gerar(atual);
        long futura = avulsa(maria, "10", hoje().plusDays(60));
        long vencida = avulsa(maria, "20", hoje().minusDays(3));
        long paga = avulsa(jose, "30", hoje().minusDays(10));
        baixar(paga, hoje().toString(), "PIX").andExpect(status().isOk());

        buscar(URL + "?associadoId=" + maria, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].id").value(vencida))
                .andExpect(jsonPath("$.content[2].id").value(futura));
        buscar(URL + "?estado=VENCIDO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(vencida));
        buscar(URL + "?estado=PAGO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(paga));
        buscar(URL + "?estado=EM_ABERTO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(4));
        buscar(URL + "?estado=CANCELADO", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(0));
        buscar(URL + "?competencia=" + atual, tokenDiretoria())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].tipo").value("MENSALIDADE"))
                .andExpect(jsonPath("$.content[0].competencia").value(atual));
        buscar(URL + "?size=2&page=1", tokenDiretoria()).andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.totalElements").value(5)).andExpect(jsonPath("$.page").value(1));
        buscar(URL + "?estado=XX", tokenDiretoria()).andExpect(status().isBadRequest());
        buscar(URL + "?competencia=abc", tokenDiretoria()).andExpect(status().isBadRequest());
    }

    /** Critério 19: o dia vira à meia-noite de Brasília, não à de UTC. */
    @Test
    void lancamentoVenceNoDiaSeguinteNaViradaDeBrasilia() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        long id = avulsa(maria, "10", hoje());
        buscar(URL + "?associadoId=" + maria, tokenDiretoria()).andExpect(jsonPath("$.content[0].vencido").value(false));

        Instant meiaNoiteSeguinte = hoje().plusDays(1).atTime(LocalTime.MIN).atZone(FUSO).toInstant();
        relogio.avancar(Duration.between(Instant.now(), meiaNoiteSeguinte).minusSeconds(60));
        buscar(URL + "?associadoId=" + maria, tokenDiretoria()).andExpect(jsonPath("$.content[0].vencido").value(false));
        relogio.avancar(Duration.ofSeconds(120));
        buscar(URL + "?associadoId=" + maria, tokenDiretoria()).andExpect(jsonPath("$.content[0].vencido").value(true))
                .andExpect(jsonPath("$.content[0].id").value(id));
    }
}
