package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.YearMonth;
import org.junit.jupiter.api.Test;

/** Critérios 13 a 16 e 27 da S7: o que reavalia a inadimplência na hora, e o que não reavalia. */
class GatilhosDeReavaliacaoIT extends InadimplenciaBase {

    @Test
    void baixaDoUltimoVencidoDevolveAtivoEABancaVoltaNaHora() throws Exception {
        tolerancia(0);
        long maria = cadastrar("Maria", TEL, "483915");
        long vencido = avulsa(maria, "10", hoje().minusDays(5));
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(visivelDe(maria)).isFalse();

        baixar(vencido, hoje().toString(), "PIX").andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(desdeDe(maria)).isNull();
        assertThat(visivelDe(maria)).isTrue();
        assertThat(historicoDoSistema(maria)).isEqualTo(2);
    }

    @Test
    void baixaDeUmVencidoComOutroMantemInadimplenteEAtualizaODesde() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long antigo = avulsa(maria, "10", hoje().minusDays(20));
        avulsa(maria, "10", hoje().minusDays(3));
        assertThat(desdeDe(maria)).isEqualTo(hoje().minusDays(20));

        baixar(antigo, hoje().toString(), "PIX").andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(desdeDe(maria)).isEqualTo(hoje().minusDays(3));
    }

    @Test
    void estornoVoltaAInadimplenteEOcultaABancaSeATolerânciaJaPassou() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = lancamentoSemGatilho(maria, hoje().minusDays(40));
        baixar(id, hoje().toString(), "PIX").andExpect(status().isOk());
        assertThat(statusDe(maria)).isEqualTo("ativo");

        postar(ADMIN + "/lancamentos/" + id + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(visivelDe(maria)).isFalse();
    }

    @Test
    void cancelamentoDoUltimoVencidoDevolveAtivoETaxaAvulsaVencidaMarca() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = avulsa(maria, "10", hoje().minusDays(2));
        assertThat(statusDe(maria)).isEqualTo("inadimplente");

        postar(ADMIN + "/lancamentos/" + id + "/cancelamento", tokenDiretoria(), "{}").andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("ativo");
    }

    @Test
    void gerarCompetenciaPassadaMarcaOsAbrangidosEFuturaNaoMarcaNinguem() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", TEL, "A1");

        // O mês atual vence no mês que vem: ninguém fica inadimplente.
        gerar(YearMonth.now(FUSO).toString()).andExpect(status().isOk())
                .andExpect(jsonPath("$.criadas").value(1));
        assertThat(statusDe(maria)).isEqualTo("ativo");

        // Dois meses atrás venceu no mês passado.
        gerar(YearMonth.now(FUSO).minusMonths(2).toString()).andExpect(status().isOk())
                .andExpect(jsonPath("$.criadas").value(1));
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
    }

    @Test
    void previaAvisaQuandoOVencimentoJaPassou() throws Exception {
        configurar("100.00", 10);
        associadoComBoxes("Maria", TEL, "A1");
        buscar(ADMIN + "/mensalidades/previa?competencia=" + YearMonth.now(FUSO).minusMonths(2),
                tokenDiretoria()).andExpect(jsonPath("$.vencimentoJaPassou").value(true));
        buscar(ADMIN + "/mensalidades/previa?competencia=" + YearMonth.now(FUSO),
                tokenDiretoria()).andExpect(jsonPath("$.vencimentoJaPassou").value(false));
    }

    @Test
    void alterarATolerânciaRecalculaAVisibilidadeDeTodosNaHora() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        avulsa(maria, "10", hoje().minusDays(20));
        assertThat(visivelDe(maria)).isFalse();

        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"toleranciaDias\":30}").andExpect(status().isOk());
        assertThat(visivelDe(maria)).isTrue();

        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"toleranciaDias\":10}").andExpect(status().isOk());
        assertThat(visivelDe(maria)).isFalse();
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
    }

    @Test
    void alterarOutroCampoDaConfiguracaoNaoDisparaNada() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));

        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":90,\"diaVencimento\":5}")
                .andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("ativo");
    }

    @Test
    void informarPagamentoEGerarFuturaNaoMudamStatus() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = lancamentoSemGatilho(maria, hoje().minusDays(5));
        String token = tokenFeirante(TEL, "483915");

        postar("/api/v1/feirante/lancamentos/" + id + "/pagamento-informado", token, "{}")
                .andExpect(status().isOk());

        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(versaoDe(maria)).isZero();
    }
}
