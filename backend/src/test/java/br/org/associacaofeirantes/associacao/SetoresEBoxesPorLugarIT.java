package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import org.junit.jupiter.api.Test;

/** FI-S2: setores e boxes de cada lugar da feira (DD-6). Pronto quando 1 a 3 da seção 5.3 do plano. */
class SetoresEBoxesPorLugarIT extends IntegracaoBase {

    private static final String SETORES = "/api/v1/admin/setores";
    private static final String BOXES = "/api/v1/admin/boxes";

    private long criarLugar(String token, String nome) throws Exception {
        return Long.parseLong(lerCampo(postar("/api/v1/admin/lugares", token, json("nome", nome))
                .andExpect(status().isCreated()), "$.id"));
    }

    private long setorNoLugar(String token, String nome, long lugar) throws Exception {
        return Long.parseLong(lerCampo(postar(SETORES, token, "{\"nome\":\"" + nome + "\",\"localId\":" + lugar + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.localId").value(lugar)), "$.id"));
    }

    private long lugarPadrao() {
        return jdbc.queryForObject("SELECT min(id) FROM local_feira", Long.class);
    }

    @Test
    void setorSemLugarVaiParaOPrimeiroLugarAtivo() throws Exception {
        String token = tokenDiretoria();
        postar(SETORES, token, json("nome", "Setor A")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.localId").value(lugarPadrao()))
                .andExpect(jsonPath("$.local").value("Local da feira"));
    }

    @Test
    void mesmoNomeDeSetorEMesmoNumeroDeBoxEmDoisLugares() throws Exception {
        String token = tokenDiretoria();
        long samambaia = criarLugar(token, "Estacionamento de Samambaia");
        long estadio = criarLugar(token, "Estacionamento do estádio");
        long setorB = setorNoLugar(token, "Setor B", samambaia);
        long setorBEstadio = setorNoLugar(token, "Setor B", estadio);
        postar(SETORES, token, "{\"nome\":\"setor b\",\"localId\":" + samambaia + "}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Já existe um setor com esse nome neste lugar."));

        postar(BOXES, token, "{\"numero\":\"12\",\"setorId\":" + setorB + "}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.localId").value(samambaia))
                .andExpect(jsonPath("$.local").value("Estacionamento de Samambaia"));
        postar(BOXES, token, "{\"numero\":\"12\",\"setorId\":" + setorBEstadio + "}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.local").value("Estacionamento do estádio"));
        long outroSetor = setorNoLugar(token, "Setor C", samambaia);
        postar(BOXES, token, "{\"numero\":\"12\",\"setorId\":" + outroSetor + "}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("BOX_JA_CADASTRADO"));
    }

    @Test
    void listaFiltraPorLugar() throws Exception {
        String token = tokenDiretoria();
        long samambaia = criarLugar(token, "Estacionamento de Samambaia");
        long estadio = criarLugar(token, "Estacionamento do estádio");
        criarBox(token, "1", setorNoLugar(token, "Setor A", samambaia));
        criarBox(token, "2", setorNoLugar(token, "Setor E", estadio));

        buscar(SETORES + "?localId=" + samambaia, token).andExpect(jsonPath("$[*].nome").value(contains("Setor A")));
        buscar(SETORES, token).andExpect(jsonPath("$", hasSize(2)));
        buscar(BOXES + "?localId=" + estadio, token).andExpect(jsonPath("$[*].numero").value(contains("2")));
        buscar(BOXES + "?livres=true&localId=" + samambaia, token)
                .andExpect(jsonPath("$[*].numero").value(contains("1")));
    }

    @Test
    void boxNaoMudaDeLugar() throws Exception {
        String token = tokenDiretoria();
        long samambaia = criarLugar(token, "Estacionamento de Samambaia");
        long estadio = criarLugar(token, "Estacionamento do estádio");
        long setorA = setorNoLugar(token, "Setor A", samambaia);
        long setorD = setorNoLugar(token, "Setor D", samambaia);
        long setorE = setorNoLugar(token, "Setor E", estadio);
        long box = criarBox(token, "7", setorA);

        colocar(BOXES + "/" + box, token, "{\"numero\":\"7\",\"setorId\":" + setorE + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.setorId")
                        .value("Escolha um setor deste mesmo lugar. O box não muda de lugar."));
        colocar(BOXES + "/" + box, token, "{\"numero\":\"7\",\"setorId\":" + setorD + "}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setor").value("Setor D"));
        // A chave composta da V13 garante o mesmo no banco.
        assertThat(jdbc.queryForObject("SELECT local_id FROM box WHERE id = ?", Long.class, box)).isEqualTo(samambaia);
    }

    @Test
    void lugarDoSetorPrecisaExistirEEstarAtivo() throws Exception {
        String token = tokenDiretoria();
        long fechado = criarLugar(token, "Lugar antigo");
        colocar("/api/v1/admin/lugares/" + fechado, token, "{\"nome\":\"Lugar antigo\",\"ativo\":false}")
                .andExpect(status().isOk());
        postar(SETORES, token, "{\"nome\":\"Setor A\",\"localId\":" + fechado + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.localId").value("Escolha um lugar ativo."));
        postar(SETORES, token, "{\"nome\":\"Setor A\",\"localId\":999}")
                .andExpect(status().isBadRequest());
    }

    @Test
    void mariaComUmBoxEmCadaLugarVeOsDoisComOLugar() throws Exception {
        String token = tokenDiretoria();
        long samambaia = criarLugar(token, "Estacionamento de Samambaia");
        long estadio = criarLugar(token, "Estacionamento do estádio");
        long box12 = criarBox(token, "12", setorNoLugar(token, "Setor B", samambaia));
        long box3 = criarBox(token, "3", setorNoLugar(token, "Setor A", estadio));
        long maria = cadastrar("Maria", "11987654321", "483915");
        vincular(token, box12, maria).andExpect(status().isCreated());
        vincular(token, box3, maria).andExpect(status().isCreated());

        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654321", "483915"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.boxes", hasSize(2)))
                .andExpect(jsonPath("$.boxes[0].numero").value("12"))
                .andExpect(jsonPath("$.boxes[0].setor").value("Setor B"))
                .andExpect(jsonPath("$.boxes[0].local").value("Estacionamento de Samambaia"))
                .andExpect(jsonPath("$.boxes[1].numero").value("3"))
                .andExpect(jsonPath("$.boxes[1].local").value("Estacionamento do estádio"));
        buscar("/api/v1/admin/associados/" + maria, token)
                .andExpect(jsonPath("$.boxes[*].local")
                        .value(contains("Estacionamento de Samambaia", "Estacionamento do estádio")));
    }
}
