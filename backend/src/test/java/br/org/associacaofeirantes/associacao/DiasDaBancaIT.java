package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;

/** FI-S3: dias da banca e "não vai nesta data". Só a Diretoria marca (DD-3, DI-1); o histórico fica (DD-4). */
class DiasDaBancaIT extends IntegracaoBase {

    private static final String DIAS = "/api/v1/admin/feira/dias";

    private static LocalDate hoje() {
        return LocalDate.now(ZoneId.of("America/Sao_Paulo"));
    }

    private static String participacoes(long associado) {
        return "/api/v1/admin/associados/" + associado + "/participacoes";
    }

    private static String ausencias(long associado) {
        return "/api/v1/admin/associados/" + associado + "/ausencias";
    }

    /** Feira no dia da semana de depois de amanhã (no lugar dado) e no de daqui a 3 dias (no lugar padrão). */
    private void feiraEmDoisDias(String token, long lugar) throws Exception {
        int primeiro = hoje().plusDays(2).getDayOfWeek().getValue();
        int segundo = hoje().plusDays(3).getDayOfWeek().getValue();
        colocar(DIAS, token, "[{\"diaSemana\":" + primeiro + ",\"abertura\":\"07:00\",\"fechamento\":\"13:00\","
                + "\"ativo\":true,\"localId\":" + lugar + "},{\"diaSemana\":" + segundo
                + ",\"abertura\":\"07:00\",\"fechamento\":\"13:00\",\"ativo\":true}]")
                .andExpect(status().isOk());
    }

    private long samambaia(String token) throws Exception {
        return Long.parseLong(lerCampo(postar("/api/v1/admin/lugares", token,
                json("nome", "Estacionamento de Samambaia")).andExpect(status().isCreated()), "$.id"));
    }

    private static String dia(int diaSemana, LocalDate inicio) {
        return "{\"diaSemana\":" + diaSemana + (inicio == null ? "" : ",\"inicio\":\"" + inicio + "\"") + "}";
    }

    @Test
    void diretoriaMarcaODiaComOLugarDeCostumeENaoMarcaDuasVezes() throws Exception {
        String token = tokenDiretoria();
        long lugar = samambaia(token);
        feiraEmDoisDias(token, lugar);
        long maria = cadastrar("Maria", "11987654321", "483915");
        int quinta = hoje().plusDays(2).getDayOfWeek().getValue();

        postar(participacoes(maria), token, dia(quinta, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.diaSemana").value(quinta))
                .andExpect(jsonPath("$.inicio").value(hoje().toString()))
                .andExpect(jsonPath("$.fim").doesNotExist())
                .andExpect(jsonPath("$.diaAtivo").value(true))
                .andExpect(jsonPath("$.localId").value(lugar))
                .andExpect(jsonPath("$.local").value("Estacionamento de Samambaia"));
        postar(participacoes(maria), token, dia(quinta, hoje().plusDays(30)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("DIA_JA_MARCADO"));
        int semFeira = hoje().plusDays(4).getDayOfWeek().getValue();
        postar(participacoes(maria), token, dia(semFeira, null))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.diaSemana").value("Não há feira neste dia da semana."));
        postar(participacoes(maria), token, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.diaSemana").value("Escolha o dia da semana."));
        postar(participacoes(999), token, dia(quinta, null)).andExpect(status().isNotFound());

        buscar(participacoes(maria), token).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void encerrarODiaGuardaOHistoricoEPermiteMarcarDeNovoDepoisDoFim() throws Exception {
        String token = tokenDiretoria();
        feiraEmDoisDias(token, samambaia(token));
        long joao = cadastrar("João", "11987654322", "483915");
        int quinta = hoje().plusDays(2).getDayOfWeek().getValue();
        long id = Long.parseLong(lerCampo(postar(participacoes(joao), token, dia(quinta, hoje().plusDays(1)))
                .andExpect(status().isCreated()), "$.id"));
        String fim = participacoes(joao) + "/" + id + "/fim";

        colocar(fim, token, "{\"fim\":\"" + hoje() + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.fim").value("A data \"até\" não pode ser antes do \"a partir de\"."));
        colocar(fim, token, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.fim").exists());
        colocar(fim, token, "{\"fim\":\"" + hoje().plusDays(10) + "\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fim").value(hoje().plusDays(10).toString()));
        colocar(fim, token, "{\"fim\":\"" + hoje().plusDays(12) + "\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("DIA_JA_ENCERRADO"));

        postar(participacoes(joao), token, dia(quinta, hoje().plusDays(10)))
                .andExpect(status().isConflict());
        postar(participacoes(joao), token, dia(quinta, hoje().plusDays(11)))
                .andExpect(status().isCreated());
        buscar(participacoes(joao), token)
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].fim").value(hoje().plusDays(10).toString()))
                .andExpect(jsonPath("$[1].fim").doesNotExist());

        long outro = cadastrar("José", "11987654323", "483915");
        colocar(participacoes(outro) + "/" + id + "/fim", token, "{\"fim\":\"" + hoje().plusDays(20) + "\"}")
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE entidade = 'participacao'",
                Long.class)).isEqualTo(3);
    }

    @Test
    void desfazerOEncerramentoReabreOPeriodoSoEnquantoOFimNaoPassouENaoFoiRemarcado() throws Exception {
        String token = tokenDiretoria();
        feiraEmDoisDias(token, samambaia(token));
        int quinta = hoje().plusDays(2).getDayOfWeek().getValue();
        long ana = cadastrar("Ana", "11987654324", "483915");
        long id = Long.parseLong(lerCampo(postar(participacoes(ana), token, dia(quinta, hoje()))
                .andExpect(status().isCreated()), "$.id"));
        String fim = participacoes(ana) + "/" + id + "/fim";

        apagar(fim, token).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("DIA_NAO_ENCERRADO"));

        // Encerrado hoje: o último dia é hoje, então ainda dá para desfazer.
        colocar(fim, token, "{\"fim\":\"" + hoje() + "\"}").andExpect(status().isOk());
        apagar(fim, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.fim").doesNotExist());
        buscar(participacoes(ana), token).andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].fim").doesNotExist());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = 'DIA_DA_BANCA_REABERTO'",
                Long.class)).isEqualTo(1);

        // Depois de desfeito, encerra de novo normalmente.
        colocar(fim, token, "{\"fim\":\"" + hoje().plusDays(10) + "\"}").andExpect(status().isOk());

        // Marcado de novo depois do fim: reabrir sobreporia os dois períodos.
        postar(participacoes(ana), token, dia(quinta, hoje().plusDays(11))).andExpect(status().isCreated());
        apagar(fim, token).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("DIA_JA_REMARCADO"))
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("a partir de "
                        + hoje().plusDays(11).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy")))));

        // Encerramento que já passou fica como histórico.
        long bia = cadastrar("Bia", "11987654325", "483915");
        long antigo = Long.parseLong(lerCampo(postar(participacoes(bia), token, dia(quinta, hoje().minusDays(20)))
                .andExpect(status().isCreated()), "$.id"));
        colocar(participacoes(bia) + "/" + antigo + "/fim", token, "{\"fim\":\"" + hoje().minusDays(5) + "\"}")
                .andExpect(status().isOk());
        apagar(participacoes(bia) + "/" + antigo + "/fim", token).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("ENCERRAMENTO_PASSADO"));

        // Outro associado não mexe no dia alheio.
        apagar(participacoes(bia) + "/" + id + "/fim", token).andExpect(status().isNotFound());
    }

    @Test
    void naoVaiNestaDataSoEmDataFuturaEmQueEleVaiESemRepetir() throws Exception {
        String token = tokenDiretoria();
        feiraEmDoisDias(token, samambaia(token));
        long jose = cadastrar("José", "11987654323", "483915");
        LocalDate quinta = hoje().plusDays(2);
        LocalDate sexta = hoje().plusDays(3);
        postar(participacoes(jose), token, dia(quinta.getDayOfWeek().getValue(), null))
                .andExpect(status().isCreated());

        postar(ausencias(jose), token, "{\"data\":\"" + hoje().minusDays(5) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.data").value("Escolha hoje ou uma data futura."));
        postar(ausencias(jose), token, "{\"data\":\"" + sexta + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.data").value("O associado não vai à feira nesta data."));
        long id = Long.parseLong(lerCampo(postar(ausencias(jose), token, "{\"data\":\"" + quinta + "\"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data").value(quinta.toString())), "$.id"));
        postar(ausencias(jose), token, "{\"data\":\"" + quinta + "\"}")
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("AUSENCIA_JA_MARCADA"));
        postar(ausencias(jose), token, "{\"data\":\"" + quinta.plusWeeks(1) + "\"}")
                .andExpect(status().isCreated());
        buscar(ausencias(jose), token).andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].data").value(quinta.toString()));

        apagar(ausencias(jose) + "/" + id, token).andExpect(status().isNoContent());
        buscar(ausencias(jose), token).andExpect(jsonPath("$", hasSize(1)));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE entidade = 'ausencia'", Long.class))
                .isEqualTo(3);
    }

    @Test
    void feiranteVeOsSeusDiasEFaltasNaCarteirinhaMasNaoMarcaNada() throws Exception {
        String token = tokenDiretoria();
        feiraEmDoisDias(token, samambaia(token));
        long maria = cadastrar("Maria", "11987654321", "483915");
        LocalDate quinta = hoje().plusDays(2);
        LocalDate sexta = hoje().plusDays(3);
        postar(participacoes(maria), token, dia(quinta.getDayOfWeek().getValue(), null))
                .andExpect(status().isCreated());
        postar(participacoes(maria), token, dia(sexta.getDayOfWeek().getValue(), sexta.plusWeeks(1)))
                .andExpect(status().isCreated());
        postar(ausencias(maria), token, "{\"data\":\"" + quinta + "\"}").andExpect(status().isCreated());

        String tokenMaria = tokenFeirante("11987654321", "483915");
        buscar("/api/v1/feirante/carteirinha", tokenMaria)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dias", hasSize(2)))
                .andExpect(jsonPath("$.dias[?(@.diaSemana == " + quinta.getDayOfWeek().getValue()
                        + ")].local").value("Estacionamento de Samambaia"))
                .andExpect(jsonPath("$.dias[?(@.diaSemana == " + sexta.getDayOfWeek().getValue()
                        + ")].desde").value(sexta.plusWeeks(1).toString()))
                .andExpect(jsonPath("$.dias[?(@.diaSemana == " + sexta.getDayOfWeek().getValue()
                        + ")].local").value("Local da feira"))
                .andExpect(jsonPath("$.ausencias[0]").value(quinta.toString()));

        postar(participacoes(maria), tokenMaria, dia(quinta.getDayOfWeek().getValue(), null))
                .andExpect(status().isForbidden());
        postar(ausencias(maria), tokenMaria, "{\"data\":\"" + quinta.plusWeeks(1) + "\"}")
                .andExpect(status().isForbidden());
        buscar(participacoes(maria), tokenMaria).andExpect(status().isForbidden());
    }

    @Test
    void carteirinhaSemDiasMarcadosTrazListasVazias() throws Exception {
        cadastrar("Ana", "11987654324", "483915");
        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654324", "483915"))
                .andExpect(jsonPath("$.dias").isEmpty())
                .andExpect(jsonPath("$.ausencias").isEmpty());
    }
}
