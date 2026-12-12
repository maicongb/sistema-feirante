package br.org.associacaofeirantes.auth.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class UsuarioTest {

    private final Instant agora = Instant.parse("2026-12-12T12:00:00Z");

    @Test
    void desativarEReativarDerrubamOsTokensEZeramOBloqueio() {
        Usuario u = Usuario.daDiretoria("Ana", "ana@teste.local", "hash", true, agora);
        assertThat(u.nome()).isEqualTo("Ana");
        assertThat(u.perfil()).isEqualTo(Perfil.DIRETORIA);
        assertThat(u.ativo()).isTrue();

        u.desativar(agora);
        assertThat(u.ativo()).isFalse();
        assertThat(u.versaoToken()).isEqualTo(1);

        for (int i = 0; i < Usuario.MAX_FALHAS; i++) {
            u.registrarFalha(agora);
        }
        assertThat(u.estaBloqueado(agora)).isTrue();

        u.reativar(agora);
        assertThat(u.ativo()).isTrue();
        assertThat(u.versaoToken()).isEqualTo(2);
        assertThat(u.estaBloqueado(agora)).isFalse();
        assertThat(u.deveTrocarSenha()).isTrue();
    }

    @Test
    void redefinirExigeTrocaETrocarEncerraAPendencia() {
        Usuario u = Usuario.daDiretoria("Ana", "ana@teste.local", "hash", false, agora);
        u.trocarSegredo("outro", true, agora);
        assertThat(u.deveTrocarSenha()).isTrue();
        assertThat(u.versaoToken()).isEqualTo(1);
        u.trocarSegredo("mais-um", false, agora);
        assertThat(u.deveTrocarSenha()).isFalse();
        assertThat(u.versaoToken()).isEqualTo(2);
    }
}
