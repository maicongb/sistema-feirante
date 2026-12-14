package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import org.junit.jupiter.api.Test;

/** US-40 (F2-S1, critérios 4 e 5). */
class TrocaDeSenhaDiretoriaIT extends ContasBase {

    private static final String SENHA = "/api/v1/auth/senha";

    @Test
    void trocaDerrubaASessaoAntigaEASenhaNovaPassaAValer() throws Exception {
        ContaNova b = criarConta("Bruna", "bruna@teste.local");
        String antigo = token(b.email(), b.senha());
        String outraSessao = token(b.email(), b.senha());

        colocar(SENHA, antigo, json("senhaAtual", b.senha(), "senhaNova", "uma frase bem curta"))
                .andExpect(status().isNoContent());

        buscar("/api/v1/auth/me", antigo).andExpect(status().isUnauthorized());
        buscar("/api/v1/auth/me", outraSessao).andExpect(status().isUnauthorized());
        entrar(b.email(), b.senha()).andExpect(status().isUnauthorized());
        entrar(b.email(), "uma frase bem curta").andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarSenha").value(false));
        assertThat(contarAuditoria("SENHA_TROCADA", b.id())).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT detalhe::text FROM auditoria WHERE acao = 'SENHA_TROCADA'",
                String.class)).isEqualTo("{}");
    }

    @Test
    void loginInformaATrocaPendente() throws Exception {
        ContaNova b = criarConta("Bruna", "bruna@teste.local");
        entrar(b.email(), b.senha()).andExpect(status().isOk()).andExpect(jsonPath("$.deveTrocarSenha").value(true));
        entrar(EMAIL_DIRETORIA, SENHA_DIRETORIA).andExpect(jsonPath("$.deveTrocarSenha").value(false));
        buscar("/api/v1/auth/me", token(b.email(), b.senha())).andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Bruna")).andExpect(jsonPath("$.deveTrocarPin").value(true));
    }

    @Test
    void senhaAtualErradaContaParaOBloqueio() throws Exception {
        String token = tokenDiretoria();
        for (int i = 0; i < 4; i++) {
            colocar(SENHA, token, json("senhaAtual", "senha-errada-12", "senhaNova", "outra senha boa"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.detail").value("Senha atual incorreta."));
        }
        colocar(SENHA, token, json("senhaAtual", "senha-errada-12", "senhaNova", "outra senha boa"))
                .andExpect(status().isUnauthorized());
        colocar(SENHA, token, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", "outra senha boa"))
                .andExpect(status().isLocked()).andExpect(jsonPath("$.codigo").value("CONTA_BLOQUEADA"));
        // SEG-05: com a conta bloqueada, o login responde como senha errada.
        entrar(EMAIL_DIRETORIA, SENHA_DIRETORIA).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"));
        relogio.avancar(Duration.ofMinutes(16));
        entrar(EMAIL_DIRETORIA, SENHA_DIRETORIA).andExpect(status().isOk());
    }

    @Test
    void recusaSenhaCurtaOuIgualAAtual() throws Exception {
        String token = tokenDiretoria();
        colocar(SENHA, token, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", "123456789"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.codigo").value("SENHA_FRACA"))
                .andExpect(jsonPath("$.detail").value("A senha precisa ter pelo menos 10 caracteres."));
        colocar(SENHA, token, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", SENHA_DIRETORIA))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.detail").value("A senha nova precisa ser diferente da atual."));
        colocar(SENHA, token, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", ""))
                .andExpect(status().isBadRequest());
        buscar("/api/v1/auth/me", token).andExpect(status().isOk());
        assertThat(contarAuditoria("SENHA_TROCADA", idDaInicial())).isZero();
    }

    @Test
    void feiranteESemTokenNaoTrocamSenha() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        colocar(SENHA, tokenFeirante("11987654321", "483915"),
                json("senhaAtual", "483915", "senhaNova", "uma senha qualquer")).andExpect(status().isForbidden());
        colocar(SENHA, null, json("senhaAtual", SENHA_DIRETORIA, "senhaNova", "uma senha qualquer"))
                .andExpect(status().isUnauthorized());
    }
}
