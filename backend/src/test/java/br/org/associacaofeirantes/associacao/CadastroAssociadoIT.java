package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class CadastroAssociadoIT extends IntegracaoBase {

    private static final String URL = "/api/v1/admin/associados";

    @Test
    void cadastraComPinGeradoEDevolveUmaUnicaVez() throws Exception {
        String token = tokenDiretoria();
        var r = postar(URL, token, json("nome", "Maria Feirante", "telefone", "(11) 98765-4321"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.telefone").value("+5511987654321"))
                .andExpect(jsonPath("$.pinGerado").value(matchesPattern("\\d{6}")));
        String pin = lerCampo(r, "$.pinGerado");

        Map<String, Object> usuario = jdbc.queryForMap(
                "SELECT perfil, deve_trocar_senha FROM usuario WHERE login = '+5511987654321'");
        assertThat(usuario).containsEntry("perfil", "FEIRANTE").containsEntry("deve_trocar_senha", true);
        assertThat(contar("associado")).isEqualTo(1);

        buscar(URL, token).andExpect(status().isOk())
                .andExpect(content().string(not(containsString(pin))))
                .andExpect(jsonPath("$.content[0].pinGerado").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT senha_hash FROM usuario WHERE login = '+5511987654321'",
                String.class)).startsWith("$2a$11$").doesNotContain(pin);
    }

    @Test
    void cadastraComPinInformadoSemDevolverPin() throws Exception {
        postar(URL, tokenDiretoria(), json("nome", "João", "telefone", "11987654321", "pinInicial", "483915"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.pinGerado").doesNotExist())
                .andExpect(content().string(not(containsString("483915"))));
        tentarLoginFeirante("11987654321", "483915").andExpect(status().isOk());
    }

    @Test
    void telefoneDuplicadoComEmSemMascara() throws Exception {
        String token = tokenDiretoria();
        postar(URL, token, json("nome", "Maria", "telefone", "11987654321")).andExpect(status().isCreated());
        long usuarios = contar("usuario");
        long associados = contar("associado");

        postar(URL, token, json("nome", "Outra", "telefone", "(11) 98765-4321"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("TELEFONE_JA_CADASTRADO"));
        postar(URL, token, json("nome", "Outra", "telefone", "+55 11 98765-4321", "pinInicial", "483915"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("TELEFONE_JA_CADASTRADO"));

        assertThat(contar("usuario")).isEqualTo(usuarios);
        assertThat(contar("associado")).isEqualTo(associados);
    }

    @ParameterizedTest
    @ValueSource(strings = {"123456", "654321", "111111", "121212"})
    void recusaPinFracoSemCriarNada(String pin) throws Exception {
        long usuarios = contar("usuario");
        postar(URL, tokenDiretoria(), json("nome", "Maria", "telefone", "11987654321", "pinInicial", pin))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("PIN_FRACO"));
        assertThat(contar("usuario")).isEqualTo(usuarios);
        assertThat(contar("associado")).isZero();
    }

    @Test
    void soADiretoriaCadastra() throws Exception {
        postar(URL, null, json("nome", "Maria", "telefone", "11987654321")).andExpect(status().isUnauthorized());

        cadastrar("Maria", "11987654321", "483915");
        String tokenFeirante = tokenFeirante("11987654321", "483915");
        postar(URL, tokenFeirante, json("nome", "Outro", "telefone", "11976543210"))
                .andExpect(status().isForbidden());
        assertThat(contar("associado")).isEqualTo(1);
    }

    @Test
    void naoCriaBancaNemVinculoDeBox() throws Exception {
        postar(URL, tokenDiretoria(), json("nome", "Maria", "telefone", "11987654321"))
                .andExpect(status().isCreated());
        assertThat(contar("usuario")).isEqualTo(2);
        assertThat(contar("associado")).isEqualTo(1);
        assertThat(contar("box_vinculo")).isZero();
    }

    @Test
    void validaNomeTelefoneEPin() throws Exception {
        String token = tokenDiretoria();
        postar(URL, token, json("nome", "", "telefone", "11987654321")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").exists());
        postar(URL, token, json("nome", "Maria", "telefone", "123")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.telefone").exists());
        postar(URL, token, json("nome", "Maria", "telefone", "11987654321", "pinInicial", "12"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.pinInicial").exists());
        postar(URL, token, json("nome", "x".repeat(121), "telefone", "11987654321"))
                .andExpect(status().isBadRequest());
        assertThat(contar("associado")).isZero();
    }

    @Test
    void auditaOCadastroSemPin() throws Exception {
        var r = postar(URL, tokenDiretoria(), json("nome", "Maria", "telefone", "11987654321"))
                .andExpect(status().isCreated());
        String pin = lerCampo(r, "$.pinGerado");
        Map<String, Object> linha = jdbc.queryForMap("SELECT acao, entidade_id, usuario_id, criado_em, "
                + "detalhe::text AS detalhe FROM auditoria");
        assertThat(linha).containsEntry("acao", "ASSOCIADO_CRIADO");
        assertThat(linha.get("usuario_id")).isNotNull();
        assertThat(linha.get("criado_em")).isNotNull();
        assertThat((String) linha.get("detalhe")).doesNotContain(pin).doesNotContain("98765");
    }

    @Test
    void listaPaginadaOrdenadaPorNomeComLimite() throws Exception {
        cadastrar("Zeca", "11987654321", "483915");
        cadastrar("Ana", "11987654322", "483915");
        cadastrar("Marta", "11987654323", "483915");
        String token = tokenDiretoria();

        buscar(URL + "?page=0&size=2", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].nome").value("Ana"))
                .andExpect(jsonPath("$.content[1].nome").value("Marta"))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.size").value(2));
        buscar(URL + "?page=1&size=2", token).andExpect(jsonPath("$.content[0].nome").value("Zeca"));
        buscar(URL + "?size=500", token).andExpect(jsonPath("$.size").value(50));
    }
}
