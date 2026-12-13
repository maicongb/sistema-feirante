package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** FI-S1: lugares da feira itinerante e mudanças por data (DD-1, DD-3). */
class LugaresIT extends IntegracaoBase {

    private static final String LUGARES = "/api/v1/admin/lugares";
    private static final String MUDANCAS = "/api/v1/admin/feira/excecoes";
    private static final String DIAS = "/api/v1/admin/feira/dias";

    private static LocalDate hoje() {
        return LocalDate.now(ZoneId.of("America/Sao_Paulo"));
    }

    private long criarLugar(String token, String nome, String endereco) throws Exception {
        String corpo = endereco == null ? json("nome", nome) : json("nome", nome, "endereco", endereco);
        return Long.parseLong(lerCampo(postar(LUGARES, token, corpo).andExpect(status().isCreated()), "$.id"));
    }

    /** Só o dia da semana de depois de amanhã, das 07:00 às 13:00, no lugar dado. Devolve essa data. */
    private LocalDate feiraSoDepoisDeAmanha(String token, long lugar) throws Exception {
        LocalDate data = hoje().plusDays(2);
        colocar(DIAS, token, "[{\"diaSemana\":" + data.getDayOfWeek().getValue()
                + ",\"abertura\":\"07:00\",\"fechamento\":\"13:00\",\"ativo\":true,\"localId\":" + lugar + "}]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].localId").value(lugar));
        return data;
    }

    @Test
    void migrationDeixaUmLugarPadraoEADiretoriaCadastraOsLugares() throws Exception {
        String token = tokenDiretoria();
        buscar(LUGARES, token).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].nome").value("Local da feira"))
                .andExpect(jsonPath("$[0].endereco").doesNotExist());
        long estadio = criarLugar(token, "  Estacionamento do estádio ", "Eixo Monumental, Brasília - DF");
        buscar(LUGARES, token).andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].nome").value("Estacionamento do estádio"));
        postar(LUGARES, token, json("nome", "estacionamento do ESTÁDIO"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LUGAR_JA_CADASTRADO"));
        postar(LUGARES, token, json("nome", " "))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.nome").value("Informe o nome do lugar."));
        colocar(LUGARES + "/" + estadio, token, json("nome", "Estádio", "endereco", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nome").value("Estádio"))
                .andExpect(jsonPath("$.endereco").doesNotExist())
                .andExpect(jsonPath("$.ativo").value(true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE entidade = 'local_feira'", Long.class))
                .isEqualTo(2);
    }

    @Test
    void diaSemLugarNoPedidoGuardaOQueJaTinha() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", null);
        colocar(DIAS, token, "[{\"diaSemana\":3,\"abertura\":\"07:00\",\"fechamento\":\"13:00\",\"ativo\":true}]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].localId").value(1));
        colocar(DIAS, token, "[{\"diaSemana\":3,\"abertura\":\"07:00\",\"fechamento\":\"13:00\",\"localId\":"
                + praca + "}]").andExpect(jsonPath("$[0].localId").value(praca));
        colocar(DIAS, token, "[{\"diaSemana\":3,\"abertura\":\"08:00\",\"fechamento\":\"13:00\"}]")
                .andExpect(jsonPath("$[0].localId").value(praca))
                .andExpect(jsonPath("$[0].abertura").value("08:00"));
        colocar(DIAS, token, "[{\"diaSemana\":3,\"abertura\":\"08:00\",\"fechamento\":\"13:00\",\"localId\":999}]")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos['dias[0].localId']").value("Escolha um lugar ativo."));
    }

    @Test
    void lugarEmUsoNaoPodeSerDesativado() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", null);
        feiraSoDepoisDeAmanha(token, praca);
        colocar(LUGARES + "/" + praca, token, "{\"nome\":\"Praça do Riacho Fundo\",\"ativo\":false}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LUGAR_EM_USO"));
        // O lugar padrão não está mais em uso e pode ser desativado; o desativado vai para o fim da lista.
        colocar(LUGARES + "/1", token, "{\"nome\":\"Local da feira\",\"ativo\":false}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ativo").value(false));
        buscar(LUGARES, token).andExpect(jsonPath("$[1].nome").value("Local da feira"));
    }

    @Test
    void publicoVeOLugarDeCadaDiaEDaProximaFeira() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", "QN 7, Riacho Fundo I - DF");
        LocalDate data = feiraSoDepoisDeAmanha(token, praca);
        buscar("/api/v1/public/feira", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dias[0].local.nome").value("Praça do Riacho Fundo"))
                .andExpect(jsonPath("$.dias[0].local.endereco").value("QN 7, Riacho Fundo I - DF"))
                .andExpect(jsonPath("$.proximaFeira.data").value(data.toString()))
                .andExpect(jsonPath("$.proximaFeira.local.nome").value("Praça do Riacho Fundo"))
                .andExpect(jsonPath("$.mudancas").isEmpty());
    }

    @Test
    void feiraCanceladaNumaDataPulaParaASemanaSeguinte() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", null);
        LocalDate data = feiraSoDepoisDeAmanha(token, praca);
        String id = lerCampo(postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"CANCELADA\","
                + "\"motivo\":\"Evento na praça\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tipo").value("CANCELADA"))
                .andExpect(jsonPath("$.motivo").value("Evento na praça")), "$.id");
        buscar("/api/v1/public/feira", null)
                .andExpect(jsonPath("$.proximaFeira.data").value(data.plusDays(7).toString()))
                .andExpect(jsonPath("$.mudancas", hasSize(1)))
                .andExpect(jsonPath("$.mudancas[0].data").value(data.toString()))
                .andExpect(jsonPath("$.mudancas[0].tipo").value("CANCELADA"))
                .andExpect(jsonPath("$.mudancas[0].motivo").doesNotExist());
        // Uma mudança por data.
        postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"CANCELADA\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("MUDANCA_JA_CADASTRADA"));
        apagar(MUDANCAS + "/" + id, token).andExpect(status().isNoContent());
        buscar("/api/v1/public/feira", null)
                .andExpect(jsonPath("$.proximaFeira.data").value(data.toString()))
                .andExpect(jsonPath("$.mudancas").isEmpty());
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM auditoria WHERE entidade = 'feira_data_excecao'", Long.class)).isEqualTo(2);
    }

    @Test
    void feiraEmOutroLugarNumaData() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", null);
        long escola = criarLugar(token, "Estacionamento da escola", "QN 9");
        LocalDate data = feiraSoDepoisDeAmanha(token, praca);
        postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"OUTRO_LOCAL\",\"localId\":" + escola + "}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.localNome").value("Estacionamento da escola"));
        buscar("/api/v1/public/feira", null)
                .andExpect(jsonPath("$.proximaFeira.data").value(data.toString()))
                .andExpect(jsonPath("$.proximaFeira.local.nome").value("Estacionamento da escola"))
                .andExpect(jsonPath("$.dias[0].local.nome").value("Praça do Riacho Fundo"))
                .andExpect(jsonPath("$.mudancas[0].local.endereco").value("QN 9"));
        buscar(MUDANCAS, token).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].diaSemana").value(data.getDayOfWeek().getValue()));
        // O lugar usado numa mudança futura também não pode ser desativado.
        colocar(LUGARES + "/" + escola, token, "{\"nome\":\"Estacionamento da escola\",\"ativo\":false}")
                .andExpect(status().isConflict());
    }

    @Test
    void mudancaRecusaDataPassadaDiaSemFeiraELugarErrado() throws Exception {
        String token = tokenDiretoria();
        long praca = criarLugar(token, "Praça do Riacho Fundo", null);
        LocalDate data = feiraSoDepoisDeAmanha(token, praca);
        postar(MUDANCAS, token, "{\"data\":\"" + data.minusDays(7) + "\",\"tipo\":\"CANCELADA\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.data").value("Escolha hoje ou uma data futura."));
        postar(MUDANCAS, token, "{\"data\":\"" + data.plusDays(1) + "\",\"tipo\":\"CANCELADA\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.data").value("Não há feira neste dia da semana."));
        postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"OUTRO_LOCAL\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.localId").exists());
        postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"OUTRO_LOCAL\",\"localId\":" + praca + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.localId")
                        .value("Este já é o lugar de costume deste dia. Escolha outro lugar."));
        postar(MUDANCAS, token, "{\"data\":\"" + data + "\",\"tipo\":\"FERIADO\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.tipo").exists());
    }

    @Test
    void soADiretoriaMexeEmLugaresEMudancas() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(LUGARES, feirante).andExpect(status().isForbidden());
        postar(LUGARES, null, json("nome", "X")).andExpect(status().isUnauthorized());
        buscar(MUDANCAS, feirante).andExpect(status().isForbidden());
    }
}
