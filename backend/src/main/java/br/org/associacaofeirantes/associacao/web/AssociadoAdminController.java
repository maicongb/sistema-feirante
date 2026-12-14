package br.org.associacaofeirantes.associacao.web;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.CorpoDoEnvio;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.domain.MudancaDeStatus;
import br.org.associacaofeirantes.associacao.service.AssociadoService;
import br.org.associacaofeirantes.associacao.service.FotoDoAssociado;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.math.BigDecimal;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/associados")
class AssociadoAdminController {

    private final AssociadoService servico;
    private final FotoDoAssociado fotos;

    AssociadoAdminController(AssociadoService servico, FotoDoAssociado fotos) {
        this.servico = servico;
        this.fotos = fotos;
    }

    record NovoAssociadoRequisicao(
            @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 letras.") String nome,
            @NotBlank(message = "Informe o telefone.") @Size(max = 30, message = "Telefone inválido.")
            String telefone,
            @Pattern(regexp = "\\d{6}", message = "O PIN precisa ter 6 números.") String pinInicial) {
    }

    record NovoPinRequisicao(
            @Pattern(regexp = "\\d{6}", message = "O PIN precisa ter 6 números.") String pinNovo) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record AssociadoCriadoResposta(Long id, String nome, String telefone, String status, Instant criadoEm,
            String pinGerado) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record PinGeradoResposta(String pinGerado) {
    }

    record AssociadoResumo(Long id, String nome, String telefone, String status, Instant criadoEm,
            BigDecimal valorEmAberto, BigDecimal valorVencido, boolean emAtraso, boolean pagamentoInformado,
            LocalDate inadimplenteDesde, boolean visivelNaVitrine) {
    }

    record EdicaoRequisicao(
            @NotBlank(message = "Informe o nome.") @Size(max = 120, message = "Use até 120 letras.") String nome,
            @NotBlank(message = "Informe o telefone.") @Size(max = 30, message = "Telefone inválido.")
            String telefone) {
    }

    record StatusRequisicao(
            @NotBlank(message = "Escolha o status.") String status,
            @Size(max = 300, message = "Use até 300 letras.") String motivo) {
    }

    record BoxDoAssociado(Long id, String numero, String setor, String local, LocalDate desde) {
    }

    record AssociadoDetalhe(Long id, String nome, String telefone, String status, Instant criadoEm,
            Instant atualizadoEm, List<BoxDoAssociado> boxes, BigDecimal valorEmAberto, BigDecimal valorVencido,
            boolean emAtraso, boolean pagamentoInformado, LocalDate inadimplenteDesde,
            boolean visivelNaVitrine, UUID fotoId, boolean acessoAtivo) {
    }

    record DesligamentoRequisicao(@Size(max = 300, message = "Use até 300 letras.") String motivo) {
    }

    record MudancaDeStatusResposta(Long id, String statusAnterior, String statusNovo, String origem,
            Long autorId, String motivo, Instant criadoEm) {
    }

    record PaginaResposta<T>(List<T> content, int page, int size, long totalElements) {
    }

    @PostMapping
    ResponseEntity<AssociadoCriadoResposta> cadastrar(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody NovoAssociadoRequisicao r) {
        AssociadoService.Cadastrado c = servico.cadastrar(r.nome(), r.telefone(), r.pinInicial(),
                Long.parseLong(jwt.getSubject()));
        Associado a = c.associado();
        return ResponseEntity.status(HttpStatus.CREATED).body(new AssociadoCriadoResposta(a.id(), a.nome(),
                a.telefone(), a.status().valor(), a.criadoEm(), c.pinGerado()));
    }

    @GetMapping
    PaginaResposta<AssociadoResumo> listar(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size, @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "false") boolean emAtraso,
            @RequestParam(defaultValue = "false") boolean pagamentoInformado) {
        var pagina = servico.listar(page, size, status, emAtraso, pagamentoInformado);
        List<AssociadoResumo> itens = pagina.getContent().stream()
                .map(c -> new AssociadoResumo(c.associado().id(), c.associado().nome(), c.associado().telefone(),
                        c.associado().status().valor(), c.associado().criadoEm(), c.resumo().emAberto(),
                        c.resumo().vencido(), c.resumo().emAtraso(), c.resumo().pagamentoInformado(),
                        c.associado().inadimplenteDesde(), c.associado().visivelVitrine()))
                .toList();
        return new PaginaResposta<>(itens, pagina.getNumber(), pagina.getSize(), pagina.getTotalElements());
    }

    @PutMapping("/{id}/pin")
    ResponseEntity<PinGeradoResposta> redefinirPin(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) NovoPinRequisicao r) {
        String pinNovo = r == null ? null : r.pinNovo();
        String gerado = servico.redefinirPin(id, pinNovo, Long.parseLong(jwt.getSubject()));
        return gerado == null ? ResponseEntity.noContent().build()
                : ResponseEntity.ok(new PinGeradoResposta(gerado));
    }

    @GetMapping("/{id}")
    AssociadoDetalhe detalhe(@PathVariable long id) {
        return detalhe(servico.detalhe(id));
    }

    @PutMapping("/{id}")
    AssociadoDetalhe editar(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody EdicaoRequisicao r) {
        return detalhe(servico.editar(id, r.nome(), r.telefone(), Long.parseLong(jwt.getSubject())));
    }

    @PatchMapping("/{id}/status")
    AssociadoDetalhe mudarStatus(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody StatusRequisicao r) {
        servico.mudarStatus(id, r.status(), r.motivo(), Long.parseLong(jwt.getSubject()));
        return detalhe(servico.detalhe(id));
    }

    /** SEG-04: o feirante perde o acesso ao app e fica suspenso. */
    @PostMapping("/{id}/acesso/desligar")
    AssociadoDetalhe desligarAcesso(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            @Valid @RequestBody(required = false) DesligamentoRequisicao r) {
        servico.desligarAcesso(id, r == null ? null : r.motivo(), Long.parseLong(jwt.getSubject()));
        return detalhe(servico.detalhe(id));
    }

    /** SEG-04: o feirante volta a entrar com o mesmo PIN. O status continua o que estava. */
    @PostMapping("/{id}/acesso/religar")
    AssociadoDetalhe religarAcesso(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        servico.religarAcesso(id, Long.parseLong(jwt.getSubject()));
        return detalhe(servico.detalhe(id));
    }

    @GetMapping("/{id}/historico-status")
    List<MudancaDeStatusResposta> historico(@PathVariable long id) {
        return servico.historicoDeStatus(id).stream().map(AssociadoAdminController::mudanca).toList();
    }

    /**
     * Foto da carteirinha (F2-S5, US-07). Só a Diretoria põe, troca e remove (DF-8). O corpo é a própria imagem, lido
     * com o limite de {@link Arquivos#LIMITE_DO_ENVIO_DE_FOTO}; o tipo é conferido pelo conteúdo. Só sobe com
     * conexão, fora da fila de escrita (DF-7).
     */
    @PutMapping("/{id}/foto")
    AssociadoDetalhe colocarFoto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id,
            HttpServletRequest requisicao) throws IOException {
        byte[] corpo = CorpoDoEnvio.ler(requisicao.getInputStream(), requisicao.getContentLengthLong(),
                Arquivos.LIMITE_DO_ENVIO_DE_FOTO);
        fotos.colocar(id, Long.parseLong(jwt.getSubject()), corpo);
        return detalhe(servico.detalhe(id));
    }

    @DeleteMapping("/{id}/foto")
    AssociadoDetalhe removerFoto(@AuthenticationPrincipal Jwt jwt, @PathVariable long id) {
        fotos.remover(id, Long.parseLong(jwt.getSubject()));
        return detalhe(servico.detalhe(id));
    }

    /** A miniatura, que é o que a carteirinha mostra. Nunca fica em cache: é dado pessoal. */
    @GetMapping("/{id}/foto")
    ResponseEntity<byte[]> foto(@PathVariable long id) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(fotos.daDiretoria(id));
    }

    private AssociadoDetalhe detalhe(AssociadoService.ComBoxes c) {
        Associado a = c.associado();
        List<BoxDoAssociado> boxes = c.boxes().stream()
                .map(v -> new BoxDoAssociado(v.box().id(), v.box().numero(), v.box().setor().nome(),
                        v.box().setor().local().nome(), v.inicio()))
                .toList();
        var resumo = servico.resumoFinanceiro(a.id());
        return new AssociadoDetalhe(a.id(), a.nome(), a.telefone(), a.status().valor(), a.criadoEm(),
                a.atualizadoEm(), boxes, resumo.emAberto(), resumo.vencido(), resumo.emAtraso(),
                resumo.pagamentoInformado(), a.inadimplenteDesde(), a.visivelVitrine(), a.fotoArquivoId(),
                servico.acessoAtivo(a));
    }

    private static MudancaDeStatusResposta mudanca(MudancaDeStatus m) {
        return new MudancaDeStatusResposta(m.id(), m.statusAnterior() == null ? null : m.statusAnterior().valor(),
                m.statusNovo().valor(), m.origem().name(), m.usuarioId(), m.motivo(), m.criadoEm());
    }
}
