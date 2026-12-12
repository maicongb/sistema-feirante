package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;

/** US-41 (F2-S1, critérios 6 a 9, 11 e 12). */
class ContasDaDiretoriaIT extends ContasBase {

    @Test
    void criaComSenhaGeradaQueFuncionaUmaVez() throws Exception {
        var r = postar(CONTAS, tokenDiretoria(), json("nome", "  Bruna Lima ", "email", " Bruna@Teste.Local "))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").exists());
        String senha = lerCampo(r, "$.senhaGerada");
        assertThat(senha).matches("[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}");
        entrar("bruna@teste.local", senha).andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarSenha").value(true));
        long id = Long.parseLong(lerCampo(r, "$.id"));
        assertThat(jdbc.queryForObject("SELECT nome FROM usuario WHERE id = ?", String.class, id))
                .isEqualTo("Bruna Lima");
        assertThat(contarAuditoria("CONTA_CRIADA", id)).isEqualTo(1);
    }

    @Test
    void criaComSenhaDigitadaSemDevolverASenha() throws Exception {
        postar(CONTAS, tokenDiretoria(),
                json("nome", "Bruna", "email", "bruna@teste.local", "senhaInicial", "senha digitada boa"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.senhaGerada").doesNotExist());
        entrar("bruna@teste.local", "senha digitada boa").andExpect(status().isOk());
    }

    @Test
    void recusaEmailRepetidoSenhaFracaEDadosInvalidos() throws Exception {
        String token = tokenDiretoria();
        ContaNova b = criarConta("Bruna", "bruna@teste.local");
        definirAtiva(token, b.id(), false).andExpect(status().isNoContent());

        postar(CONTAS, token, json("nome", "Outra", "email", "BRUNA@teste.local")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("EMAIL_JA_CADASTRADO"));
        postar(CONTAS, token, json("nome", "Outra", "email", EMAIL_DIRETORIA)).andExpect(status().isConflict());
        postar(CONTAS, token, json("nome", "Carla", "email", "carla@teste.local", "senhaInicial", "curta"))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.codigo").value("SENHA_FRACA"));
        postar(CONTAS, token, json("nome", "  ", "email", "carla@teste.local")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").exists());
        postar(CONTAS, token, json("nome", "Carla", "email", "nao-e-email")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.email").value("E-mail inválido."));
        assertThat(contar("usuario")).isEqualTo(2);
    }

    @Test
    void soADiretoriaGereContas() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(CONTAS, feirante).andExpect(status().isForbidden());
        postar(CONTAS, feirante, json("nome", "X", "email", "x@teste.local")).andExpect(status().isForbidden());
        buscar(CONTAS, null).andExpect(status().isUnauthorized());
    }

    @Test
    void listaSoContasDaDiretoriaComAsAtivasPrimeiroEAMarcaVoce() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenDiretoria();
        ContaNova zeca = criarConta("Zeca", "zeca@teste.local");
        ContaNova ana = criarConta("Ána", "ana@teste.local");
        ContaNova bia = criarConta("bia", "bia@teste.local");
        definirAtiva(token, ana.id(), false);

        String corpo = buscar(CONTAS, token).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(4)))
                .andExpect(jsonPath("$[0].nome").value("bia"))
                .andExpect(jsonPath("$[1].nome").value("Diretoria"))
                .andExpect(jsonPath("$[1].voce").value(true))
                .andExpect(jsonPath("$[1].email").value(EMAIL_DIRETORIA))
                .andExpect(jsonPath("$[2].nome").value("Zeca"))
                .andExpect(jsonPath("$[2].voce").value(false))
                .andExpect(jsonPath("$[2].deveTrocarSenha").value(true))
                .andExpect(jsonPath("$[3].nome").value("Ána"))
                .andExpect(jsonPath("$[3].ativa").value(false))
                .andReturn().getResponse().getContentAsString();
        assertThat(corpo).doesNotContain("senha_hash", "senhaHash", "$2a$", "+5511987654321", zeca.senha(),
                bia.senha());
    }

    @Test
    void desativarDerrubaASessaoNaHoraEReativarDevolveOAcesso() throws Exception {
        String token = tokenDiretoria();
        String senhaB = "senha da bruna 1";
        String tokenB = contaPronta("Bruna", "bruna@teste.local", senhaB);
        long idB = jdbc.queryForObject("SELECT id FROM usuario WHERE login = 'bruna@teste.local'", Long.class);
        buscar("/api/v1/admin/associados", tokenB).andExpect(status().isOk());

        definirAtiva(token, idB, false).andExpect(status().isNoContent());
        buscar("/api/v1/admin/associados", tokenB).andExpect(status().isUnauthorized());
        String falha = entrar("bruna@teste.local", senhaB).andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        String generica = entrar("ninguem@teste.local", senhaB).andReturn().getResponse().getContentAsString();
        assertThat(falha).isEqualTo(generica);

        definirAtiva(token, idB, false).andExpect(status().isNoContent());
        assertThat(contarAuditoria("CONTA_DESATIVADA", idB)).isEqualTo(1);

        // Falhas de login enquanto desativada não deixam bloqueio para depois da reativação.
        for (int i = 0; i < 5; i++) {
            entrar("bruna@teste.local", senhaB);
        }
        definirAtiva(token, idB, true).andExpect(status().isNoContent());
        definirAtiva(token, idB, true).andExpect(status().isNoContent());
        assertThat(contarAuditoria("CONTA_REATIVADA", idB)).isEqualTo(1);
        buscar("/api/v1/admin/associados", tokenB).andExpect(status().isUnauthorized());
        entrar("bruna@teste.local", senhaB).andExpect(status().isOk());
    }

    @Test
    void recusaAPropriaContaAUltimaAtivaEContaQueNaoEDaDiretoria() throws Exception {
        long feirante = cadastrar("Maria", "11987654321", "483915");
        String tokenA = tokenDiretoria();
        long idA = idDaInicial();
        String tokenB = contaPronta("Bruna", "bruna@teste.local", "senha da bruna 1");
        long idB = jdbc.queryForObject("SELECT id FROM usuario WHERE login = 'bruna@teste.local'", Long.class);

        definirAtiva(tokenA, idA, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("PROPRIA_CONTA"));
        definirAtiva(tokenA, idB, false).andExpect(status().isNoContent());
        // Sobrou só A: ninguém mais ativo pode desativá-la, e ela não se desativa.
        definirAtiva(tokenA, idA, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("PROPRIA_CONTA"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA' AND ativo",
                Integer.class)).isEqualTo(1);

        definirAtiva(tokenA, idB, true);
        String tokenB2 = token("bruna@teste.local", "senha da bruna 1");
        definirAtiva(tokenB2, idA, false).andExpect(status().isNoContent());
        definirAtiva(tokenB2, idB, false).andExpect(status().isConflict());
        assertThat(tokenB).isNotEqualTo(tokenB2);

        long usuarioFeirante = jdbc.queryForObject("SELECT usuario_id FROM associado WHERE id = ?", Long.class,
                feirante);
        definirAtiva(tokenB2, usuarioFeirante, false).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("CONTA_NAO_ENCONTRADA"));
        definirAtiva(tokenB2, usuarioFeirante, true).andExpect(status().isNotFound());
        definirAtiva(tokenB2, 9999, false).andExpect(status().isNotFound());
        postar(CONTAS + "/" + usuarioFeirante + "/senha", tokenB2, "{}").andExpect(status().isNotFound());
    }

    @Test
    void redefinirSenhaDeOutraContaExigeTrocaEDerrubaSessoes() throws Exception {
        String tokenA = tokenDiretoria();
        String tokenB = contaPronta("Bruna", "bruna@teste.local", "senha da bruna 1");
        long idB = jdbc.queryForObject("SELECT id FROM usuario WHERE login = 'bruna@teste.local'", Long.class);
        // B erra a senha até bloquear; a redefinição zera o bloqueio.
        for (int i = 0; i < 5; i++) {
            entrar("bruna@teste.local", "errada errada");
        }
        entrar("bruna@teste.local", "senha da bruna 1").andExpect(status().isLocked());

        var r = postar(CONTAS + "/" + idB + "/senha", tokenA, "").andExpect(status().isOk());
        String nova = lerCampo(r, "$.senhaGerada");
        buscar("/api/v1/auth/me", tokenB).andExpect(status().isUnauthorized());
        entrar("bruna@teste.local", "senha da bruna 1").andExpect(status().isUnauthorized());
        entrar("bruna@teste.local", nova).andExpect(status().isOk())
                .andExpect(jsonPath("$.deveTrocarSenha").value(true));
        assertThat(contarAuditoria("SENHA_REDEFINIDA", idB)).isEqualTo(1);

        postar(CONTAS + "/" + idB + "/senha", tokenA, json("senhaInicial", "redefinida pela ana"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.senhaGerada").doesNotExist());
        entrar("bruna@teste.local", "redefinida pela ana").andExpect(status().isOk());
        postar(CONTAS + "/" + idB + "/senha", tokenA, json("senhaInicial", "curta"))
                .andExpect(status().isUnprocessableContent());
        postar(CONTAS + "/" + idDaInicial() + "/senha", tokenA, "{}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("PROPRIA_CONTA"));
    }
}
