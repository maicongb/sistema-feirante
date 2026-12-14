package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.auth.service.DiretoriaInicializador;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** F2-S1, critério 15: a variável de ambiente só cria a primeira conta (AR-2, P-2), com troca obrigatória (SEG-01). */
class DiretoriaInicializadorIT extends IntegracaoBase {

    @Autowired
    private DiretoriaInicializador inicializador;

    @Test
    void bancoVazioGanhaAContaInicialComNomeETrocaPendente() {
        jdbc.execute("TRUNCATE auditoria, associado_status_hist, associado, usuario RESTART IDENTITY CASCADE");
        assertThat(inicializador.garantirContaInicial()).isTrue();
        var conta = jdbc.queryForMap("SELECT nome, login, deve_trocar_senha, ativo FROM usuario");
        assertThat(conta.get("nome")).isEqualTo("Diretoria");
        assertThat(conta.get("login")).isEqualTo(EMAIL_DIRETORIA);
        assertThat(conta.get("deve_trocar_senha")).isEqualTo(true);
        assertThat(conta.get("ativo")).isEqualTo(true);
    }

    @Test
    void contaDesativadaTambemImpedeCriarOutra() {
        jdbc.update("UPDATE usuario SET ativo = false WHERE perfil = 'DIRETORIA'");
        assertThat(inicializador.garantirContaInicial()).isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM usuario WHERE perfil = 'DIRETORIA'", Integer.class))
                .isEqualTo(1);
    }
}
