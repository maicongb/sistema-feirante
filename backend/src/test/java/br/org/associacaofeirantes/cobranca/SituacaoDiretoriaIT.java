package br.org.associacaofeirantes.cobranca;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import static org.assertj.core.api.Assertions.assertThat;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.beans.factory.annotation.Autowired;

/** US-16 (critério 25 da S6) e o efeito da cobrança no status (critério 27, reescrito na S7). */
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
        // S7: o vencido em aberto torna Maria INADIMPLENTE na hora (antes, na S6, ela seguia ATIVO).
        buscar(URL + "?status=ativo&emAtraso=true", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(0));
        buscar(URL + "?status=inadimplente", tokenDiretoria()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("Maria"));
        buscar(URL + "?status=outro", tokenDiretoria()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.status").exists());
        buscar(URL + "?emAtraso=true&status=inadimplente", tokenDiretoria())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].nome").value("Maria"));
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

    /**
     * Critério 27 (reescrito na S7): baixar, estornar e cancelar passam a mudar status e visibilidade, como a
     * seção 6.3 do plano da S7 diz. Na S6 este teste provava o contrário.
     */
    @Test
    void baixarEstornarECancelarMudamStatusEVisibilidade() throws Exception {
        configurar("100.00", 10);
        long maria = associadoComBoxes("Maria", "11987654321", "A1");
        String feirante = tokenFeirante("11987654321", "483915");
        cadastrarProduto(feirante, "Tomate", categoria("Hortifrúti"));
        long vencida = avulsa(maria, "10", hoje().minusDays(40));
        long outra = avulsa(maria, "10", hoje().minusDays(40));
        assertThat(statusGravado(maria)).isEqualTo("inadimplente");
        assertThat(visivelGravado(maria)).isFalse();
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(0));

        baixar(vencida, hoje().toString(), "PIX").andExpect(status().isOk());
        assertThat(statusGravado(maria)).isEqualTo("inadimplente");
        postar(ADMIN + "/lancamentos/" + outra + "/cancelamento", tokenDiretoria(), "{}").andExpect(status().isOk());
        assertThat(statusGravado(maria)).isEqualTo("ativo");
        assertThat(visivelGravado(maria)).isTrue();
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.totalElements").value(1));

        postar(ADMIN + "/lancamentos/" + vencida + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());
        assertThat(statusGravado(maria)).isEqualTo("inadimplente");
        assertThat(visivelGravado(maria)).isFalse();
        buscar(URL + "/" + maria, tokenDiretoria()).andExpect(jsonPath("$.status").value("inadimplente"))
                .andExpect(jsonPath("$.emAtraso").value(true))
                .andExpect(jsonPath("$.visivelNaVitrine").value(false))
                .andExpect(jsonPath("$.inadimplenteDesde").value(hoje().minusDays(40).toString()));
    }

    /** Critério 26: lista e ficha trazem a situação sem uma consulta por associado. */
    private String statusGravado(long id) {
        return jdbc.queryForObject("SELECT status FROM associado WHERE id = ?", String.class, id);
    }

    private boolean visivelGravado(long id) {
        return jdbc.queryForObject("SELECT visivel_vitrine FROM associado WHERE id = ?", Boolean.class, id);
    }
}
