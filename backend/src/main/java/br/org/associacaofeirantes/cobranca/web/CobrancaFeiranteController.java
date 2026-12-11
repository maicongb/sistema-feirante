package br.org.associacaofeirantes.cobranca.web;

import br.org.associacaofeirantes.cobranca.service.CobrancaDoFeirante;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import java.util.List;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** O feirante vê e informa a própria cobrança (US-17 a US-19). Funciona em qualquer status, inclusive suspenso. */
@RestController
@RequestMapping("/api/v1/feirante")
class CobrancaFeiranteController {

    private final CobrancaDoFeirante servico;

    CobrancaFeiranteController(CobrancaDoFeirante servico) {
        this.servico = servico;
    }

    @GetMapping("/situacao")
    CobrancaDoFeirante.Situacao situacao(@AuthenticationPrincipal Jwt jwt) {
        return servico.situacao(associadoDo(jwt));
    }

    @GetMapping("/lancamentos")
    List<CobrancaDoFeirante.Lancamento> lancamentos(@AuthenticationPrincipal Jwt jwt) {
        return servico.lancamentos(associadoDo(jwt));
    }

    @GetMapping("/pagamento")
    CobrancaDoFeirante.Pagamento pagamento() {
        return servico.pagamento();
    }

    @PostMapping("/lancamentos/{id}/pagamento-informado")
    CobrancaDoFeirante.Informado informar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        return servico.informarPagamento(associadoDo(jwt), id);
    }

    /** O associado vem sempre do token, nunca da URL nem do corpo (Arquitetura 4.1). */
    private static long associadoDo(Jwt jwt) {
        if (!(jwt.getClaim("associadoId") instanceof Number associadoId)) {
            throw NegocioException.naoEncontrado("Cadastro não encontrado.");
        }
        return associadoId.longValue();
    }
}
