package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.shared.erro.NegocioException;
import org.springframework.security.oauth2.jwt.Jwt;

/** O associado vem sempre do token, nunca da URL nem do corpo (Arquitetura 4.1). */
final class AssociadoDoToken {

    private AssociadoDoToken() {
    }

    static long de(Jwt jwt) {
        if (!(jwt.getClaim("associadoId") instanceof Number associadoId)) {
            throw NegocioException.naoEncontrado("Cadastro não encontrado.");
        }
        return associadoId.longValue();
    }
}
