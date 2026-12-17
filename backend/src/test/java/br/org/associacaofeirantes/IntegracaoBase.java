package br.org.associacaofeirantes;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import br.org.associacaofeirantes.TesteConfig.RelogioDeTeste;
import br.org.associacaofeirantes.auth.service.DiretoriaInicializador;
import br.org.associacaofeirantes.auth.service.TentativasDeLogin;
import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.postgresql.PostgreSQLContainer;

/** Banco PostgreSQL real em contêiner, um só para toda a suíte. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(TesteConfig.class)
public abstract class IntegracaoBase {

    protected static final String EMAIL_DIRETORIA = "diretoria@teste.local";
    protected static final String SENHA_DIRETORIA = "senha-de-teste-1234";

    /**
     * Cada configuração diferente de teste guarda um contexto do Spring vivo, cada um com seu pool de conexões. Com mais
     * de uma dezena de contextos o limite padrão de 100 conexões do Postgres estoura ("too many clients"), então o
     * banco de teste aceita mais.
     */
    protected static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine")
            .withCommand("postgres", "-c", "max_connections=400");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void propriedadesDoBanco(DynamicPropertyRegistry registro) {
        registro.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registro.add("spring.datasource.username", POSTGRES::getUsername);
        registro.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected JdbcTemplate jdbc;
    @Autowired
    protected RelogioDeTeste relogio;
    @Autowired
    private DiretoriaInicializador inicializador;
    @Autowired
    private TentativasDeLogin tentativasDeLogin;

    /** Categorias como a migration 2 as criou, lidas antes do primeiro teste mexer nelas. */
    private static List<Map<String, Object>> categoriasDaMigration;

    @BeforeEach
    void limparBanco() {
        relogio.zerar();
        tentativasDeLogin.esquecerTodas();
        if (categoriasDaMigration == null) {
            categoriasDaMigration = jdbc.queryForList("SELECT nome, ordem, ativa FROM categoria ORDER BY id");
        }
        jdbc.execute("TRUNCATE arquivo, auditoria, comunicado_leitura, comunicado, lancamento_item, lancamento, reserva_item, reserva, produto, banca, categoria, box_vinculo, box, setor, feira_dia,"
                + " feira_data_excecao, local_feira, participacao, ausencia,"
                + " associado_status_hist, associado, usuario RESTART IDENTITY CASCADE");
        jdbc.update("UPDATE configuracao_associacao SET valor_padrao_box = NULL, dia_vencimento = NULL,"
                + " tolerancia_dias = 15, chave_pix = NULL, whatsapp_associacao = NULL,"
                + " pix_nome_recebedor = NULL, pix_cidade = NULL, regra_cobranca = 'MENSAL_POR_BOX', valor_por_feira = NULL,"
                + " limite_reservas_pendentes = 3");
        jdbc.update("INSERT INTO local_feira (nome) VALUES ('Local da feira')");
        for (Map<String, Object> c : categoriasDaMigration) {
            jdbc.update("INSERT INTO categoria (nome, ordem, ativa) VALUES (?, ?, ?)", c.get("nome"), c.get("ordem"),
                    c.get("ativa"));
        }
        inicializador.garantirContaInicial();
        // A conta inicial nasce com a troca de senha obrigatória (SEG-01). Os testes em geral partem dela já trocada;
        // DiretoriaInicializadorIT e PrimeiroAcessoDiretoriaIT conferem a troca pendente.
        jdbc.update("UPDATE usuario SET deve_trocar_senha = false WHERE perfil = 'DIRETORIA'");
    }

    /** Id da categoria inicial pelo nome (ids 1 a 6 na ordem da migration). */
    protected long categoria(String nome) {
        Long id = jdbc.queryForObject("SELECT id FROM categoria WHERE nome = ?", Long.class, nome);
        return id == null ? 0 : id;
    }

    protected static String json(String... paresChaveValor) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < paresChaveValor.length; i += 2) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append('"').append(paresChaveValor[i]).append("\":\"").append(paresChaveValor[i + 1]).append('"');
        }
        return sb.append('}').toString();
    }

    protected MockHttpServletRequestBuilder comJson(MockHttpServletRequestBuilder b, String token, String corpo) {
        b.contentType(MediaType.APPLICATION_JSON).content(corpo);
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return b;
    }

    protected ResultActions postar(String url, String token, String corpo) throws Exception {
        return mvc.perform(comJson(post(url), token, corpo));
    }

    protected ResultActions colocar(String url, String token, String corpo) throws Exception {
        return mvc.perform(comJson(put(url), token, corpo));
    }

    protected ResultActions corrigir(String url, String token, String corpo) throws Exception {
        return mvc.perform(comJson(patch(url), token, corpo));
    }

    protected ResultActions apagar(String url, String token) throws Exception {
        MockHttpServletRequestBuilder b = delete(url);
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(b);
    }

    protected ResultActions buscar(String url, String token) throws Exception {
        MockHttpServletRequestBuilder b = get(url);
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(b);
    }

    protected ResultActions tentarLoginFeirante(String telefone, String pin) throws Exception {
        return postar("/api/v1/auth/feirante/login", null, json("telefone", telefone, "pin", pin));
    }

    protected String lerCampo(ResultActions r, String caminho) throws Exception {
        Object valor = JsonPath.read(r.andReturn().getResponse().getContentAsString(), caminho);
        return String.valueOf(valor);
    }

    protected String tokenDiretoria() throws Exception {
        return lerCampo(postar("/api/v1/auth/diretoria/login", null,
                json("email", EMAIL_DIRETORIA, "senha", SENHA_DIRETORIA)), "$.accessToken");
    }

    protected String tokenFeirante(String telefone, String pin) throws Exception {
        return lerCampo(tentarLoginFeirante(telefone, pin), "$.accessToken");
    }

    /** Cadastra pela API da Diretoria com PIN informado e devolve o id do associado. */
    protected long cadastrar(String nome, String telefone, String pin) throws Exception {
        ResultActions r = postar("/api/v1/admin/associados", tokenDiretoria(),
                json("nome", nome, "telefone", telefone, "pinInicial", pin));
        return Long.parseLong(lerCampo(r, "$.id"));
    }

    protected long contar(String tabela) {
        Long total = jdbc.queryForObject("SELECT count(*) FROM " + tabela, Long.class);
        return total == null ? 0 : total;
    }

    protected long criarSetor(String token, String nome, int ordem) throws Exception {
        ResultActions r = postar("/api/v1/admin/setores", token,
                "{\"nome\":\"" + nome + "\",\"ordem\":" + ordem + "}");
        return Long.parseLong(lerCampo(r, "$.id"));
    }

    protected long criarBox(String token, String numero, long setorId) throws Exception {
        ResultActions r = postar("/api/v1/admin/boxes", token,
                "{\"numero\":\"" + numero + "\",\"setorId\":" + setorId + "}");
        return Long.parseLong(lerCampo(r, "$.id"));
    }

    protected ResultActions mudarStatus(long associadoId, String status) throws Exception {
        String corpo = "suspenso".equals(status) ? "{\"status\":\"suspenso\",\"motivo\":\"Pedido da assembleia\"}"
                : "{\"status\":\"" + status + "\"}";
        return corrigir("/api/v1/admin/associados/" + associadoId + "/status", tokenDiretoria(), corpo);
    }

    protected ResultActions postarProduto(String tokenFeirante, String nome, long categoriaId) throws Exception {
        return postar("/api/v1/feirante/produtos", tokenFeirante,
                "{\"nome\":\"" + nome + "\",\"categoriaId\":" + categoriaId + "}");
    }

    /** Cadastra o produto na banca do feirante e devolve o id. */
    protected long cadastrarProduto(String tokenFeirante, String nome, long categoriaId) throws Exception {
        return Long.parseLong(lerCampo(postarProduto(tokenFeirante, nome, categoriaId), "$.id"));
    }

    /** Feira aberta todos os dias, das 00:00 às 23:59, para a reserva sempre ter um dia (o relógio é o real). */
    protected void abrirFeiraTodoDia() throws Exception {
        definirFeiraTodoDia("00:00", "23:59");
    }

    /** Pela API da Diretoria: a coluna de hora é lida pelo JPA com conversão de fuso, então SQL direto engana. */
    protected void definirFeiraTodoDia(String abertura, String fechamento) throws Exception {
        StringBuilder dias = new StringBuilder("[");
        for (int dia = 1; dia <= 7; dia++) {
            dias.append(dia > 1 ? "," : "").append("{\"diaSemana\":").append(dia).append(",\"abertura\":\"")
                    .append(abertura).append("\",\"fechamento\":\"").append(fechamento).append("\",\"ativo\":true}");
        }
        colocar("/api/v1/admin/feira/dias", tokenDiretoria(), dias.append("]").toString());
    }

    /** Feira aberta, feirante com banca e dois produtos. Devolve {bancaId, tomateId, alfaceId}. */
    protected long[] bancaComDoisProdutos(String telefone) throws Exception {
        abrirFeiraTodoDia();
        cadastrar("Maria", telefone, "483915");
        String token = tokenFeirante(telefone, "483915");
        long tomate = cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        long alface = cadastrarProduto(token, "Alface", categoria("Hortifrúti"));
        long bancaId = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));
        return new long[] {bancaId, tomate, alface};
    }

    protected ResultActions reservar(long bancaId, String chave, String corpo) throws Exception {
        return mvc.perform(post("/api/v1/public/bancas/" + bancaId + "/reservas")
                .header("Idempotency-Key", chave).contentType(MediaType.APPLICATION_JSON).content(corpo));
    }

    protected static String corpoDeReserva(String telefone, long... produtos) {
        StringBuilder itens = new StringBuilder();
        for (long p : produtos) {
            itens.append(itens.length() > 0 ? "," : "").append("{\"produtoId\":").append(p)
                    .append(",\"quantidade\":\"2 kg\"}");
        }
        return "{\"clienteNome\":\"Joana Souza\",\"clienteTelefone\":\"" + telefone
                + "\",\"retiradaHorario\":\"09:30\",\"observacao\":\"Bem madurinho\",\"itens\":[" + itens + "]}";
    }

    protected ResultActions vincular(String token, long boxId, long associadoId) throws Exception {
        return postar("/api/v1/admin/boxes/" + boxId + "/vinculo", token, "{\"associadoId\":" + associadoId + "}");
    }
}
