package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Q-1 (F2-S1, critério 13): com a troca pendente, o servidor não abre /admin para a Diretoria. */
class TrocaPendenteDiretoriaIT extends ContasBase {

    @Test
    void soMeETrocaDeSenhaFuncionamAteATroca() throws Exception {
        ContaNova b = criarConta("Bruna", "bruna@teste.local");
        String pendente = token(b.email(), b.senha());

        for (String url : new String[] {"/api/v1/admin/associados", CONTAS, "/api/v1/admin/feira/dias"}) {
            buscar(url, pendente).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("TROCA_DE_SENHA_PENDENTE"))
                    .andExpect(jsonPath("$.detail").value("Troque a sua senha para continuar."));
        }
        postar(CONTAS, pendente, json("nome", "Intrusa", "email", "intrusa@teste.local"))
                .andExpect(status().isForbidden());
        buscar("/api/v1/auth/me", pendente).andExpect(status().isOk());
        buscar("/api/v1/public/feira", pendente).andExpect(status().isOk());

        colocar("/api/v1/auth/senha", pendente, json("senhaAtual", b.senha(), "senhaNova", "senha da bruna 1"))
                .andExpect(status().isNoContent());
        String livre = token(b.email(), "senha da bruna 1");
        buscar("/api/v1/admin/associados", livre).andExpect(status().isOk());
        buscar(CONTAS, livre).andExpect(status().isOk());
    }

    @Test
    void redefinirPelaOutraPessoaVoltaAExigirATroca() throws Exception {
        String livre = contaPronta("Bruna", "bruna@teste.local", "senha da bruna 1");
        long idB = jdbc.queryForObject("SELECT id FROM usuario WHERE login = 'bruna@teste.local'", Long.class);
        buscar(CONTAS, livre).andExpect(status().isOk());
        String nova = lerCampo(postar(CONTAS + "/" + idB + "/senha", tokenDiretoria(), "{}"), "$.senhaGerada");
        buscar(CONTAS, token("bruna@teste.local", nova)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("TROCA_DE_SENHA_PENDENTE"));
    }

    /** AUD-02: uma letra em código percentual chega ao mesmo controller, então também precisa da troca. */
    @Test
    void aud02CaminhoComLetraCodificadaTambemExigeATroca() throws Exception {
        ContaNova b = criarConta("Bruna", "bruna@teste.local");
        String pendente = token(b.email(), b.senha());

        for (String url : new String[] {"/api/v1/%61dmin/contas", "/api/v1/adm%69n/associados",
                "/api/v1/%61%64%6D%69%6E/feira/dias"}) {
            mvc.perform(get(URI.create(url)).header("Authorization", "Bearer " + pendente))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.codigo").value("TROCA_DE_SENHA_PENDENTE"));
        }
        mvc.perform(post(URI.create("/api/v1/%61dmin/contas")).header("Authorization", "Bearer " + pendente)
                .contentType(MediaType.APPLICATION_JSON)
                .content(json("nome", "Intrusa", "email", "intrusa@teste.local")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.codigo").value("TROCA_DE_SENHA_PENDENTE"));
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM usuario WHERE login = 'intrusa@teste.local'", Long.class)).isZero();

        // Depois da troca, o mesmo caminho codificado abre normalmente (o Spring roteia pelo caminho decodificado).
        colocar("/api/v1/auth/senha", pendente, json("senhaAtual", b.senha(), "senhaNova", "senha da bruna 1"))
                .andExpect(status().isNoContent());
        String livre = token(b.email(), "senha da bruna 1");
        mvc.perform(get(URI.create("/api/v1/%61dmin/contas")).header("Authorization", "Bearer " + livre))
                .andExpect(status().isOk());
    }

    @Test
    void feiranteComTrocaDePinPendenteNaoMuda() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar("/api/v1/feirante/carteirinha", feirante).andExpect(status().isOk());
    }
}
