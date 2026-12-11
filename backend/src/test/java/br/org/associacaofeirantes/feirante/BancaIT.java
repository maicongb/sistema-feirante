package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** US-24 e D-2: a banca nasce na primeira abertura com o nome do associado e o feirante a edita. */
class BancaIT extends IntegracaoBase {

    private static final String URL = "/api/v1/feirante/banca";

    @Test
    void nasceNaPrimeiraAberturaUmaVezSo() throws Exception {
        cadastrar("Maria das Flores", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        buscar(URL, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Maria das Flores"))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false))
                .andExpect(jsonPath("$.motivoOculta").value("SEM_PRODUTOS"))
                .andExpect(jsonPath("$.primeiraAbertura").value(true))
                .andExpect(jsonPath("$.whatsappComercial").doesNotExist());
        buscar(URL, token).andExpect(status().isOk());
        buscar("/api/v1/feirante/produtos", token).andExpect(status().isOk());
        assertThat(contar("banca")).isEqualTo(1);
    }

    @Test
    void nomeLongoDoAssociadoCabeNaBanca() throws Exception {
        String nome = "Maria " + "Silva".repeat(20);
        cadastrar(nome, "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        String nomeDaBanca = lerCampo(buscar(URL, token).andExpect(status().isOk()), "$.nome");
        assertThat(nomeDaBanca).hasSizeLessThanOrEqualTo(60).startsWith("Maria Silva");
    }

    @Test
    void feiranteEditaNomeDescricaoEWhatsapp() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        colocar(URL, token, json("nome", "Banca da Maria", "descricao", "Verduras sem agrotóxico",
                "whatsappComercial", "(11) 98888-7777"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Banca da Maria"))
                .andExpect(jsonPath("$.descricao").value("Verduras sem agrotóxico"))
                .andExpect(jsonPath("$.whatsappComercial").value("+5511988887777"))
                .andExpect(jsonPath("$.primeiraAbertura").value(false));
        buscar(URL, token).andExpect(jsonPath("$.primeiraAbertura").value(false));
        colocar(URL, token, json("nome", "Banca da Maria", "whatsappComercial", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.whatsappComercial").doesNotExist())
                .andExpect(jsonPath("$.descricao").doesNotExist());
    }

    @Test
    void recusaNomeEmBrancoETelefoneInvalido() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        colocar(URL, token, json("nome", " ")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").value("Informe o nome da banca."));
        colocar(URL, token, json("nome", "Banca", "whatsappComercial", "123"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("VALIDACAO"))
                .andExpect(jsonPath("$.campos.whatsappComercial").value("Número inválido. Use DDD e número."));
        colocar(URL, token, json("nome", "x".repeat(61))).andExpect(status().isBadRequest());
    }

    /** P-3: o suspenso continua editando, com o aviso de banca oculta. */
    @Test
    void suspensoEditaEVeOAviso() throws Exception {
        long id = cadastrar("Maria", "11987654321", "483915");
        String token = tokenFeirante("11987654321", "483915");
        cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        buscar(URL, token).andExpect(jsonPath("$.visivelNaVitrine").value(true))
                .andExpect(jsonPath("$.motivoOculta").doesNotExist());
        mudarStatus(id, "suspenso").andExpect(status().isOk());
        colocar(URL, token, json("nome", "Banca da Maria")).andExpect(status().isOk())
                .andExpect(jsonPath("$.visivelNaVitrine").value(false))
                .andExpect(jsonPath("$.motivoOculta").value("SUSPENSO"));
        cadastrarProduto(token, "Alface", categoria("Hortifrúti"));
    }

    @Test
    void soOFeiranteAcessa() throws Exception {
        buscar(URL, tokenDiretoria()).andExpect(status().isForbidden());
        buscar(URL, null).andExpect(status().isUnauthorized());
    }
}
