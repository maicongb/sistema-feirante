package br.org.associacaofeirantes.cobranca;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.beans.factory.annotation.Autowired;

/** US-16 parcial (critério 25 da S6) e prova de que a S6 não mexe no status (critério 27). */
class SituacaoDiretoriaIT extends CobrancaBase {

    private static final String URL = ADMIN + "/associados";

    @Autowired
    private EntityManagerFactory fabrica;

    @Test
    void listaTrazValorEmAbertoEVencidoEFiltraEmAtraso() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        long ana = cadastrar("Ana", "11987654323", "483915");
        avulsa(maria, "100", hoje().minusDays(5));
        avulsa(maria, "40.50", hoje().plusDays(5));
        avulsa(jose, "30", hoje().plusDays(1));
        long paga = avulsa(ana, "20", hoje().minusDays(9));
        baixar(paga, hoje().toString(), "PIX").andExpect(status().isOk());
        long cancelada = avulsa(ana, "20", hoje().minusDays(9));
        postar(ADMIN + "/lancamentos/" + cancelada + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());

        buscar(URL, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].nome").value("Ana"))
                .andExpect(jsonPath("$.content[0].valorEmAberto").value(0.0))
                .andExpect(jsonPath("$.content[0].emAtraso").value(false))
                .andExpect(jsonPath("$.content[1].nome").value("José"))
                .andExpect(jsonPath("$.content[1].valorEmAberto").value(30.0))
                .andExpect(jsonPath("$.content[1].valorVencido").value(0.0))
                .andExpect(jsonPath("$.content[2].nome").value("Maria"))
                .andExpect(jsonPath("$.content[2].valorEmAberto").value(140.5))
                .andExpect(jsonPath("$.content[2].valorVencido").value(100.0))
                .andExpect(jsonPath("$.content[2].emAtraso").value(true));
        buscar(URL + "?emAtraso=true", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("Maria"));
        buscar(URL + "/" + maria, tokenDiretoria()).andExpect(jsonPath("$.valorEmAberto").value(140.5))
                .andExpect(jsonPath("$.valorVencido").value(100.0)).andExpect(jsonPath("$.emAtraso").value(true));
        buscar(URL + "/" + jose, tokenDiretoria()).andExpect(jsonPath("$.emAtraso").value(false));
    }

    @Test
    void filtraPorStatusEPorStatusJuntoComAtraso() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        avulsa(maria, "10", hoje().minusDays(1));
        avulsa(jose, "10", hoje().minusDays(1));
        mudarStatus(jose, "suspenso").andExpect(status().isOk());

        buscar(URL + "?status=suspenso", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("José"));
        buscar(URL + "?status=suspenso&emAtraso=true", tokenDiretoria())
                .andExpect(jsonPath("$.totalElements").value(1));
        buscar(URL + "?status=ativo&emAtraso=true", tokenDiretoria())
                .andExpect(jsonPath("$.content[0].nome").value("Maria"));
        buscar(URL + "?status=inadimplente", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(0));
        buscar(URL + "?status=outro", tokenDiretoria()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.status").exists());
        buscar(URL + "?emAtraso=true&status=inadimplente", tokenDiretoria())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    /**
     * Sem N+1: o JPA faz as consultas da página (contagem e associados) e o resumo financeiro é uma consulta só
     * por JDBC, então a quantidade não cresce com o tamanho da página.
     */
    @Test
    void paginaDe20AssociadosUsaUmNumeroFixoDeConsultas() throws Exception {
        for (int i = 0; i < 20; i++) {
            long id = cadastrar("Associado " + String.format("%02d", i), "119876543" + String.format("%02d", i),
                    "483915");
            avulsa(id, "10", hoje().minusDays(1));
        }
        String token = tokenDiretoria();
        buscar(URL + "?size=20", token).andExpect(status().isOk());
        var estatisticas = fabrica.unwrap(org.hibernate.SessionFactory.class).getStatistics();
        estatisticas.clear();
        buscar(URL + "?size=20", token).andExpect(jsonPath("$.content.length()").value(20));
        org.assertj.core.api.Assertions.assertThat(estatisticas.getPrepareStatementCount()).isLessThanOrEqualTo(3);
    }

    /** Critério 27: gerar, vencer, baixar, estornar e cancelar não mudam status nem visibilidade. */
    @Test
    void cobrancaNaoMudaStatusNemVisibilidade() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        String feirante = tokenFeirante("11987654321", "483915");
        cadastrarProduto(feirante, "Tomate", categoria("Hortifrúti"));
        gerar(competenciaAtual()).andExpect(jsonPath("$.criadas").value(1));
        long vencida = avulsa(maria, "10", hoje().minusDays(40));
        long outra = avulsa(maria, "10", hoje().minusDays(40));
        relogio.avancar(java.time.Duration.ofDays(60));
        baixar(vencida, hoje().toString(), "PIX").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + vencida + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + outra + "/cancelamento", tokenDiretoria(), "{}").andExpect(status().isOk());
        colocar(ADMIN + "/configuracao", tokenDiretoria(), "{\"valorPadraoBox\":80,\"diaVencimento\":5,"
                + "\"toleranciaDias\":0}").andExpect(status().isOk());

        buscar(URL + "/" + maria, tokenDiretoria()).andExpect(jsonPath("$.status").value("ativo"))
                .andExpect(jsonPath("$.emAtraso").value(true));
        org.assertj.core.api.Assertions.assertThat(
                jdbc.queryForObject("SELECT visivel_vitrine FROM associado WHERE id = ?", Boolean.class, maria))
                .isTrue();
        org.assertj.core.api.Assertions.assertThat(contar("associado_status_hist")).isEqualTo(0);
        buscar("/api/v1/public/bancas", null).andExpect(status().isOk());
    }
}
