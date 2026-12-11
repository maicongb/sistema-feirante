package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-02: a Diretoria edita nome e telefone. O telefone é o login do feirante e muda junto. */
class EdicaoAssociadoIT extends IntegracaoBase {

    @Test
    void detalheMostraDadosEBoxes() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        buscar("/api/v1/admin/associados/" + id, token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.nome").value("Maria"))
                .andExpect(jsonPath("$.telefone").value("+5511987654321"))
                .andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.boxes").isEmpty());
        buscar("/api/v1/admin/associados/999", token).andExpect(status().isNotFound());
    }

    @Test
    void editaNomeSemMexerNoAcesso() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        colocar("/api/v1/admin/associados/" + id, token, json("nome", "  Maria da Silva ", "telefone", "11987654321"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Maria da Silva"));
        tentarLoginFeirante("11987654321", "483915").andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT detalhe::text FROM auditoria WHERE acao = 'ASSOCIADO_EDITADO'",
                String.class)).contains("nome").doesNotContain("Maria");
    }

    @Test
    void trocarTelefoneMudaOLoginEMantemOPin() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        colocar("/api/v1/admin/associados/" + id, token, json("nome", "Maria", "telefone", "(61) 99876-5432"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.telefone").value("+5561998765432"));

        tentarLoginFeirante("61998765432", "483915").andExpect(status().isOk());
        tentarLoginFeirante("11987654321", "483915").andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("SELECT detalhe::text FROM auditoria WHERE acao = 'ASSOCIADO_EDITADO'",
                String.class)).contains("telefone").doesNotContain("998765432");
    }

    @Test
    void telefoneDeOutroAssociadoEhRecusado() throws Exception {
        String token = tokenDiretoria();
        long maria = cadastrar("Maria", "11987654321", "483915");
        cadastrar("José", "11987654322", "483915");
        colocar("/api/v1/admin/associados/" + maria, token, json("nome", "Maria", "telefone", "11987654322"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("TELEFONE_JA_CADASTRADO"));
        tentarLoginFeirante("11987654321", "483915").andExpect(status().isOk());
    }

    @Test
    void validaCampos() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        colocar("/api/v1/admin/associados/" + id, token, json("nome", "", "telefone", "11987654321"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").value("Informe o nome."));
        colocar("/api/v1/admin/associados/" + id, token, json("nome", "Maria", "telefone", "123"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.telefone").exists());
        colocar("/api/v1/admin/associados/999", token, json("nome", "Maria", "telefone", "11987654321"))
                .andExpect(status().isNotFound());
    }

    @Test
    void feiranteNaoEdita() throws Exception {
        long id = cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        colocar("/api/v1/admin/associados/" + id, feirante, json("nome", "Outra", "telefone", "11987654321"))
                .andExpect(status().isForbidden());
        buscar("/api/v1/admin/associados/" + id, feirante).andExpect(status().isForbidden());
    }
}
