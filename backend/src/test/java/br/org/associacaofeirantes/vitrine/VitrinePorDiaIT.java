package br.org.associacaofeirantes.vitrine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * FI-S4: a vitrine filtra as bancas pela data, a reserva vai para a próxima data da banca e guarda o lugar, e o
 * cliente e o feirante veem quando a feira daquela data é cancelada depois (DI-2, DI-8, DI-9).
 */
class VitrinePorDiaIT extends IntegracaoBase {

    private static final String DIAS = "/api/v1/admin/feira/dias";

    private String token;
    private long samambaia;
    private LocalDate primeira;
    private LocalDate segunda;
    private int diaDaPrimeira;
    private int diaDaSegunda;

    private static LocalDate hoje() {
        return LocalDate.now(ZoneId.of("America/Sao_Paulo"));
    }

    /**
     * Feira só em dois dias da semana: o de depois de amanhã, no Estacionamento de Samambaia, e o de daqui a 3 dias,
     * no lugar padrão (sem endereço).
     */
    @BeforeEach
    void feiraEmDoisDias() throws Exception {
        token = tokenDiretoria();
        samambaia = Long.parseLong(lerCampo(postar("/api/v1/admin/lugares", token,
                json("nome", "Estacionamento de Samambaia", "endereco", "QS 1, Samambaia"))
                .andExpect(status().isCreated()), "$.id"));
        primeira = hoje().plusDays(2);
        segunda = hoje().plusDays(3);
        diaDaPrimeira = primeira.getDayOfWeek().getValue();
        diaDaSegunda = segunda.getDayOfWeek().getValue();
        colocar(DIAS, token, "[{\"diaSemana\":" + diaDaPrimeira + ",\"abertura\":\"07:00\",\"fechamento\":\"13:00\","
                + "\"ativo\":true,\"localId\":" + samambaia + "},{\"diaSemana\":" + diaDaSegunda
                + ",\"abertura\":\"08:00\",\"fechamento\":\"12:00\",\"ativo\":true}]")
                .andExpect(status().isOk());
    }

    /** Associado com banca e um produto; devolve {associadoId, bancaId, produtoId}. */
    private long[] banca(String nome, String telefone) throws Exception {
        long associado = cadastrar(nome, telefone, "483915");
        String feirante = tokenFeirante(telefone, "483915");
        long produto = cadastrarProduto(feirante, "Tomate de " + nome, categoria("Hortifrúti"));
        long bancaId = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", feirante), "$.id"));
        return new long[] {associado, bancaId, produto};
    }

    private void marcarDia(long associado, int diaSemana) throws Exception {
        postar("/api/v1/admin/associados/" + associado + "/participacoes", token,
                "{\"diaSemana\":" + diaSemana + "}").andExpect(status().isCreated());
    }

    private static String bancasNaData(LocalDate data) {
        return "/api/v1/public/bancas?data=" + data;
    }

    @Test
    void vitrineMostraSoAsBancasDaDataEOsBoxesDoLugarDela() throws Exception {
        long[] maria = banca("Maria", "11987654321");
        long[] joao = banca("João", "11987654322");
        long[] jose = banca("José", "11987654323");
        marcarDia(maria[0], diaDaPrimeira);
        marcarDia(joao[0], diaDaSegunda);
        long setor = Long.parseLong(lerCampo(postar("/api/v1/admin/setores", token,
                "{\"nome\":\"Setor A\",\"localId\":" + samambaia + "}"), "$.id"));
        vincular(token, criarBox(token, "12", setor), maria[0]).andExpect(status().isCreated());
        vincular(token, criarBox(token, "3", criarSetor(token, "Setor B", 2)), maria[0])
                .andExpect(status().isCreated());

        // Sem data: todas, como antes, com os dois boxes da Maria.
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(3));

        // Depois de amanhã (Samambaia): Maria e José (sem dia marcado vai a todos); só o box de Samambaia.
        buscar(bancasNaData(primeira), null)
                .andExpect(jsonPath("$.content[*].id").value(containsInAnyOrder((int) maria[1], (int) jose[1])))
                .andExpect(jsonPath("$.content[?(@.id == " + maria[1] + ")].boxes[*].numero").value(hasSize(1)))
                .andExpect(jsonPath("$.content[?(@.id == " + maria[1] + ")].boxes[0].numero").value(hasItem("12")));
        // Daqui a 3 dias: João e José.
        buscar(bancasNaData(segunda), null)
                .andExpect(jsonPath("$.content[*].id").value(containsInAnyOrder((int) joao[1], (int) jose[1])));
        // Data sem feira: nenhuma banca.
        buscar(bancasNaData(hoje().plusDays(1)), null).andExpect(jsonPath("$.totalElements").value(0));
        // Os produtos seguem o mesmo filtro.
        buscar("/api/v1/public/produtos?q=tomate&data=" + segunda, null)
                .andExpect(jsonPath("$.content[*].banca.id").value(containsInAnyOrder((int) joao[1], (int) jose[1])));

        // A feira pública traz as datas dos próximos 7 dias com o lugar.
        buscar("/api/v1/public/feira", null)
                .andExpect(jsonPath("$.datas[?(@.data == '" + primeira + "')].local.nome")
                        .value(hasItem("Estacionamento de Samambaia")))
                .andExpect(jsonPath("$.datas[?(@.data == '" + segunda + "')].abertura").value(hasItem("08:00")));

        // Página da banca: onde encontrar em cada dia e a próxima data.
        buscar("/api/v1/public/bancas/" + maria[1], null)
                .andExpect(jsonPath("$.onde", hasSize(1)))
                .andExpect(jsonPath("$.onde[0].diaSemana").value(diaDaPrimeira))
                .andExpect(jsonPath("$.onde[0].local.nome").value("Estacionamento de Samambaia"))
                .andExpect(jsonPath("$.onde[0].local.endereco").value("QS 1, Samambaia"))
                .andExpect(jsonPath("$.onde[0].boxes[0].numero").value("12"))
                .andExpect(jsonPath("$.proximaData.data").value(primeira.toString()))
                .andExpect(jsonPath("$.proximaData.abertura").value("07:00"))
                .andExpect(jsonPath("$.aceitaReserva").value(true));
        buscar("/api/v1/public/bancas/" + jose[1], null).andExpect(jsonPath("$.onde", hasSize(0)));
    }

    @Test
    void feiraEmOutroLugarNaDataMostraABancaSemBox() throws Exception {
        long[] maria = banca("Maria", "11987654321");
        marcarDia(maria[0], diaDaPrimeira);
        long setor = Long.parseLong(lerCampo(postar("/api/v1/admin/setores", token,
                "{\"nome\":\"Setor A\",\"localId\":" + samambaia + "}"), "$.id"));
        vincular(token, criarBox(token, "12", setor), maria[0]).andExpect(status().isCreated());
        long riacho = Long.parseLong(lerCampo(postar("/api/v1/admin/lugares", token,
                json("nome", "Praça do Riacho Fundo")), "$.id"));
        postar("/api/v1/admin/feira/excecoes", token, "{\"data\":\"" + primeira + "\",\"tipo\":\"OUTRO_LOCAL\","
                + "\"localId\":" + riacho + "}").andExpect(status().isCreated());

        buscar(bancasNaData(primeira), null)
                .andExpect(jsonPath("$.content[0].id").value((int) maria[1]))
                .andExpect(jsonPath("$.content[0].boxes", hasSize(0)));
        // A reserva diz o lugar daquela data.
        String r = lerCampo(reservar(maria[1], UUID.randomUUID().toString(), corpoDeReserva("11977778888", maria[2]))
                .andExpect(status().isCreated()), "$.local.nome");
        assertThat(r).isEqualTo("Praça do Riacho Fundo");
    }

    @Test
    void reservaVaiParaAProximaDataDaBancaPulandoANaoVaiEGuardaOLugar() throws Exception {
        long[] maria = banca("Maria", "11987654321");
        long[] joao = banca("João", "11987654322");
        marcarDia(maria[0], diaDaPrimeira);
        marcarDia(joao[0], diaDaSegunda);
        postar("/api/v1/admin/associados/" + maria[0] + "/ausencias", token, json("data", primeira.toString()))
                .andExpect(status().isCreated());

        // "Não vai" tira a Maria da vitrine daquela data e a reserva pula para a semana seguinte.
        buscar(bancasNaData(primeira), null).andExpect(jsonPath("$.totalElements").value(0));
        buscar("/api/v1/public/bancas/" + maria[1], null)
                .andExpect(jsonPath("$.proximaData.data").value(primeira.plusDays(7).toString()));
        reservar(maria[1], UUID.randomUUID().toString(), corpoDeReserva("11977778888", maria[2]))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.diaFeira").value(primeira.plusDays(7).toString()))
                .andExpect(jsonPath("$.local.nome").value("Estacionamento de Samambaia"))
                .andExpect(jsonPath("$.local.endereco").value("QS 1, Samambaia"));
        assertThat(jdbc.queryForObject("SELECT local_nome FROM reserva", String.class))
                .isEqualTo("Estacionamento de Samambaia");

        // O João só vai no outro dia: a reserva vai para ele, com o horário daquele dia (08:00 às 12:00).
        reservar(joao[1], UUID.randomUUID().toString(),
                corpoDeReserva("11977778888", joao[2]).replace("09:30", "12:30"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("HORARIO_FORA_DO_FUNCIONAMENTO"));
        reservar(joao[1], UUID.randomUUID().toString(), corpoDeReserva("11977778888", joao[2]))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.diaFeira").value(segunda.toString()))
                .andExpect(jsonPath("$.local.nome").value("Local da feira"))
                .andExpect(jsonPath("$.local.endereco").doesNotExist());
    }

    @Test
    void feiraCanceladaDepoisApareceNoAcompanhamentoENaListaDoFeirante() throws Exception {
        long[] joao = banca("João", "11987654322");
        marcarDia(joao[0], diaDaSegunda);
        String codigo = lerCampo(reservar(joao[1], UUID.randomUUID().toString(),
                corpoDeReserva("11977778888", joao[2])).andExpect(status().isCreated()), "$.codigo");

        buscar("/api/v1/admin/reservas/contagem?data=" + segunda, token)
                .andExpect(jsonPath("$.pendentes").value(1)).andExpect(jsonPath("$.confirmadas").value(0));
        buscar("/api/v1/admin/reservas/contagem?data=" + segunda, tokenFeirante("11987654322", "483915"))
                .andExpect(status().isForbidden());
        buscar("/api/v1/public/reservas/" + codigo, null)
                .andExpect(jsonPath("$.feiraCancelada").value(false))
                .andExpect(jsonPath("$.local.nome").value("Local da feira"));

        postar("/api/v1/admin/feira/excecoes", token, "{\"data\":\"" + segunda + "\",\"tipo\":\"CANCELADA\"}")
                .andExpect(status().isCreated());

        // Nada automático: a reserva continua pendente, com o aviso (DI-2).
        buscar("/api/v1/public/reservas/" + codigo, null)
                .andExpect(jsonPath("$.estado").value("PENDENTE"))
                .andExpect(jsonPath("$.feiraCancelada").value(true));
        String feirante = tokenFeirante("11987654322", "483915");
        buscar("/api/v1/feirante/reservas", feirante)
                .andExpect(jsonPath("$[0].aviso").value("FEIRA_CANCELADA"))
                .andExpect(jsonPath("$[0].local.nome").value("Local da feira"));
        // A data cancelada some da vitrine.
        buscar(bancasNaData(segunda), null).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void confirmacaoDizOLugarEReservaAntigaSemLugarContinuaFuncionando() throws Exception {
        long[] maria = banca("Maria", "11987654321");
        marcarDia(maria[0], diaDaPrimeira);
        String feirante = tokenFeirante("11987654321", "483915");
        reservar(maria[1], UUID.randomUUID().toString(), corpoDeReserva("11977778888", maria[2]))
                .andExpect(status().isCreated());
        long id = jdbc.queryForObject("SELECT id FROM reserva", Long.class);
        postar("/api/v1/feirante/reservas/" + id + "/confirmacao", feirante, "{}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mensagemSugerida").value(org.hamcrest.Matchers.endsWith(
                        "Pode retirar na banca. Local: Estacionamento de Samambaia, QS 1, Samambaia.")));

        // Reserva de antes da feira itinerante: sem lugar, mensagem como antes.
        jdbc.update("UPDATE reserva SET local_nome = NULL, local_endereco = NULL");
        buscar("/api/v1/feirante/reservas/" + id, feirante)
                .andExpect(jsonPath("$.local").doesNotExist())
                .andExpect(jsonPath("$.mensagemSugerida").value(org.hamcrest.Matchers.endsWith(
                        "Pode retirar na banca.")));
        String codigo = jdbc.queryForObject("SELECT codigo FROM reserva", String.class).trim();
        buscar("/api/v1/public/reservas/" + codigo, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.local").doesNotExist());
    }
}
