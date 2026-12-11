package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.feirante.domain.Banca;
import br.org.associacaofeirantes.feirante.domain.Categoria;
import br.org.associacaofeirantes.feirante.domain.Produto;
import br.org.associacaofeirantes.feirante.repository.BancaRepository;
import br.org.associacaofeirantes.feirante.repository.CategoriaRepository;
import br.org.associacaofeirantes.feirante.repository.ProdutoRepository;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.Telefone;
import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Banca e produtos do próprio feirante (US-24 a US-27). O associado vem sempre do token, e produto de outra
 * banca responde 404 como se não existisse.
 */
@Service
public class BancaService {

    private static final int NOME_MAXIMO = 60;

    private final BancaRepository bancas;
    private final ProdutoRepository produtos;
    private final CategoriaRepository categorias;
    private final DadosDoAssociado associados;
    private final JdbcClient jdbc;
    private final Clock relogio;

    BancaService(BancaRepository bancas, ProdutoRepository produtos, CategoriaRepository categorias,
            DadosDoAssociado associados, JdbcClient jdbc, Clock relogio) {
        this.bancas = bancas;
        this.produtos = produtos;
        this.categorias = categorias;
        this.associados = associados;
        this.jdbc = jdbc;
        this.relogio = relogio;
    }

    /** Por que a banca não aparece na vitrine; nulo quando aparece. */
    public enum MotivoOculta {
        SUSPENSO, INADIMPLENTE, SEM_PRODUTOS
    }

    public record BancaDoFeirante(Banca banca, MotivoOculta motivoOculta) {
    }

    @Transactional
    public BancaDoFeirante minhaBanca(long associadoId) {
        return comSituacao(garantirBanca(associadoId));
    }

    @Transactional
    public BancaDoFeirante alterarBanca(long associadoId, String nome, String descricao, String whatsapp) {
        Banca banca = garantirBanca(associadoId);
        String e164 = vazio(whatsapp) == null ? null : Telefone.normalizar(whatsapp).orElseThrow(
                () -> NegocioException.campoInvalido("whatsappComercial", "Número inválido. Use DDD e número."));
        banca.alterar(nome.trim(), vazio(descricao), e164, agora());
        bancas.saveAndFlush(banca);
        return comSituacao(banca);
    }

    @Transactional
    public List<Produto> meusProdutos(long associadoId) {
        return produtos.ativosDaBanca(garantirBanca(associadoId).id());
    }

    @Transactional
    public Produto cadastrarProduto(long associadoId, String nome, long categoriaId, String descricaoCurta,
            String precoInfo) {
        Banca banca = garantirBanca(associadoId);
        Categoria categoria = categoriaAtiva(categoriaId);
        String nomeLimpo = nome.trim();
        if (produtos.existsByBancaIdAndNomeBuscaAndAtivoTrue(banca.id(), TextoDeBusca.normalizar(nomeLimpo))) {
            throw produtoRepetido();
        }
        return produtos.saveAndFlush(Produto.novo(banca.id(), categoria, nomeLimpo, vazio(descricaoCurta),
                vazio(precoInfo), agora()));
    }

    @Transactional
    public Produto alterarProduto(long associadoId, long produtoId, String nome, long categoriaId,
            String descricaoCurta, String precoInfo) {
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        String nomeLimpo = nome.trim();
        if (produtos.existsByBancaIdAndNomeBuscaAndAtivoTrueAndIdNot(banca.id(), TextoDeBusca.normalizar(nomeLimpo),
                produto.id())) {
            throw produtoRepetido();
        }
        Categoria categoria = produto.categoria().id() == categoriaId ? produto.categoria() : categoriaAtiva(categoriaId);
        produto.alterar(categoria, nomeLimpo, vazio(descricaoCurta), vazio(precoInfo), agora());
        return produtos.saveAndFlush(produto);
    }

    @Transactional
    public void removerProduto(long associadoId, long produtoId) {
        Produto produto = produtoDaBanca(produtoId, garantirBanca(associadoId));
        produto.desativar(agora());
        produtos.saveAndFlush(produto);
    }

    @Transactional
    public Produto marcarDisponibilidade(long associadoId, long produtoId, boolean disponivel) {
        Produto produto = produtoDaBanca(produtoId, garantirBanca(associadoId));
        produto.marcarDisponivel(disponivel, agora());
        return produtos.saveAndFlush(produto);
    }

    /** Cria a banca na primeira abertura, com o nome do associado (D-2). Idempotente, mesmo com dois toques. */
    private Banca garantirBanca(long associadoId) {
        return bancas.findByAssociadoId(associadoId).orElseGet(() -> {
            DadosDoAssociado.Resumo associado = associados.resumo(associadoId)
                    .orElseThrow(() -> NegocioException.naoEncontrado("Cadastro não encontrado."));
            String nome = associado.nome().trim();
            if (nome.length() > NOME_MAXIMO) {
                nome = nome.substring(0, NOME_MAXIMO).trim();
            }
            jdbc.sql("""
                    INSERT INTO banca (associado_id, nome, nome_busca, atualizado_em)
                    VALUES (:associado, :nome, :busca, :agora)
                    ON CONFLICT (associado_id) DO NOTHING
                    """)
                    .param("associado", associadoId)
                    .param("nome", nome)
                    .param("busca", TextoDeBusca.normalizar(nome))
                    .param("agora", Timestamp.from(agora()))
                    .update();
            return bancas.findByAssociadoId(associadoId).orElseThrow();
        });
    }

    private BancaDoFeirante comSituacao(Banca banca) {
        DadosDoAssociado.Resumo associado = associados.resumo(banca.associadoId()).orElseThrow();
        MotivoOculta motivo = null;
        if (!associado.visivelNaVitrine()) {
            motivo = associado.suspenso() ? MotivoOculta.SUSPENSO : MotivoOculta.INADIMPLENTE;
        } else if (!produtos.existsByBancaIdAndAtivoTrue(banca.id())) {
            motivo = MotivoOculta.SEM_PRODUTOS;
        }
        return new BancaDoFeirante(banca, motivo);
    }

    private Produto produtoDaBanca(long produtoId, Banca banca) {
        return produtos.ativoDaBanca(produtoId, banca.id())
                .orElseThrow(() -> NegocioException.naoEncontrado("Produto não encontrado."));
    }

    private Categoria categoriaAtiva(long categoriaId) {
        return categorias.findById(categoriaId).filter(Categoria::ativa)
                .orElseThrow(() -> NegocioException.campoInvalido("categoriaId", "Escolha uma categoria da lista."));
    }

    private Instant agora() {
        return relogio.instant();
    }

    private static String vazio(String texto) {
        return texto == null || texto.isBlank() ? null : texto.trim();
    }

    private static NegocioException produtoRepetido() {
        return new NegocioException(HttpStatus.CONFLICT, "PRODUTO_JA_CADASTRADO",
                "Você já tem um produto com esse nome.");
    }
}
