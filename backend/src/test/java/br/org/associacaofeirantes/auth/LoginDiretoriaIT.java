package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.auth.service.DiretoriaInicializador;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class LoginDiretoriaIT extends IntegracaoBase {

    @Autowired
    private DiretoriaInicializador inicializador;

    @Test
    void entraComAContaInicialETokenDe8Horas() throws Exception {
        var r = postar("/api/v1/auth/diretoria/login", null,
                json("email", EMAIL_DIRETORIA.toUpperCase(), "senha", SENHA_DIRETORIA))
                .andExpect(status().isOk()).andExpect(jsonPath("$.deveTrocarPin").doesNotExist())
                .andExpect(jsonPath("$.deveTrocarSenha").value(false));
        Instant expira = Instant.parse(lerCampo(r, "$.expiraEm"));
        assertThat(Duration.between(relogio.instant(), expira))
                .isBetween(Duration.ofHours(8).minusMinutes(1), Duration.ofHours(8).plusMinutes(1));
        buscar("/api/v1/auth/me", lerCampo(r, "$.accessToken")).andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("DIRETORIA"))
                .andExpect(jsonPath("$.nome").value("Diretoria"));
    }

    @Test
    void recusaSenhaErradaComMensagemGenericaEBloqueia() throws Exception {
        String corpo = json("email", EMAIL_DIRETORIA, "senha", "senha-errada-123");
        String primeira = postar("/api/v1/auth/diretoria/login", null, corpo).andExpect(status().isUnauthorized())
                .andReturn().getResponse().getContentAsString();
        String inexistente = postar("/api/v1/auth/diretoria/login", null,
                json("email", "outra@teste.local", "senha", "senha-errada-123"))
                .andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(primeira).isEqualTo(inexistente);

        for (int i = 0; i < 4; i++) {
            postar("/api/v1/auth/diretoria/login", null, corpo).andExpect(status().isUnauthorized());
        }
        postar("/api/v1/auth/diretoria/login", null, corpo).andExpect(status().isLocked())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void contaInicialNaoDuplicaNaSegundaSubida() {
        assertThat(contar("usuario")).isEqualTo(1);
        assertThat(inicializador.garantirContaInicial()).isFalse();
        assertThat(inicializador.garantirContaInicial()).isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'", Integer.class))
                .isEqualTo(1);
    }

    @Test
    void criaAContaEmBancoLimpoUmaUnicaVez() {
        jdbc.execute("TRUNCATE auditoria, associado_status_hist, associado, usuario RESTART IDENTITY CASCADE");
        assertThat(inicializador.garantirContaInicial()).isTrue();
        assertThat(inicializador.garantirContaInicial()).isFalse();
        assertThat(contar("usuario")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT senha_hash FROM usuario", String.class))
                .startsWith("$2a$11$").doesNotContain(SENHA_DIRETORIA);
    }

    @Test
    void perfisSaoSeparados() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        String diretoria = tokenDiretoria();

        buscar("/api/v1/admin/associados", feirante).andExpect(status().isForbidden());
        buscar("/api/v1/admin/associados", null).andExpect(status().isUnauthorized());
        buscar("/api/v1/feirante/carteirinha", diretoria).andExpect(status().isForbidden());
        colocar("/api/v1/auth/pin", diretoria, json("pinAtual", "483915", "pinNovo", "719305"))
                .andExpect(status().isForbidden());
    }

    @Test
    void loginDeUmPerfilNaoAceitaCredencialDoOutro() throws Exception {
        cadastrar("Maria", "11987654321", "483915");
        postar("/api/v1/auth/diretoria/login", null, json("email", "11987654321", "senha", "483915"))
                .andExpect(status().isUnauthorized());
        tentarLoginFeirante(EMAIL_DIRETORIA, SENHA_DIRETORIA).andExpect(status().isUnauthorized());
    }
}
