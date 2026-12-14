package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** SEG-02: mudar para onde vai o dinheiro (ou o WhatsApp) pede a senha e avisa todas as contas da Diretoria. */
class ConfirmacaoDoPixIT extends CobrancaBase {

    private static final String URL = ADMIN + "/configuracao";
    private static final String RECENTES = URL + "/mudancas-recentes";

    private String chaveGravada() {
        return jdbc.queryForObject("SELECT chave_pix FROM configuracao_associacao", String.class);
    }

    @Test
    void mudarAChaveSemSenhaNaoGravaNada() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"chavePix\":\"golpe@pix.org\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.senhaAtual").value("Digite a sua senha para confirmar esta mudança."));
        assertThat(chaveGravada()).isNull();
        assertThat(contar("auditoria")).isZero();
    }

    @Test
    void senhaErradaNaoGravaEContaParaOBloqueio() throws Exception {
        String token = tokenDiretoria();
        for (int i = 0; i < 5; i++) {
            colocar(URL, token, "{\"senhaAtual\":\"senha errada demais\",\"chavePix\":\"golpe@pix.org\"}")
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.campos.senhaAtual").value("Senha incorreta."));
        }
        assertThat(chaveGravada()).isNull();
        assertThat(jdbc.queryForObject("SELECT bloqueado_ate IS NOT NULL FROM usuario WHERE login = ?",
                Boolean.class, EMAIL_DIRETORIA)).isTrue();
        colocar(URL, token, "{\"senhaAtual\":\"" + SENHA_DIRETORIA + "\",\"chavePix\":\"golpe@pix.org\"}")
                .andExpect(status().isLocked()).andExpect(jsonPath("$.codigo").value("CONTA_BLOQUEADA"));
        assertThat(chaveGravada()).isNull();
    }

    @Test
    void cadaCampoSensivelPedeASenhaInclusiveParaApagar() throws Exception {
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"" + SENHA_DIRETORIA + "\",\"chavePix\":\"feira@pix.org\","
                + "\"pixNomeRecebedor\":\"Associacao\",\"pixCidade\":\"Brasilia\","
                + "\"whatsappAssociacao\":\"11911112222\"}").andExpect(status().isOk());
        String base = "\"chavePix\":\"feira@pix.org\",\"pixNomeRecebedor\":\"Associacao\",\"pixCidade\":\"Brasilia\","
                + "\"whatsappAssociacao\":\"11911112222\"";
        for (String campo : new String[] {"chavePix", "pixNomeRecebedor", "pixCidade", "whatsappAssociacao"}) {
            String semOCampo = ("{" + base + "}").replaceAll("\"" + campo + "\":\"[^\"]*\",?", "").replace(",}", "}");
            colocar(URL, tokenDiretoria(), semOCampo).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.campos.senhaAtual").exists());
        }
        // Sem mudar nenhum dos quatro, não pede a senha.
        colocar(URL, tokenDiretoria(), "{" + base + ",\"valorPadraoBox\":80,\"diaVencimento\":5}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.valorPadraoBox").value(80));
    }

    @Test
    void avisoApareceParaTodasAsContasPorSeteDias() throws Exception {
        buscar(RECENTES, tokenDiretoria()).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        colocar(URL, tokenDiretoria(), "{\"senhaAtual\":\"" + SENHA_DIRETORIA + "\",\"chavePix\":\"feira@pix.org\","
                + "\"valorPadraoBox\":100,\"diaVencimento\":10}").andExpect(status().isOk());
        // Mudar só o valor não entra no aviso.
        colocar(URL, tokenDiretoria(), "{\"chavePix\":\"feira@pix.org\",\"valorPadraoBox\":110,\"diaVencimento\":10}")
                .andExpect(status().isOk());

        buscar(RECENTES, tokenDiretoria()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].campos[0]").value("chavePix"))
                .andExpect(jsonPath("$[0].quando").exists());

        relogio.avancar(Duration.ofDays(7).minusMinutes(1));
        buscar(RECENTES, tokenDiretoria()).andExpect(jsonPath("$.length()").value(1));
        relogio.avancar(Duration.ofMinutes(2));
        buscar(RECENTES, tokenDiretoria()).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void feiranteNaoVeOAviso() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        buscar(RECENTES, tokenFeirante("11987654321", "483915")).andExpect(status().isForbidden());
    }
}
