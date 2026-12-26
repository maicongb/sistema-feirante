package br.org.associacaofeirantes.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

/** AUD-01 e AUD-02: o caminho que os filtros conferem é o decodificado, o mesmo que o Spring usa para rotear. */
class CaminhoDaRequisicaoTest {

    @Test
    void letraEmCodigoPercentualViraALetra() {
        assertThat(CaminhoDaRequisicao.de(new MockHttpServletRequest("GET", "/api/v1/%61dmin/contas")))
                .isEqualTo("/api/v1/admin/contas");
        assertThat(CaminhoDaRequisicao.de(new MockHttpServletRequest("POST", "/api/v1/%61%75th/feirante/login")))
                .isEqualTo("/api/v1/auth/feirante/login");
    }

    @Test
    void caminhoSemCodigoFicaIgual() {
        assertThat(CaminhoDaRequisicao.de(new MockHttpServletRequest("GET", "/api/v1/public/feira")))
                .isEqualTo("/api/v1/public/feira");
    }

    @Test
    void contextoDaAplicacaoSai() {
        MockHttpServletRequest requisicao = new MockHttpServletRequest("GET", "/app/api/v1/%61dmin/contas");
        requisicao.setContextPath("/app");
        assertThat(CaminhoDaRequisicao.de(requisicao)).isEqualTo("/api/v1/admin/contas");
    }
}
