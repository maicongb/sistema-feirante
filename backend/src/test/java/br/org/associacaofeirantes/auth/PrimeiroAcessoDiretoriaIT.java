package br.org.associacaofeirantes.auth;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** SEG-01: a senha inicial fica no .env do servidor, então a conta inicial só abre /admin depois da troca. */
class PrimeiroAcessoDiretoriaIT extends IntegracaoBase {

    @Test
    void contaInicialPrecisaTrocarASenhaAntesDeUsarOAdmin() throws Exception {
        jdbc.update("UPDATE usuario SET deve_trocar_senha = true WHERE perfil = 'DIRETORIA'");
        String pendente = lerCampo(postar("/api/v1/auth/diretoria/login", null,
                json("email", EMAIL_DIRETORIA, "senha", SENHA_DIRETORIA)).andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarSenha").value(true)), "$.accessToken");

        buscar("/api/v1/admin/associados", pendente).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("TROCA_DE_SENHA_PENDENTE"));
        buscar("/api/v1/admin/configuracao", pendente).andExpect(status().isForbidden());

        colocar("/api/v1/auth/senha", pendente, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", "senha nova da diretoria"))
                .andExpect(status().isNoContent());
        String livre = lerCampo(postar("/api/v1/auth/diretoria/login", null,
                json("email", EMAIL_DIRETORIA, "senha", "senha nova da diretoria")).andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarSenha").value(false)), "$.accessToken");
        buscar("/api/v1/admin/associados", livre).andExpect(status().isOk());
    }
}
