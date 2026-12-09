package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;

import br.org.associacaofeirantes.auth.service.HashDeSegredo;
import org.junit.jupiter.api.Test;

class HashDeSegredoTest {

    @Test
    void usaBcryptCusto11ComSalEConfere() {
        HashDeSegredo hasher = new HashDeSegredo("pepper-a");
        String h1 = hasher.hash("483915");
        String h2 = hasher.hash("483915");
        assertThat(h1).startsWith("$2a$11$").isNotEqualTo(h2).doesNotContain("483915");
        assertThat(hasher.confere("483915", h1)).isTrue();
        assertThat(hasher.confere("483916", h1)).isFalse();
    }

    @Test
    void trocarOPepperInvalidaOsHashes() {
        String hash = new HashDeSegredo("pepper-a").hash("483915");
        assertThat(new HashDeSegredo("pepper-b").confere("483915", hash)).isFalse();
    }
}
