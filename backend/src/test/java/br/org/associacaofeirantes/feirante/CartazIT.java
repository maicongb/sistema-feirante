package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;

/** F2-S2 (US-42): o cartaz da banca leva nome, box e setor e diz se a banca aparece na vitrine agora. */
class CartazIT extends IntegracaoBase {

    private static final String DO_FEIRANTE = "/api/v1/feirante/banca/cartaz";
    private static final String DA_DIRETORIA = "/api/v1/admin/cartazes";

    @Test
    void feiranteVeOCartazComBoxesNaOrdemDaFeiraECriaABancaUmaVezSo() throws Exception {
        String diretoria = tokenDiretoria();
        long id = cadastrar("Maria das Flores", "11987654321", "483915");
        long frutas = criarSetor(diretoria, "Frutas", 2);
        long verduras = criarSetor(diretoria, "Verduras", 1);
        vincular(diretoria, criarBox(diretoria, "B-7", frutas), id).andExpect(status().isCreated());
        vincular(diretoria, criarBox(diretoria, "A-3", verduras), id).andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", "483915");

        buscar(DO_FEIRANTE, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.bancaId").isNumber())
                .andExpect(jsonPath("$.nome").value("Maria das Flores"))
                .andExpect(jsonPath("$.boxes", hasSize(2)))
                .andExpect(jsonPath("$.boxes[0].numero").value("A-3"))
                .andExpect(jsonPath("$.boxes[0].setor").value("Verduras"))
                .andExpect(jsonPath("$.boxes[1].numero").value("B-7"))
                .andExpect(jsonPath("$.boxes[1].setor").value("Frutas"))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false));
        buscar(DO_FEIRANTE, token).andExpect(status().isOk());
        assertThat(contar("banca")).isEqualTo(1);
        String bancaId = lerCampo(buscar("/api/v1/feirante/banca", token), "$.id");
        buscar(DO_FEIRANTE, token).andExpect(jsonPath("$.bancaId").value(Long.parseLong(bancaId)));
    }

    @Test
    void foraDaVitrineContinuaComOsBoxes() throws Exception {
        String diretoria = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        vincular(diretoria, criarBox(diretoria, "12", criarSetor(diretoria, "Hortifrúti", 1)), id)
                .andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", "483915");

        // Sem produto: fora da vitrine.
        buscar(DO_FEIRANTE, token).andExpect(jsonPath("$.visivelNaVitrine").value(false))
                .andExpect(jsonPath("$.boxes[0].numero").value("12"));
        cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        buscar(DO_FEIRANTE, token).andExpect(jsonPath("$.visivelNaVitrine").value(true));

        // Suspenso: fora da vitrine, box continua no cartaz e o feirante continua abrindo.
        mudarStatus(id, "suspenso").andExpect(status().isOk());
        buscar(DO_FEIRANTE, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.visivelNaVitrine").value(false))
                .andExpect(jsonPath("$.boxes[0].setor").value("Hortifrúti"));
        buscar(DA_DIRETORIA, diretoria).andExpect(jsonPath("$[0].visivelNaVitrine").value(false))
                .andExpect(jsonPath("$[0].boxes[0].numero").value("12"));

        // Inadimplente fora da tolerância (marcado pela rotina da S7): também fora.
        mudarStatus(id, "ativo").andExpect(status().isOk());
        buscar(DA_DIRETORIA, diretoria).andExpect(jsonPath("$[0].visivelNaVitrine").value(true));
        jdbc.update("UPDATE associado SET visivel_vitrine = false WHERE id = ?", id);
        buscar(DA_DIRETORIA, diretoria).andExpect(jsonPath("$[0].visivelNaVitrine").value(false));
        buscar(DO_FEIRANTE, token).andExpect(jsonPath("$.visivelNaVitrine").value(false));
    }

    @Test
    void diretoriaVeSoBancasQueExistemPorNomeESemDadosDoAssociado() throws Exception {
        String diretoria = tokenDiretoria();
        cadastrar("Zélia", "11987654321", "483915");
        cadastrar("Ana", "11987654322", "483915");
        long semBanca = cadastrar("Bruno", "11987654323", "483915");
        String zelia = tokenFeirante("11987654321", "483915");
        String ana = tokenFeirante("11987654322", "483915");
        colocar("/api/v1/feirante/banca", zelia, json("nome", "Banca do Sol")).andExpect(status().isOk());
        colocar("/api/v1/feirante/banca", ana, json("nome", "Verduras da Ana")).andExpect(status().isOk());
        cadastrarProduto(ana, "Alface", categoria("Hortifrúti"));

        buscar(DA_DIRETORIA, diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].nome").value("Banca do Sol"))
                .andExpect(jsonPath("$[0].visivelNaVitrine").value(false))
                .andExpect(jsonPath("$[0].boxes", hasSize(0)))
                .andExpect(jsonPath("$[1].nome").value("Verduras da Ana"))
                .andExpect(jsonPath("$[1].visivelNaVitrine").value(true))
                .andExpect(content().string(Matchers.not(Matchers.containsString("1198765432"))))
                .andExpect(content().string(Matchers.not(Matchers.containsString("Zélia"))))
                .andExpect(jsonPath("$[0].telefone").doesNotExist())
                .andExpect(jsonPath("$[0].associadoId").doesNotExist());

        // Quem nunca abriu "Minha banca" não tem banca: a Diretoria não cria (C-2).
        buscar(DA_DIRETORIA + "?associadoId=" + semBanca, diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        assertThat(contar("banca")).isEqualTo(2);
    }

    @Test
    void diretoriaVeOCartazDeUmAssociado() throws Exception {
        String diretoria = tokenDiretoria();
        long maria = cadastrar("Maria", "11987654321", "483915");
        cadastrar("Ana", "11987654322", "483915");
        buscar("/api/v1/feirante/banca", tokenFeirante("11987654321", "483915")).andExpect(status().isOk());
        buscar("/api/v1/feirante/banca", tokenFeirante("11987654322", "483915")).andExpect(status().isOk());

        buscar(DA_DIRETORIA + "?associadoId=" + maria, diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].nome").value("Maria"));
        buscar(DA_DIRETORIA + "?associadoId=999999", diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void cadaPerfilSoAbreOSeu() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(DA_DIRETORIA, feirante).andExpect(status().isForbidden());
        buscar(DO_FEIRANTE, tokenDiretoria()).andExpect(status().isForbidden());
        buscar(DA_DIRETORIA, null).andExpect(status().isUnauthorized());
        buscar(DO_FEIRANTE, null).andExpect(status().isUnauthorized());
    }
}
