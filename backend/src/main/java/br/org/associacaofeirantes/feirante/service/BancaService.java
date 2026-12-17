package br.org.associacaofeirantes.feirante.service;

import br.org.associacaofeirantes.arquivo.api.Arquivos;
import br.org.associacaofeirantes.arquivo.api.Finalidade;
import br.org.associacaofeirantes.associacao.api.DadosDoAssociado;
import br.org.associacaofeirantes.auth.api.ConfirmacaoDoPin;
import br.org.associacaofeirantes.feirante.domain.Banca;
import br.org.associacaofeirantes.feirante.domain.Categoria;
import br.org.associacaofeirantes.feirante.domain.Produto;
import br.org.associacaofeirantes.feirante.repository.BancaRepository;
import br.org.associacaofeirantes.feirante.repository.CategoriaRepository;
import br.org.associacaofeirantes.feirante.repository.ProdutoRepository;
import br.org.associacaofeirantes.shared.aovivo.AvisoAoVivo;
import br.org.associacaofeirantes.shared.auditoria.AuditoriaService;
import br.org.associacaofeirantes.shared.erro.NegocioException;
import br.org.associacaofeirantes.shared.util.ChavePix;
import br.org.associacaofeirantes.shared.util.Telefone;
import br.org.associacaofeirantes.shared.util.TextoDeBusca;
import br.org.associacaofeirantes.shared.util.TextoDoPix;
import br.org.associacaofeirantes.shared.util.Unidade;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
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
    /** Nome do titular do Pix: até 25, como o campo 59 do BR Code (o mesmo do Pix da associação, F2-S8). */
    private static final int TITULAR_MAXIMO = 25;

    /** Cidade do Pix: até 15, como o campo 60 do BR Code. Vai no Pix Copia e Cola com o valor da reserva. */
    private static final int CIDADE_MAXIMO = 15;

    private final BancaRepository bancas;
    private final ProdutoRepository produtos;
    private final CategoriaRepository categorias;
    private final DadosDoAssociado associados;
    private final Arquivos arquivos;
    private final JdbcClient jdbc;
    private final Clock relogio;
    private final ConfirmacaoDoPin confirmacaoDoPin;
    private final AuditoriaService auditoria;
    private final ApplicationEventPublisher eventos;

    BancaService(BancaRepository bancas, ProdutoRepository produtos, CategoriaRepository categorias,
            DadosDoAssociado associados, Arquivos arquivos, JdbcClient jdbc, Clock relogio,
            ConfirmacaoDoPin confirmacaoDoPin, AuditoriaService auditoria, ApplicationEventPublisher eventos) {
        this.eventos = eventos;
        this.bancas = bancas;
        this.produtos = produtos;
        this.categorias = categorias;
        this.associados = associados;
        this.arquivos = arquivos;
        this.jdbc = jdbc;
        this.relogio = relogio;
        this.confirmacaoDoPin = confirmacaoDoPin;
        this.auditoria = auditoria;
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
        avisarMudanca(banca);
        return comSituacao(banca);
    }

    /**
     * Pix da banca: cadastra ou troca a chave Pix, o nome do titular e a cidade. Os campos são conferidos antes do PIN (um erro
     * de digitação não gasta tentativa); o PIN errado conta para o bloqueio. A auditoria guarda a chave antiga e a
     * nova mascaradas, para a Diretoria poder conferir um golpe sem expor o CPF ou o telefone inteiro.
     */
    @Transactional
    public BancaDoFeirante definirPix(long associadoId, long usuarioId, String chave, String titular, String cidade,
            String pin) {
        ChavePix.Reconhecida reconhecida = ChavePix.reconhecer(chave).orElseThrow(() -> NegocioException.campoInvalido(
                "chave", "Chave não reconhecida. Use CPF, CNPJ, e-mail, celular com +55 ou chave aleatória."));
        String nome = TextoDoPix.limpar(titular).orElseThrow(() -> NegocioException.campoInvalido("titular",
                "Informe o nome que aparece no app do banco."));
        if (nome.length() > TITULAR_MAXIMO) {
            throw NegocioException.campoInvalido("titular", "Use até 25 letras. Pode abreviar o sobrenome.");
        }
        if (!TextoDoPix.aceito(nome)) {
            throw NegocioException.campoInvalido("titular", "Use só letras, números, espaço, ponto e hífen.");
        }
        String cidadeLimpa = TextoDoPix.limpar(cidade).orElseThrow(() -> NegocioException.campoInvalido("cidade",
                "Informe a cidade da sua conta. Ex.: Brasilia."));
        if (cidadeLimpa.length() > CIDADE_MAXIMO) {
            throw NegocioException.campoInvalido("cidade", "Use até 15 letras. Ex.: Brasilia ou Ceilandia.");
        }
        if (!TextoDoPix.aceito(cidadeLimpa)) {
            throw NegocioException.campoInvalido("cidade", "Use só letras, números, espaço, ponto e hífen.");
        }
        confirmarPin(usuarioId, pin);
        Banca banca = garantirBanca(associadoId);
        if (Objects.equals(banca.pixChave(), reconhecida.valor()) && Objects.equals(banca.pixTitular(), nome)
                && Objects.equals(banca.pixCidade(), cidadeLimpa)) {
            return comSituacao(banca);
        }
        String anterior = banca.definirPix(reconhecida.valor(), nome, cidadeLimpa, agora());
        bancas.saveAndFlush(banca);
        Map<String, Object> detalhe = new HashMap<>();
        detalhe.put("tipo", reconhecida.tipo().name());
        detalhe.put("de", ChavePix.mascarar(anterior));
        detalhe.put("para", ChavePix.mascarar(reconhecida.valor()));
        detalhe.put("chaveMudou", !Objects.equals(anterior, reconhecida.valor()));
        auditoria.registrar("banca", banca.id(), "PIX_DA_BANCA_DEFINIDO", usuarioId, detalhe);
        avisarAparelhosDoFeirante(banca);
        return comSituacao(banca);
    }

    /** Pix da banca: tira a chave. Também pede o PIN, para ninguém desligar o Pix de outra pessoa sem querer. */
    @Transactional
    public BancaDoFeirante removerPix(long associadoId, long usuarioId, String pin) {
        confirmarPin(usuarioId, pin);
        Banca banca = garantirBanca(associadoId);
        if (banca.pixChave() == null) {
            return comSituacao(banca);
        }
        String anterior = banca.definirPix(null, null, null, agora());
        bancas.saveAndFlush(banca);
        Map<String, Object> detalhe = new HashMap<>();
        detalhe.put("de", ChavePix.mascarar(anterior));
        auditoria.registrar("banca", banca.id(), "PIX_DA_BANCA_REMOVIDO", usuarioId, detalhe);
        avisarAparelhosDoFeirante(banca);
        return comSituacao(banca);
    }

    private void confirmarPin(long usuarioId, String pin) {
        if (pin == null || pin.isBlank()) {
            throw NegocioException.campoInvalido("pin", "Digite seu PIN para confirmar.");
        }
        confirmacaoDoPin.confirmar(usuarioId, pin);
    }

    @Transactional
    public List<Produto> meusProdutos(long associadoId) {
        return produtos.ativosDaBanca(garantirBanca(associadoId).id());
    }

    @Transactional
    public Produto cadastrarProduto(long associadoId, String nome, long categoriaId, String descricaoCurta,
            String precoInfo, BigDecimal preco, String unidade) {
        PrecoEmNumero numero = PrecoEmNumero.validar(preco, unidade);
        Banca banca = garantirBanca(associadoId);
        Categoria categoria = categoriaAtiva(categoriaId);
        String nomeLimpo = nome.trim();
        if (produtos.existsByBancaIdAndNomeBuscaAndAtivoTrue(banca.id(), TextoDeBusca.normalizar(nomeLimpo))) {
            throw produtoRepetido();
        }
        Produto novo = produtos.saveAndFlush(Produto.novo(banca.id(), categoria, nomeLimpo, vazio(descricaoCurta),
                vazio(precoInfo), numero.preco(), numero.unidade(), agora()));
        avisarMudanca(banca);
        return novo;
    }

    @Transactional
    public Produto alterarProduto(long associadoId, long produtoId, String nome, long categoriaId,
            String descricaoCurta, String precoInfo, BigDecimal preco, String unidade) {
        PrecoEmNumero numero = PrecoEmNumero.validar(preco, unidade);
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        String nomeLimpo = nome.trim();
        if (produtos.existsByBancaIdAndNomeBuscaAndAtivoTrueAndIdNot(banca.id(), TextoDeBusca.normalizar(nomeLimpo),
                produto.id())) {
            throw produtoRepetido();
        }
        Categoria categoria = produto.categoria().id() == categoriaId ? produto.categoria() : categoriaAtiva(categoriaId);
        produto.alterar(categoria, nomeLimpo, vazio(descricaoCurta), vazio(precoInfo), numero.preco(), numero.unidade(),
                agora());
        Produto salvo = produtos.saveAndFlush(produto);
        avisarMudanca(banca);
        return salvo;
    }

    /**
     * Preço em número (etapa 2 do Pix da banca). Sem preço, a unidade é ignorada: a tela pode mandar a unidade que
     * ficou escolhida. Com preço, a unidade é obrigatória. Teto igual ao do valor do Pix da reserva.
     */
    private record PrecoEmNumero(BigDecimal preco, Unidade unidade) {
        static final BigDecimal PRECO_MAXIMO = new BigDecimal("9999.99");

        static PrecoEmNumero validar(BigDecimal preco, String unidade) {
            if (preco == null) {
                return new PrecoEmNumero(null, null);
            }
            if (preco.signum() <= 0) {
                throw NegocioException.campoInvalido("preco", "Informe um preço maior que zero.");
            }
            if (preco.stripTrailingZeros().scale() > 2) {
                throw NegocioException.campoInvalido("preco", "Use no máximo 2 casas depois da vírgula.");
            }
            if (preco.compareTo(PRECO_MAXIMO) > 0) {
                throw NegocioException.campoInvalido("preco", "Preço alto demais. Confira a vírgula.");
            }
            if (unidade == null || unidade.isBlank()) {
                throw NegocioException.campoInvalido("unidade", "Escolha a unidade do preço.");
            }
            Unidade u = Unidade.de(unidade).orElseThrow(
                    () -> NegocioException.campoInvalido("unidade", "Escolha uma unidade da lista."));
            return new PrecoEmNumero(preco.setScale(2, java.math.RoundingMode.UNNECESSARY), u);
        }
    }

    @Transactional
    public void removerProduto(long associadoId, long produtoId) {
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        produto.desativar(agora());
        // C-6: o produto removido leva a foto junto, para não guardar arquivo que ninguém vê.
        UUID foto = produto.trocarFoto(null, agora());
        produtos.saveAndFlush(produto);
        apagarSeHouver(foto);
        avisarMudanca(banca);
    }

    /** Coloca ou troca a foto do produto (US-43). A foto antiga é apagada na mesma transação. */
    @Transactional
    public Produto colocarFotoDoProduto(long associadoId, long usuarioId, long produtoId, byte[] conteudo) {
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        UUID nova = arquivos.guardarFoto(Finalidade.FOTO_PRODUTO, conteudo, usuarioId);
        UUID antiga = produto.trocarFoto(nova, agora());
        produtos.saveAndFlush(produto);
        apagarSeHouver(antiga);
        avisarMudanca(banca);
        return produto;
    }

    @Transactional
    public Produto removerFotoDoProduto(long associadoId, long produtoId) {
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        UUID antiga = produto.trocarFoto(null, agora());
        produtos.saveAndFlush(produto);
        apagarSeHouver(antiga);
        avisarMudanca(banca);
        return produto;
    }

    /** A foto do próprio produto, para a prévia do feirante (a banca pode estar fora da vitrine). */
    @Transactional(readOnly = true)
    public Optional<byte[]> fotoDoProduto(long associadoId, long produtoId) {
        Banca banca = bancas.findByAssociadoId(associadoId)
                .orElseThrow(() -> NegocioException.naoEncontrado("Produto não encontrado."));
        return Optional.ofNullable(produtoDaBanca(produtoId, banca).fotoArquivoId())
                .flatMap(id -> arquivos.imagem(id, Arquivos.Tamanho.MINIATURA));
    }

    /** Coloca ou troca a foto da banca (US-44). */
    @Transactional
    public BancaDoFeirante colocarFotoDaBanca(long associadoId, long usuarioId, byte[] conteudo) {
        Banca banca = garantirBanca(associadoId);
        UUID nova = arquivos.guardarFoto(Finalidade.FOTO_BANCA, conteudo, usuarioId);
        UUID antiga = banca.trocarFoto(nova, agora());
        bancas.saveAndFlush(banca);
        apagarSeHouver(antiga);
        avisarMudanca(banca);
        return comSituacao(banca);
    }

    @Transactional
    public BancaDoFeirante removerFotoDaBanca(long associadoId) {
        Banca banca = garantirBanca(associadoId);
        UUID antiga = banca.trocarFoto(null, agora());
        bancas.saveAndFlush(banca);
        apagarSeHouver(antiga);
        avisarMudanca(banca);
        return comSituacao(banca);
    }

    @Transactional(readOnly = true)
    public Optional<byte[]> fotoDaBanca(long associadoId) {
        return bancas.findByAssociadoId(associadoId).map(Banca::fotoArquivoId)
                .flatMap(id -> arquivos.imagem(id, Arquivos.Tamanho.GRANDE));
    }

    /** Depois do {@code saveAndFlush}: a referência já saiu, então a chave estrangeira deixa apagar. */
    private void apagarSeHouver(UUID arquivo) {
        if (arquivo != null) {
            arquivos.apagar(arquivo);
        }
    }

    @Transactional
    public Produto marcarDisponibilidade(long associadoId, long produtoId, boolean disponivel) {
        Banca banca = garantirBanca(associadoId);
        Produto produto = produtoDaBanca(produtoId, banca);
        boolean mudou = produto.disponivel() != disponivel;
        produto.marcarDisponivel(disponivel, agora());
        Produto salvo = produtos.saveAndFlush(produto);
        if (mudou) {
            avisarMudanca(banca);
        }
        return salvo;
    }

    /**
     * Quem está na vitrine vê a mudança na hora (só o id da banca vai no aviso) e os outros aparelhos do próprio
     * feirante também (Produtos e Minha banca). Os dois saem depois do commit.
     */
    private void avisarMudanca(Banca banca) {
        eventos.publishEvent(AvisoAoVivo.vitrineMudou(banca.id()));
        avisarAparelhosDoFeirante(banca);
    }

    /** Só os aparelhos do feirante: o que mudou não aparece na vitrine (o Pix). */
    private void avisarAparelhosDoFeirante(Banca banca) {
        eventos.publishEvent(AvisoAoVivo.bancaDoFeiranteMudou(banca.associadoId()));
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
