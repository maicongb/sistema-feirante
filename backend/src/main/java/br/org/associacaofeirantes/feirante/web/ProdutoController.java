package br.org.associacaofeirantes.feirante.web;

import br.org.associacaofeirantes.feirante.domain.Produto;
import br.org.associacaofeirantes.feirante.service.BancaService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/feirante/produtos")
class ProdutoController {

    private final BancaService servico;

    ProdutoController(BancaService servico) {
        this.servico = servico;
    }

    record ProdutoRequisicao(
            @NotBlank(message = "Informe o nome do produto.") @Size(max = 60, message = "Use até 60 letras.")
            String nome,
            @NotNull(message = "Escolha uma categoria.") Long categoriaId,
            @Size(max = 140, message = "Use até 140 letras.") String descricaoCurta,
            @Size(max = 40, message = "Use até 40 letras.") String precoInfo,
            BigDecimal preco,
            @Size(max = 10, message = "Escolha uma unidade da lista.") String unidade) {
    }

    record DisponibilidadeRequisicao(@NotNull(message = "Informe se está disponível.") Boolean disponivel) {
    }

    record ProdutoResposta(Long id, String nome, Long categoriaId, String categoria, String descricaoCurta,
            String precoInfo, BigDecimal preco, String unidade, boolean disponivel, UUID fotoId) {
        static ProdutoResposta de(Produto p) {
            return new ProdutoResposta(p.id(), p.nome(), p.categoria().id(), p.categoria().nome(), p.descricaoCurta(),
                    p.precoInfo(), p.preco(), p.unidade() == null ? null : p.unidade().name(), p.disponivel(),
                    p.fotoArquivoId());
        }
    }

    @GetMapping
    List<ProdutoResposta> listar(@AuthenticationPrincipal Jwt jwt) {
        return servico.meusProdutos(AssociadoDoToken.de(jwt)).stream().map(ProdutoResposta::de).toList();
    }

    @PostMapping
    ResponseEntity<ProdutoResposta> cadastrar(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody ProdutoRequisicao r) {
        Produto p = servico.cadastrarProduto(AssociadoDoToken.de(jwt), r.nome(), r.categoriaId(), r.descricaoCurta(),
                r.precoInfo(), r.preco(), r.unidade());
        return ResponseEntity.status(HttpStatus.CREATED).body(ProdutoResposta.de(p));
    }

    @PutMapping("/{id}")
    ProdutoResposta alterar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody ProdutoRequisicao r) {
        return ProdutoResposta.de(servico.alterarProduto(AssociadoDoToken.de(jwt), id, r.nome(), r.categoriaId(),
                r.descricaoCurta(), r.precoInfo(), r.preco(), r.unidade()));
    }

    /** Desativa, não apaga. */
    @DeleteMapping("/{id}")
    ResponseEntity<Void> remover(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.removerProduto(AssociadoDoToken.de(jwt), id);
        return ResponseEntity.noContent().build();
    }

    /** Valor absoluto: repetir dá o mesmo resultado, o que deixa a fila do aparelho reenviar sem risco. */
    @PutMapping("/{id}/disponibilidade")
    ProdutoResposta disponibilidade(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody DisponibilidadeRequisicao r) {
        return ProdutoResposta.de(servico.marcarDisponibilidade(AssociadoDoToken.de(jwt), id, r.disponivel()));
    }
}
