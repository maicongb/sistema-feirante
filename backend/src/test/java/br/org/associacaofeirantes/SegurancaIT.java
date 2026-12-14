package br.org.associacaofeirantes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.web.servlet.MvcResult;

@ExtendWith(OutputCaptureExtension.class)
class SegurancaIT extends IntegracaoBase {

    /** INV-1: rota fora das liberadas uma a uma é negada, até para a Diretoria. Vale também em /public. */
    @Test
    void rotaForaDosPrefixosENegadaPorPadrao() throws Exception {
        String diretoria = tokenDiretoria();
        for (String rota : new String[] {"/api/v1/public/outra", "/api/v1/qualquer", "/actuator/health",
                "/api/v1/auth/outra", "/h2-console", "/"}) {
            buscar(rota, null).andExpect(status().isUnauthorized());
            int s = buscar(rota, diretoria).andReturn().getResponse().getStatus();
            assertThat(s).as(rota).isEqualTo(403);
        }
    }

    @Test
    void cabecalhosDeSeguranca() throws Exception {
        buscar("/api/v1/admin/associados", null).andExpect(status().isUnauthorized())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
                .andExpect(header().exists("Permissions-Policy"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
    }

    /** SEG-08: sem FEIRA_HSTS (padrão, também no perfil prod) não sai HSTS, nem em pedido HTTPS. */
    @Test
    void semFeiraHstsNaoSaiHsts() throws Exception {
        mvc.perform(get("/api/v1/public/saude").secure(true))
                .andExpect(header().doesNotExist("Strict-Transport-Security"));
    }

    @Test
    void errosSaemEmProblemJsonSemPilhaNemDetalheInterno() throws Exception {
        MvcResult r = postar("/api/v1/auth/feirante/login", null, "{ isso não é json")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codigo").value("REQUISICAO_INVALIDA"))
                .andReturn();
        assertThat(r.getResponse().getContentType()).startsWith("application/problem+json");
        assertThat(r.getResponse().getContentAsString()).doesNotContain("Exception", "at br.org", "trace",
                "com.fasterxml", "tools.jackson");

        buscar("/api/v1/admin/associados", null).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("NAO_AUTENTICADO"));
        buscar("/api/v1/admin/associados", "isto.nao.e.um.token").andExpect(status().isUnauthorized());
    }

    /** INV-3: nenhum PIN, senha nem telefone completo no log. */
    @Test
    void logNaoTemPinSenhaNemTelefone(CapturedOutput saida) throws Exception {
        String pinGerado = lerCampo(postar("/api/v1/admin/associados", tokenDiretoria(),
                json("nome", "Maria Silva", "telefone", "(11) 98765-4321")), "$.pinGerado");
        tentarLoginFeirante("11987654321", "999123");
        tentarLoginFeirante("11987654321", pinGerado);
        postar("/api/v1/auth/diretoria/login", null, json("email", EMAIL_DIRETORIA, "senha", "errada-errada-1"));
        colocar("/api/v1/auth/pin", tokenFeirante("11987654321", pinGerado),
                json("pinAtual", pinGerado, "pinNovo", "123456"));

        String log = saida.getAll();
        assertThat(log).doesNotContain(pinGerado, "999123", SENHA_DIRETORIA, "errada-errada-1", "123456",
                "987654321", "11987654321", "5511987654321", "98765-4321");
    }
}
