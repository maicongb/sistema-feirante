package br.org.associacaofeirantes.associacao;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-08 e pronto 2 da S2 (parte do número repetido). RN-BOX-01. */
class SetoresEBoxesIT extends IntegracaoBase {

    @Test
    void criaListaEditaSetoresNaOrdemDefinida() throws Exception {
        String token = tokenDiretoria();
        criarSetor(token, "Hortifruti", 2);
        long laticinios = criarSetor(token, "Laticínios", 1);
        postar("/api/v1/admin/setores", token, "{\"nome\":\"Artesanato\"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.ordem").value(0));

        buscar("/api/v1/admin/setores", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].nome").value(org.hamcrest.Matchers.contains("Artesanato", "Laticínios",
                        "Hortifruti")));

        colocar("/api/v1/admin/setores/" + laticinios, token, "{\"nome\":\"Queijos e leite\",\"ordem\":5}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Queijos e leite"))
                .andExpect(jsonPath("$.ordem").value(5));
    }

    @Test
    void nomeDeSetorRepetidoEhRecusadoSemOlharMaiusculas() throws Exception {
        String token = tokenDiretoria();
        long hortifruti = criarSetor(token, "Hortifruti", 0);
        long outro = criarSetor(token, "Carnes", 1);
        postar("/api/v1/admin/setores", token, "{\"nome\":\" hortifruti \"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("SETOR_JA_CADASTRADO"));
        colocar("/api/v1/admin/setores/" + outro, token, "{\"nome\":\"HORTIFRUTI\"}")
                .andExpect(status().isConflict());
        colocar("/api/v1/admin/setores/" + hortifruti, token, "{\"nome\":\"Hortifruti\",\"ordem\":3}")
                .andExpect(status().isOk());
        postar("/api/v1/admin/setores", token, "{\"nome\":\"\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").value("Informe o nome do setor."));
    }

    @Test
    void setorComBoxNaoPodeSerRemovido() throws Exception {
        String token = tokenDiretoria();
        long comBox = criarSetor(token, "Hortifruti", 0);
        long vazio = criarSetor(token, "Carnes", 1);
        criarBox(token, "A-01", comBox);

        apagar("/api/v1/admin/setores/" + comBox, token)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("SETOR_COM_BOXES"));
        apagar("/api/v1/admin/setores/" + vazio, token).andExpect(status().isNoContent());
        apagar("/api/v1/admin/setores/" + vazio, token).andExpect(status().isNotFound());
        buscar("/api/v1/admin/setores", token).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void boxNasceSemAssociado() throws Exception {
        String token = tokenDiretoria();
        long setor = criarSetor(token, "Hortifruti", 0);
        postar("/api/v1/admin/boxes", token, "{\"numero\":\" 12 \",\"setorId\":" + setor + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.numero").value("12"))
                .andExpect(jsonPath("$.setorId").value(setor))
                .andExpect(jsonPath("$.setor").value("Hortifruti"))
                .andExpect(jsonPath("$.titular").doesNotExist());
    }

    @Test
    void numeroDeBoxRepetidoEhRecusado() throws Exception {
        String token = tokenDiretoria();
        long hortifruti = criarSetor(token, "Hortifruti", 0);
        long carnes = criarSetor(token, "Carnes", 1);
        criarBox(token, "A-01", hortifruti);
        long outro = criarBox(token, "B-01", carnes);

        // O número é único no lugar todo, não só dentro do setor (RN-BOX-01, FI-S2).
        postar("/api/v1/admin/boxes", token, "{\"numero\":\"a-01\",\"setorId\":" + carnes + "}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BOX_JA_CADASTRADO"))
                .andExpect(jsonPath("$.detail").value("Já existe um box com esse número neste lugar."));
        colocar("/api/v1/admin/boxes/" + outro, token, "{\"numero\":\"A-01\",\"setorId\":" + carnes + "}")
                .andExpect(status().isConflict());
        colocar("/api/v1/admin/boxes/" + outro, token, "{\"numero\":\"B-02\",\"setorId\":" + hortifruti + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setor").value("Hortifruti"));
    }

    @Test
    void validaBoxESetorInexistente() throws Exception {
        String token = tokenDiretoria();
        postar("/api/v1/admin/boxes", token, "{\"numero\":\"1\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.setorId").value("Escolha o setor."));
        postar("/api/v1/admin/boxes", token, "{\"numero\":\"1\",\"setorId\":999}")
                .andExpect(status().isNotFound());
        colocar("/api/v1/admin/boxes/999", token, "{\"numero\":\"1\",\"setorId\":1}")
                .andExpect(status().isNotFound());
    }

    @Test
    void listaBoxesComTitularEFiltroDeLivres() throws Exception {
        String token = tokenDiretoria();
        long hortifruti = criarSetor(token, "Hortifruti", 0);
        long a2 = criarBox(token, "A-02", hortifruti);
        criarBox(token, "A-01", hortifruti);
        long maria = cadastrar("Maria", "11987654321", "483915");
        vincular(token, a2, maria).andExpect(status().isCreated());

        buscar("/api/v1/admin/boxes", token)
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].numero").value("A-01"))
                .andExpect(jsonPath("$[0].titular").doesNotExist())
                .andExpect(jsonPath("$[1].numero").value("A-02"))
                .andExpect(jsonPath("$[1].titular.id").value(maria))
                .andExpect(jsonPath("$[1].titular.nome").value("Maria"));
        buscar("/api/v1/admin/boxes?livres=true", token)
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].numero").value("A-01"));
    }

    @Test
    void soADiretoriaGereSetoresEBoxes() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar("/api/v1/admin/setores", feirante).andExpect(status().isForbidden());
        postar("/api/v1/admin/boxes", feirante, "{\"numero\":\"1\",\"setorId\":1}").andExpect(status().isForbidden());
        buscar("/api/v1/admin/boxes", null).andExpect(status().isUnauthorized());
    }
}
