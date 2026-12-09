package br.org.associacaofeirantes.auth.api;

import java.util.Optional;

/**
 * Implementada por quem conhece o associado (módulo associacao). Assim o auth não depende de ninguém
 * e ainda consegue pôr o associado no token e responder /auth/me.
 */
public interface IdentidadeFeirante {

    Optional<Long> associadoId(long usuarioId);

    Optional<String> nome(long usuarioId);
}
