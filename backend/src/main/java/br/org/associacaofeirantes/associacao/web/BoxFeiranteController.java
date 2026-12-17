package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.domain.Box;
import br.org.associacaofeirantes.associacao.service.SetorBoxService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * O feirante marca no mapa a posição dos boxes que são dele (INV-4: o associado vem sempre do token). Box de outro
 * feirante responde "não encontrado".
 */
@RestController
@RequestMapping("/api/v1/feirante/boxes")
class BoxFeiranteController {

    private final SetorBoxService servico;

    BoxFeiranteController(SetorBoxService servico) {
        this.servico = servico;
    }

    /** {@code latitude} e {@code longitude} nulas: sem posição ainda. */
    record BoxResposta(Long id, String numero, String setor, String local, BigDecimal latitude,
            BigDecimal longitude) {
        static BoxResposta de(Box b) {
            return new BoxResposta(b.id(), b.numero(), b.setor().nome(), b.setor().local().nome(), b.latitude(),
                    b.longitude());
        }
    }

    @GetMapping
    List<BoxResposta> meus(@AuthenticationPrincipal Jwt jwt) {
        return servico.boxesDoAssociado(associadoDoToken(jwt)).stream().map(BoxResposta::de).toList();
    }

    @PutMapping("/{id}/posicao")
    BoxResposta posicionar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody BoxAdminController.PosicaoRequisicao r) {
        if (r.latitude() == null || r.longitude() == null) {
            throw NegocioException.campoInvalido("latitude", "Informe latitude e longitude.");
        }
        return BoxResposta.de(servico.posicionar(id, r.latitude(), r.longitude(), associadoDoToken(jwt),
                Long.parseLong(jwt.getSubject())).box());
    }

    @DeleteMapping("/{id}/posicao")
    ResponseEntity<Void> apagar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.posicionar(id, null, null, associadoDoToken(jwt), Long.parseLong(jwt.getSubject()));
        return ResponseEntity.noContent().build();
    }

    private static long associadoDoToken(Jwt jwt) {
        if (!(jwt.getClaim("associadoId") instanceof Number associadoId)) {
            throw new NegocioException(HttpStatus.NOT_FOUND, "NAO_ENCONTRADO", "Box não encontrado.");
        }
        return associadoId.longValue();
    }
}
