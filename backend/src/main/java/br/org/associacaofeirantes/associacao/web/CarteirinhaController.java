package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.associacao.service.AssociadoService;
import br.org.associacaofeirantes.associacao.service.DiasDaBancaService;
import br.org.associacaofeirantes.associacao.service.FotoDoAssociado;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** INV-4: o associado vem sempre do token. Não existe parâmetro de id. */
@RestController
@RequestMapping("/api/v1/feirante/carteirinha")
class CarteirinhaController {

    private final AssociadoService servico;
    private final FotoDoAssociado fotos;
    private final DiasDaBancaService diasDaBanca;

    CarteirinhaController(AssociadoService servico, FotoDoAssociado fotos, DiasDaBancaService diasDaBanca) {
        this.servico = servico;
        this.fotos = fotos;
        this.diasDaBanca = diasDaBanca;
    }

    /** Boxes vinculados hoje, na ordem da feira (lugar, setor e número). {@code local} chegou na FI-S2. */
    record BoxResposta(String numero, String setor, String local) {
    }

    /**
     * Dia da semana em que ele vai, com o lugar de costume (FI-S3). {@code desde} só vem quando o dia ainda vai
     * começar; {@code ate} só vem quando o dia tem data de fim.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record DiaResposta(int diaSemana, String local, LocalDate desde, LocalDate ate) {
    }

    record CarteirinhaResposta(String nome, String telefone, String status, List<BoxResposta> boxes,
            Instant atualizadoEm, UUID fotoId, List<DiaResposta> dias, List<LocalDate> ausencias) {
    }

    @GetMapping
    CarteirinhaResposta carteirinha(@AuthenticationPrincipal Jwt jwt) {
        AssociadoService.ComBoxes c = servico.carteirinha(associadoDoToken(jwt));
        List<BoxResposta> boxes = c.boxes().stream()
                .map(v -> new BoxResposta(v.box().numero(), v.box().setor().nome(), v.box().setor().local().nome())).toList();
        LocalDate hoje = LocalDate.now(servico.relogio());
        DiasDaBancaService.DiasDoFeirante d = diasDaBanca.doFeirante(c.associado().id());
        List<DiaResposta> dias = d.dias().stream()
                .map(x -> new DiaResposta(x.participacao().diaSemana(), x.local() == null ? null : x.local().nome(),
                        x.participacao().inicio().isAfter(hoje) ? x.participacao().inicio() : null,
                        x.participacao().fim()))
                .toList();
        List<LocalDate> ausencias = d.ausencias().stream().map(a -> a.data()).toList();
        return new CarteirinhaResposta(c.associado().nome(), c.associado().telefone(),
                c.associado().status().valor(), boxes, servico.relogio().instant(), c.associado().fotoArquivoId(),
                dias, ausencias);
    }

    /**
     * A foto da própria carteirinha, na miniatura (F2-S5). {@code no-store}: o app guarda uma cópia só no IndexedDB,
     * que é apagado quando o feirante sai.
     */
    @GetMapping("/foto")
    ResponseEntity<byte[]> foto(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(fotos.doFeirante(associadoDoToken(jwt)));
    }

    private static long associadoDoToken(Jwt jwt) {
        Object claim = jwt.getClaim("associadoId");
        if (!(claim instanceof Number associadoId)) {
            throw new NegocioException(HttpStatus.NOT_FOUND, "NAO_ENCONTRADO", "Carteirinha não encontrada.");
        }
        return associadoId.longValue();
    }
}
