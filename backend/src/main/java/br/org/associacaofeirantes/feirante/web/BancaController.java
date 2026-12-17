package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.feirante.service.BancaService;
import br.org.associacaofeirantes.feirante.service.BancaService.BancaDoFeirante;
import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import br.org.associacaofeirantes.shared.aovivo.RespostaAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import br.org.associacaofeirantes.shared.util.ChavePix;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/v1/feirante/banca")
class BancaController {

    private static final int APARELHOS_POR_FEIRANTE = 5;

    private final BancaService servico;
    private final CanaisAoVivo canais;

    BancaController(BancaService servico, CanaisAoVivo canais) {
        this.servico = servico;
        this.canais = canais;
    }

    /**
     * Canal ao vivo das telas Produtos e Minha banca: avisa (sem dado) quando outro aparelho do mesmo feirante mudou
     * algo, e a tela busca de novo. Mesmo tópico e mesmo limite de aparelhos do canal das reservas.
     */
    @GetMapping("/eventos")
    ResponseEntity<SseEmitter> eventos(@AuthenticationPrincipal Jwt jwt) {
        return RespostaAoVivo.de(canais.abrirSubstituindo(Topicos.feirante(AssociadoDoToken.de(jwt)),
                APARELHOS_POR_FEIRANTE));
    }

    record BancaRequisicao(
            @NotBlank(message = "Informe o nome da banca.") @Size(max = 60, message = "Use até 60 letras.")
            String nome,
            @Size(max = 300, message = "Use até 300 letras.") String descricao,
            @Size(max = 30, message = "Número inválido. Use DDD e número.") String whatsappComercial) {
    }

    /** Pix da banca. O PIN vai junto e nunca volta na resposta. */
    record PixRequisicao(@Size(max = 100, message = "Chave não reconhecida.") String chave,
            @Size(max = 60, message = "Use até 25 letras.") String titular,
            @Size(max = 40, message = "Use até 15 letras.") String cidade,
            @Size(max = 12, message = "PIN incorreto.") String pin) {
    }

    record RemocaoDoPixRequisicao(@Size(max = 12, message = "PIN incorreto.") String pin) {
    }

    /**
     * Pix da banca. {@code pix} nulo quando não há chave; {@code pixAlteradoEm} fica mesmo depois de tirar a chave,
     * para o feirante ver a última mudança.
     */
    record PixResposta(String chave, String tipo, String titular, String cidade) {
        static PixResposta de(String chave, String titular, String cidade) {
            if (chave == null) {
                return null;
            }
            String tipo = ChavePix.reconhecer(chave).map(r -> r.tipo().name()).orElse(null);
            return new PixResposta(chave, tipo, titular, cidade);
        }
    }

    record BancaResposta(Long id, String nome, String descricao, String whatsappComercial, boolean visivelNaVitrine,
            String motivoOculta, boolean primeiraAbertura, UUID fotoId, PixResposta pix, Instant pixAlteradoEm) {
        static BancaResposta de(BancaDoFeirante b) {
            return new BancaResposta(b.banca().id(), b.banca().nome(), b.banca().descricao(),
                    b.banca().whatsappComercial(), b.motivoOculta() == null,
                    b.motivoOculta() == null ? null : b.motivoOculta().name(), !b.banca().revisada(),
                    b.banca().fotoArquivoId(), PixResposta.de(b.banca().pixChave(), b.banca().pixTitular(),
                            b.banca().pixCidade()),
                    b.banca().pixAlteradoEm());
        }
    }

    /** Cria a banca na primeira chamada (D-2). */
    @GetMapping
    BancaResposta minhaBanca(@AuthenticationPrincipal Jwt jwt) {
        return BancaResposta.de(servico.minhaBanca(AssociadoDoToken.de(jwt)));
    }

    @PutMapping
    BancaResposta alterar(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody BancaRequisicao r) {
        return BancaResposta.de(servico.alterarBanca(AssociadoDoToken.de(jwt), r.nome(), r.descricao(),
                r.whatsappComercial()));
    }

    /** Pix da banca: cadastrar ou trocar a chave, com o PIN. Só com conexão (fora da fila de envio). */
    @PutMapping("/pix")
    BancaResposta definirPix(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PixRequisicao r) {
        return BancaResposta.de(servico.definirPix(AssociadoDoToken.de(jwt), Long.parseLong(jwt.getSubject()),
                r.chave(), r.titular(), r.cidade(), r.pin()));
    }

    /** Pix da banca: tirar a chave, com o PIN. */
    @PostMapping("/pix/remocao")
    BancaResposta removerPix(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody RemocaoDoPixRequisicao r) {
        return BancaResposta.de(servico.removerPix(AssociadoDoToken.de(jwt), Long.parseLong(jwt.getSubject()),
                r.pin()));
    }
}
