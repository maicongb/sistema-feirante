package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** Posição do box no mapa: o feirante marca a dos boxes dele, a Diretoria a de qualquer um, o cliente a vê. */
class PosicaoDoBoxIT extends IntegracaoBase {

    private static final String SENHA = "483915";

    private static String posicao(String latitude, String longitude) {
        return "{\"latitude\":" + latitude + ",\"longitude\":" + longitude + "}";
    }

    @Test
    void feiranteMarcaAPosicaoDoProprioBoxEPodeAlterarEApagar() throws Exception {
        String diretoria = tokenDiretoria();
        long box = criarBox(diretoria, "2", criarSetor(diretoria, "Hortifrúti", 1));
        long maria = cadastrar("Maria", "11987654321", SENHA);
        vincular(diretoria, box, maria).andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", SENHA);

        buscar("/api/v1/feirante/boxes", token).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].numero").value("2"))
                .andExpect(jsonPath("$[0].latitude").doesNotExist());

        colocar("/api/v1/feirante/boxes/" + box + "/posicao", token, posicao("-15.876500", "-48.098700"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latitude").value(-15.8765))
                .andExpect(jsonPath("$.longitude").value(-48.0987));

        // Mudar de lugar o box: a posição nova vale.
        colocar("/api/v1/feirante/boxes/" + box + "/posicao", token, posicao("-15.8770", "-48.0990"))
                .andExpect(status().isOk());
        buscar("/api/v1/feirante/boxes", token).andExpect(jsonPath("$[0].latitude").value(-15.877));

        apagar("/api/v1/feirante/boxes/" + box + "/posicao", token).andExpect(status().isNoContent());
        buscar("/api/v1/feirante/boxes", token).andExpect(jsonPath("$[0].latitude").doesNotExist())
                .andExpect(jsonPath("$[0].longitude").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'BOX_POSICIONADO'", Long.class))
                .isEqualTo(3);
    }

    @Test
    void feiranteNaoMexeNoBoxDeOutroNemEmBoxLivre() throws Exception {
        String diretoria = tokenDiretoria();
        long setor = criarSetor(diretoria, "Hortifrúti", 1);
        long boxDeJose = criarBox(diretoria, "3", setor);
        long boxLivre = criarBox(diretoria, "4", setor);
        long maria = cadastrar("Maria", "11987654321", SENHA);
        long jose = cadastrar("José", "11987654322", SENHA);
        vincular(diretoria, criarBox(diretoria, "2", setor), maria).andExpect(status().isCreated());
        vincular(diretoria, boxDeJose, jose).andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", SENHA);

        colocar("/api/v1/feirante/boxes/" + boxDeJose + "/posicao", token, posicao("-15.8", "-48.1"))
                .andExpect(status().isNotFound());
        colocar("/api/v1/feirante/boxes/" + boxLivre + "/posicao", token, posicao("-15.8", "-48.1"))
                .andExpect(status().isNotFound());
        apagar("/api/v1/feirante/boxes/" + boxDeJose + "/posicao", token).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM box WHERE latitude IS NOT NULL", Long.class)).isZero();
    }

    @Test
    void posicaoInvalidaDa400() throws Exception {
        String diretoria = tokenDiretoria();
        long box = criarBox(diretoria, "2", criarSetor(diretoria, "Hortifrúti", 1));
        vincular(diretoria, box, cadastrar("Maria", "11987654321", SENHA)).andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", SENHA);
        String url = "/api/v1/feirante/boxes/" + box + "/posicao";

        colocar(url, token, posicao("91", "-48.1")).andExpect(status().isBadRequest());
        colocar(url, token, posicao("-15.8", "181")).andExpect(status().isBadRequest());
        colocar(url, token, posicao("-15.8123456", "-48.1")).andExpect(status().isBadRequest());
        colocar(url, token, "{\"latitude\":-15.8}").andExpect(status().isBadRequest());
        colocar(url, token, "{}").andExpect(status().isBadRequest());
        colocar(url, token, "{\"latitude\":\"abc\",\"longitude\":1}").andExpect(status().isBadRequest());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM box WHERE latitude IS NOT NULL", Long.class)).isZero();
    }

    @Test
    void semTokenOuComoDiretoriaOCaminhoDoFeiranteNaoAbre() throws Exception {
        mvc.perform(get("/api/v1/feirante/boxes")).andExpect(status().isUnauthorized());
        buscar("/api/v1/feirante/boxes", tokenDiretoria()).andExpect(status().isForbidden());
    }

    @Test
    void diretoriaPosicionaQualquerBoxEApagaComAsDuasNulas() throws Exception {
        String diretoria = tokenDiretoria();
        long boxLivre = criarBox(diretoria, "9", criarSetor(diretoria, "Hortifrúti", 1));

        colocar("/api/v1/admin/boxes/" + boxLivre + "/posicao", diretoria, posicao("-15.8", "-48.1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.latitude").value(-15.8));
        buscar("/api/v1/admin/boxes", diretoria).andExpect(jsonPath("$[0].latitude").value(-15.8))
                .andExpect(jsonPath("$[0].longitude").value(-48.1));
        colocar("/api/v1/admin/boxes/" + boxLivre + "/posicao", diretoria, "{\"latitude\":null,\"longitude\":null}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.latitude").doesNotExist());
        colocar("/api/v1/admin/boxes/" + boxLivre + "/posicao", diretoria, "{\"latitude\":-15.8}")
                .andExpect(status().isBadRequest());
        colocar("/api/v1/admin/boxes/999999/posicao", diretoria, posicao("-15.8", "-48.1"))
                .andExpect(status().isNotFound());
    }

    @Test
    void aPosicaoFicaNoBoxQuandoEleTrocaDeDono() throws Exception {
        String diretoria = tokenDiretoria();
        long box = criarBox(diretoria, "2", criarSetor(diretoria, "Hortifrúti", 1));
        long maria = cadastrar("Maria", "11987654321", SENHA);
        long jose = cadastrar("José", "11987654322", SENHA);
        vincular(diretoria, box, maria).andExpect(status().isCreated());
        colocar("/api/v1/feirante/boxes/" + box + "/posicao", tokenFeirante("11987654321", SENHA),
                posicao("-15.8", "-48.1")).andExpect(status().isOk());

        apagar("/api/v1/admin/boxes/" + box + "/vinculo", diretoria).andExpect(status().isNoContent());
        vincular(diretoria, box, jose).andExpect(status().isCreated());

        buscar("/api/v1/feirante/boxes", tokenFeirante("11987654322", SENHA))
                .andExpect(jsonPath("$[0].latitude").value(-15.8));
        // A antiga dona não mexe mais nele.
        colocar("/api/v1/feirante/boxes/" + box + "/posicao", tokenFeirante("11987654321", SENHA),
                posicao("-1", "-1")).andExpect(status().isNotFound());
    }

    @Test
    void clienteVeAPosicaoNaBancaNaReservaENoAcompanhamentoComAUltimaPosicao() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long associado = jdbc.queryForObject("SELECT associado_id FROM banca WHERE id = ?", Long.class, ids[0]);
        String diretoria = tokenDiretoria();
        long box = criarBox(diretoria, "2", criarSetor(diretoria, "Hortifrúti", 1));
        vincular(diretoria, box, associado).andExpect(status().isCreated());
        String token = tokenFeirante("11987654321", SENHA);
        colocar("/api/v1/feirante/boxes/" + box + "/posicao", token, posicao("-15.8765", "-48.0987"))
                .andExpect(status().isOk());

        mvc.perform(get("/api/v1/public/bancas/" + ids[0])).andExpect(status().isOk())
                .andExpect(jsonPath("$.boxes[0].latitude").value(-15.8765))
                .andExpect(jsonPath("$.boxes[0].longitude").value(-48.0987));

        ResultActions criada = reservar(ids[0], UUID.randomUUID().toString(),
                corpoDeReserva("11977778888", ids[1])).andExpect(status().isCreated())
                .andExpect(jsonPath("$.boxes", hasSize(1)))
                .andExpect(jsonPath("$.boxes[0].numero").value("2"))
                .andExpect(jsonPath("$.boxes[0].latitude").value(-15.8765));
        String codigo = lerCampo(criada, "$.codigo");

        // O feirante corrige a posição: quem já reservou passa a ver a certa.
        colocar("/api/v1/feirante/boxes/" + box + "/posicao", token, posicao("-15.9000", "-48.1000"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/public/reservas/" + codigo)).andExpect(status().isOk())
                .andExpect(jsonPath("$.boxes[0].latitude").value(-15.9))
                .andExpect(jsonPath("$.boxes[0].longitude").value(-48.1));
    }
}
