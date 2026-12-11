package br.org.associacaofeirantes.associacao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** US-02 e pronto 1 da S2: mudança de status com histórico (RN-ASS-05, RN-STA-03). */
class StatusAssociadoIT extends IntegracaoBase {

    private static final String SUSPENDER = "{\"status\":\"suspenso\",\"motivo\":\"Pedido da assembleia\"}";
    private static final String REATIVAR = "{\"status\":\"ativo\"}";

    @Test
    void suspenderGravaQuemQuandoDeQualParaQualETiraDaVitrine() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        long diretoriaId = jdbc.queryForObject("SELECT id FROM usuario WHERE perfil = 'DIRETORIA'", Long.class);

        corrigir("/api/v1/admin/associados/" + id + "/status", token, SUSPENDER)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("suspenso"));

        Map<String, Object> linha = jdbc.queryForMap("SELECT * FROM associado_status_hist WHERE associado_id = ?", id);
        assertThat(linha).containsEntry("status_anterior", "ativo").containsEntry("status_novo", "suspenso")
                .containsEntry("origem", "DIRETORIA").containsEntry("usuario_id", diretoriaId)
                .containsEntry("motivo", "Pedido da assembleia");
        assertThat(linha.get("criado_em")).isNotNull();
        assertThat(jdbc.queryForObject("SELECT visivel_vitrine FROM associado WHERE id = ?", Boolean.class, id))
                .isFalse();
        assertThat(contarAuditoria("STATUS_ALTERADO")).isEqualTo(1);

        buscar("/api/v1/admin/associados/" + id + "/historico-status", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].statusAnterior").value("ativo"))
                .andExpect(jsonPath("$[0].statusNovo").value("suspenso"))
                .andExpect(jsonPath("$[0].origem").value("DIRETORIA"))
                .andExpect(jsonPath("$[0].autorId").value(diretoriaId))
                .andExpect(jsonPath("$[0].motivo").value("Pedido da assembleia"))
                .andExpect(jsonPath("$[0].criadoEm").exists());
    }

    @Test
    void reativarDevolveAAtivoEVoltaAVitrine() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        corrigir("/api/v1/admin/associados/" + id + "/status", token, SUSPENDER).andExpect(status().isOk());

        corrigir("/api/v1/admin/associados/" + id + "/status", token, REATIVAR)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ativo"));

        assertThat(jdbc.queryForObject("SELECT visivel_vitrine FROM associado WHERE id = ?", Boolean.class, id))
                .isTrue();
        buscar("/api/v1/admin/associados/" + id + "/historico-status", token)
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].statusAnterior").value("suspenso"))
                .andExpect(jsonPath("$[0].statusNovo").value("ativo"))
                .andExpect(jsonPath("$[0].motivo").doesNotExist());
        buscar("/api/v1/feirante/carteirinha", tokenFeirante("11987654321", "483915"))
                .andExpect(jsonPath("$.status").value("ativo"));
    }

    @Test
    void pedirOMesmoStatusNaoGeraHistorico() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        corrigir("/api/v1/admin/associados/" + id + "/status", token, REATIVAR)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ativo"));
        assertThat(contar("associado_status_hist")).isZero();
    }

    @Test
    void inadimplenteEDoSistemaNaoDaDiretoria() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        corrigir("/api/v1/admin/associados/" + id + "/status", token, "{\"status\":\"inadimplente\"}")
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("STATUS_INVALIDO"));
        corrigir("/api/v1/admin/associados/" + id + "/status", token, "{\"status\":\"qualquer\"}")
                .andExpect(status().isUnprocessableContent());

        // Inadimplente só sai com a baixa (S6/S7): a Diretoria não o devolve a ativo por aqui.
        jdbc.update("UPDATE associado SET status = 'inadimplente' WHERE id = ?", id);
        corrigir("/api/v1/admin/associados/" + id + "/status", token, REATIVAR)
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("STATUS_INVALIDO"));
        corrigir("/api/v1/admin/associados/" + id + "/status", token, SUSPENDER).andExpect(status().isOk());
        assertThat(contar("associado_status_hist")).isEqualTo(1);
    }

    @Test
    void validaCorpoEAssociado() throws Exception {
        String token = tokenDiretoria();
        long id = cadastrar("Maria", "11987654321", "483915");
        corrigir("/api/v1/admin/associados/" + id + "/status", token, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.status").value("Escolha o status."));
        corrigir("/api/v1/admin/associados/" + id + "/status", token,
                "{\"status\":\"suspenso\",\"motivo\":\"" + "x".repeat(301) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.motivo").exists());
        corrigir("/api/v1/admin/associados/999/status", token, SUSPENDER)
                .andExpect(status().isNotFound());
        buscar("/api/v1/admin/associados/999/historico-status", token).andExpect(status().isNotFound());
    }

    @Test
    void feiranteNaoMudaStatus() throws Exception {
        long id = cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        corrigir("/api/v1/admin/associados/" + id + "/status", feirante, SUSPENDER)
                .andExpect(status().isForbidden());
        buscar("/api/v1/admin/associados/" + id + "/historico-status", feirante).andExpect(status().isForbidden());
    }

    private long contarAuditoria(String acao) {
        Long total = jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE acao = ?", Long.class, acao);
        return total == null ? 0 : total;
    }
}
