package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

/** US-11 e prontos 1 e 2 (critérios 2, 3, 5, 6 e 28 da S6). */
class ConfiguracaoCobrancaIT extends CobrancaBase {

    private static final String URL = ADMIN + "/configuracao";

    @Test
    void configuracaoNuncaPreenchidaDevolveNulosEPadroes() throws Exception {
        buscar(URL, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPadraoBox").doesNotExist())
                .andExpect(jsonPath("$.diaVencimento").doesNotExist())
                .andExpect(jsonPath("$.chavePix").doesNotExist())
                .andExpect(jsonPath("$.whatsappAssociacao").doesNotExist())
                .andExpect(jsonPath("$.toleranciaDias").value(15))
                .andExpect(jsonPath("$.limiteReservasPendentes").value(3))
                .andExpect(jsonPath("$.pixNomeRecebedor").doesNotExist())
                .andExpect(jsonPath("$.pixCidade").doesNotExist())
                .andExpect(jsonPath("$.pixComValor.ativo").value(false))
                .andExpect(jsonPath("$.pixComValor.pendencias[0]").value("SEM_CHAVE"))
                .andExpect(jsonPath("$.pixComValor.pendencias[1]").value("SEM_NOME"))
                .andExpect(jsonPath("$.pixComValor.pendencias[2]").value("SEM_CIDADE"));
    }

    /** F2-S8, critérios 6 e 7: nome do recebedor e cidade salvos como digitados, e o Pix com valor ligado. */
    @Test
    void salvaNomeECidadeDoPixELigaOPixComValor() throws Exception {
        colocar(URL, tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":100,"diaVencimento":10,"chavePix":"Feira@Associacao.org",
                 "pixNomeRecebedor":"  Associação   dos Feirantes ","pixCidade":" São Paulo "}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pixNomeRecebedor").value("Associação dos Feirantes"))
                .andExpect(jsonPath("$.pixCidade").value("São Paulo"))
                .andExpect(jsonPath("$.pixComValor.ativo").value(true))
                .andExpect(jsonPath("$.pixComValor.tipoChave").value("EMAIL"))
                .andExpect(jsonPath("$.pixComValor.chaveNoCodigo").value("feira@associacao.org"))
                .andExpect(jsonPath("$.pixComValor.pendencias").isEmpty());
        buscar(URL, tokenDiretoria()).andExpect(jsonPath("$.pixNomeRecebedor").value("Associação dos Feirantes"))
                .andExpect(jsonPath("$.pixComValor.ativo").value(true));
        // A chave continua guardada como a Diretoria digitou; só o código usa a forma do padrão.
        assertThat(jdbc.queryForObject("SELECT chave_pix FROM configuracao_associacao", String.class))
                .isEqualTo("Feira@Associacao.org");
    }

    @Test
    void cadaPendenciaDoPixComValorApareceSozinha() throws Exception {
        colocar(URL, tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","chavePix":"chave qualquer","pixNomeRecebedor":"Associacao","pixCidade":"Brasilia"}""")
                .andExpect(jsonPath("$.pixComValor.ativo").value(false))
                .andExpect(jsonPath("$.pixComValor.tipoChave").doesNotExist())
                .andExpect(jsonPath("$.pixComValor.pendencias.length()").value(1))
                .andExpect(jsonPath("$.pixComValor.pendencias[0]").value("CHAVE_NAO_RECONHECIDA"));
        colocar(URL, tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","chavePix":"123.456.789-09","pixCidade":"Brasilia"}""")
                .andExpect(jsonPath("$.pixComValor.tipoChave").value("CPF"))
                .andExpect(jsonPath("$.pixComValor.chaveNoCodigo").value("12345678909"))
                .andExpect(jsonPath("$.pixComValor.pendencias.length()").value(1))
                .andExpect(jsonPath("$.pixComValor.pendencias[0]").value("SEM_NOME"));
        colocar(URL, tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","chavePix":"+55 (61) 98765-4321","pixNomeRecebedor":"Associacao"}""")
                .andExpect(jsonPath("$.pixComValor.tipoChave").value("TELEFONE"))
                .andExpect(jsonPath("$.pixComValor.chaveNoCodigo").value("+5561987654321"))
                .andExpect(jsonPath("$.pixComValor.pendencias.length()").value(1))
                .andExpect(jsonPath("$.pixComValor.pendencias[0]").value("SEM_CIDADE"));
    }

    /** F2-S8, critério 6: limites do padrão do Pix e só letras, números, espaço, ponto ou hífen. */
    @Test
    void recusaNomeECidadeForaDoPadraoDoPix() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"pixNomeRecebedor\":\"" + "a".repeat(26) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.pixNomeRecebedor")
                        .value("O nome do recebedor pode ter até 25 caracteres."));
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"pixCidade\":\"" + "b".repeat(16) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.pixCidade").value("A cidade pode ter até 15 caracteres."));
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"pixNomeRecebedor\":\"Feira & Cia\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.pixNomeRecebedor")
                        .value("Use só letras, números, espaço, ponto ou hífen."));
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"pixCidade\":\"Brasília/DF\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.pixCidade").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"pixNomeRecebedor\":\"   \",\"pixCidade\":\"\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pixNomeRecebedor").doesNotExist())
                .andExpect(jsonPath("$.pixCidade").doesNotExist());
    }

    @Test
    void salvaTudoENormalizaOWhatsapp() throws Exception {
        colocar(URL, tokenDiretoria(), """
                {"senhaAtual":"senha-de-teste-1234","valorPadraoBox":120.5,"diaVencimento":10,"toleranciaDias":20,"chavePix":"  feira@associacao.org ",
                 "whatsappAssociacao":"(11) 98765-4321","limiteReservasPendentes":5}""")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPadraoBox").value(120.5))
                .andExpect(jsonPath("$.diaVencimento").value(10))
                .andExpect(jsonPath("$.toleranciaDias").value(20))
                .andExpect(jsonPath("$.chavePix").value("feira@associacao.org"))
                .andExpect(jsonPath("$.whatsappAssociacao").value("+5511987654321"))
                .andExpect(jsonPath("$.limiteReservasPendentes").value(5));
        buscar(URL, tokenDiretoria()).andExpect(jsonPath("$.whatsappAssociacao").value("+5511987654321"));
    }

    @Test
    void diaDeVencimentoSoAceitaDe1a28() throws Exception {
        for (String dia : new String[] {"0", "29", "-3"}) {
            colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":10,\"diaVencimento\":" + dia + "}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.campos.diaVencimento").value("O vencimento deve ser do dia 1 ao dia 28."));
        }
        for (String dia : new String[] {"1", "28"}) {
            colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":10,\"diaVencimento\":" + dia + "}")
                    .andExpect(status().isOk());
        }
    }

    @Test
    void recusaValoresInvalidosComMensagemPorCampo() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":0}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valorPadraoBox").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":-5}").andExpect(status().isBadRequest());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":10.123}").andExpect(status().isBadRequest());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"toleranciaDias\":91}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.toleranciaDias").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"toleranciaDias\":-1}").andExpect(status().isBadRequest());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"limiteReservasPendentes\":0}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.limiteReservasPendentes").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"whatsappAssociacao\":\"123\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.whatsappAssociacao").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"chavePix\":\"" + "x".repeat(78) + "\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.chavePix").exists());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"chavePix\":\"" + "x".repeat(77) + "\"}").andExpect(status().isOk());
    }

    @Test
    void toleranciaOmitidaAssume15EOLimiteOmitidoSeMantem() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"toleranciaDias\":30,\"limiteReservasPendentes\":4}")
                .andExpect(status().isOk());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":10,\"diaVencimento\":5}").andExpect(status().isOk())
                .andExpect(jsonPath("$.toleranciaDias").value(15))
                .andExpect(jsonPath("$.limiteReservasPendentes").value(4));
    }

    @Test
    void camposVaziosVoltamANulo() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":10,\"diaVencimento\":5,\"chavePix\":\"abc\"}")
                .andExpect(status().isOk());
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"chavePix\":\"  \"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.chavePix").doesNotExist())
                .andExpect(jsonPath("$.valorPadraoBox").doesNotExist());
    }

    /** Critério 5: mudar a configuração não mexe no que já foi gerado. */
    @Test
    void mudarAConfiguracaoNaoAlteraLancamentosJaCriados() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        gerar(competenciaAtual()).andExpect(status().isOk());
        long id = lancamentoDe(maria);

        configurar("999.00", 20);
        assertThat(jdbc.queryForObject("SELECT valor FROM lancamento WHERE id = ?", java.math.BigDecimal.class, id))
                .isEqualByComparingTo("100.00");
        assertThat(jdbc.queryForObject("SELECT EXTRACT(DAY FROM vencimento) FROM lancamento WHERE id = ?",
                Integer.class, id)).isEqualTo(10);
    }

    /** Critério 6: o limite de reservas editado aqui é o que a reserva lê. */
    @Test
    void limiteDeReservasEditadoAquiValeNaReserva() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"senha-de-teste-1234\",\"limiteReservasPendentes\":1}").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT limite_reservas_pendentes FROM configuracao_associacao",
                Integer.class)).isEqualTo(1);
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], "11111111-1111-4111-8111-111111111111", corpoDeReserva("11911112222", ids[1]))
                .andExpect(status().isCreated());
        reservar(ids[0], "22222222-2222-4222-8222-222222222222", corpoDeReserva("11911112222", ids[2]))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("LIMITE_RESERVAS_PENDENTES"));
    }

    @Test
    void soADiretoriaAcessa() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(URL, feirante).andExpect(status().isForbidden());
        colocar(URL, feirante, "{}").andExpect(status().isForbidden());
        buscar(URL, null).andExpect(status().isUnauthorized());
        buscar(ADMIN + "/mensalidades/previa?competencia=" + competenciaAtual(), feirante)
                .andExpect(status().isForbidden());
        postar(ADMIN + "/mensalidades/geracao", feirante, json("competencia", competenciaAtual()))
                .andExpect(status().isForbidden());
        buscar(ADMIN + "/lancamentos", feirante).andExpect(status().isForbidden());
        postar(ADMIN + "/lancamentos/1/baixa", feirante, "{}").andExpect(status().isForbidden());
        buscar(ADMIN + "/lancamentos", null).andExpect(status().isUnauthorized());
    }
}
