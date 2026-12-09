package br.org.associacaofeirantes.associacao.service;

import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.auth.api.GestaoDeAcessoFeirante;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import java.time.Clock;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AssociadoService {

    public static final int TAMANHO_MAXIMO_PAGINA = 50;

    private final AssociadoRepository associados;
    private final GestaoDeAcessoFeirante acesso;
    private final AuditoriaService auditoria;
    private final Clock relogio;

    AssociadoService(AssociadoRepository associados, GestaoDeAcessoFeirante acesso, AuditoriaService auditoria,
            Clock relogio) {
        this.associados = associados;
        this.acesso = acesso;
        this.auditoria = auditoria;
        this.relogio = relogio;
    }

    public record Cadastrado(Associado associado, String pinGerado) {
    }

    /** Cria associado e acesso do feirante na mesma transação. Não cria banca (D-2). */
    @Transactional
    public Cadastrado cadastrar(String nome, String telefone, String pinInicial, long autorUsuarioId) {
        String e164 = Telefone.normalizar(telefone).orElseThrow(() -> new NegocioException(
                HttpStatus.BAD_REQUEST, "VALIDACAO", "Confira os campos e tente de novo.",
                Map.of("campos", Map.of("telefone", "Telefone inválido. Use DDD e número."))));
        if (associados.existsByTelefone(e164)) {
            throw new NegocioException(HttpStatus.CONFLICT, "TELEFONE_JA_CADASTRADO", "Telefone já cadastrado.");
        }
        GestaoDeAcessoFeirante.AcessoCriado criado = acesso.criarAcesso(e164, pinInicial);
        Associado associado = associados
                .saveAndFlush(Associado.novo(criado.usuarioId(), nome.trim(), e164, relogio.instant()));
        auditoria.registrar("associado", associado.id(), "ASSOCIADO_CRIADO", autorUsuarioId,
                Map.of("pinOrigem", pinInicial == null ? "gerado" : "informado"));
        return new Cadastrado(associado, criado.pinGerado());
    }

    @Transactional(readOnly = true)
    public Page<Associado> listar(int pagina, int tamanho) {
        int tam = Math.min(Math.max(tamanho, 1), TAMANHO_MAXIMO_PAGINA);
        return associados.findAll(PageRequest.of(Math.max(pagina, 0), tam, Sort.by("nome", "id")));
    }

    /** Devolve o PIN só se o sistema o gerou. */
    @Transactional
    public String redefinirPin(long associadoId, String pinNovo, long autorUsuarioId) {
        Associado associado = associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Associado não encontrado."));
        String pinGerado = acesso.redefinirPin(associado.usuarioId(), pinNovo);
        auditoria.registrar("associado", associado.id(), "PIN_REDEFINIDO", autorUsuarioId,
                Map.of("pinOrigem", pinNovo == null ? "gerado" : "informado"));
        return pinGerado;
    }

    @Transactional(readOnly = true)
    public Associado carteirinha(long associadoId) {
        return associados.findById(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Carteirinha não encontrada."));
    }

    public Clock relogio() {
        return relogio;
    }
}
