package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Reservas e vitrine ao vivo (SSE): o aviso chega depois do commit, só para quem deve ouvir, e nunca leva dado
 * pessoal. Cada teste abre o canal, provoca a mudança pela API de verdade e lê o que o canal escreveu.
 */
class AoVivoIT extends IntegracaoBase {

    private static final String RESERVAS = "/api/v1/feirante/reservas";
    private static final String AVISO_DE_RESERVA = "event:reserva-mudou";
    private static final String AVISO_DE_DISPONIBILIDADE = "event:vitrine-mudou";

    @Autowired
    private CanaisAoVivo canais;
    @Autowired
    private CicloDeVidaDaReserva ciclo;

    @AfterEach
    void fecharOsCanais() {
        canais.fecharTodos();
    }

    private MvcResult abrir(String url, String token) throws Exception {
        MockHttpServletRequestBuilder pedido = get(url).accept(MediaType.TEXT_EVENT_STREAM);
        if (token != null) {
            pedido.header("Authorization", "Bearer " + token);
        }
        MvcResult canal = mvc.perform(pedido).andExpect(request().asyncStarted()).andReturn();
        esperar(() -> conteudo(canal).contains("event:aberto"));
        return canal;
    }

    private static String conteudo(MvcResult canal) {
        try {
            return canal.getResponse().getContentAsString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static int quantas(MvcResult canal, String trecho) {
        String texto = conteudo(canal);
        int total = 0;
        for (int i = texto.indexOf(trecho); i >= 0; i = texto.indexOf(trecho, i + 1)) {
            total++;
        }
        return total;
    }

    private static boolean esperar(BooleanSupplier condicao) throws InterruptedException {
        long limite = System.currentTimeMillis() + 3_000;
        while (!condicao.getAsBoolean() && System.currentTimeMillis() < limite) {
            Thread.sleep(25);
        }
        return condicao.getAsBoolean();
    }

    /** Dá tempo de um aviso errado chegar; se não chegou em meio segundo, não vai chegar. */
    private static void silencio() throws InterruptedException {
        Thread.sleep(500);
    }

    private long novaReserva(long[] ids, String telefoneDoCliente) throws Exception {
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva(telefoneDoCliente, ids[1]))
                .andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT max(id) FROM reserva", Long.class);
    }

    @Test
    void feiranteVeReservaNovaNaHoraESemDadoPessoal() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        MvcResult canal = abrir(RESERVAS + "/eventos", tokenFeirante("11987654321", "483915"));

        novaReserva(ids, "11977778888");

        assertThat(esperar(() -> quantas(canal, AVISO_DE_RESERVA) == 1)).isTrue();
        assertThat(conteudo(canal)).doesNotContain("Joana", "11977778888", "Tomate", "Bem madurinho");
        assertThat(canal.getResponse().getContentType()).startsWith("text/event-stream");
        assertThat(canal.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(canal.getResponse().getHeader("X-Accel-Buffering")).isEqualTo("no");
        assertThat(canal.getResponse().getHeader("ETag")).isNull();
    }

    @Test
    void feiranteDeOutraBancaNaoRecebeAvisoDaReservaAlheia() throws Exception {
        long[] minha = bancaComDoisProdutos("11987654321");
        bancaComDoisProdutos("11955554444");
        MvcResult canalDoOutro = abrir(RESERVAS + "/eventos", tokenFeirante("11955554444", "483915"));
        MvcResult meuCanal = abrir(RESERVAS + "/eventos", tokenFeirante("11987654321", "483915"));

        novaReserva(minha, "11977778888");

        assertThat(esperar(() -> quantas(meuCanal, AVISO_DE_RESERVA) == 1)).isTrue();
        silencio();
        assertThat(quantas(canalDoOutro, AVISO_DE_RESERVA)).isZero();
    }

    @Test
    void reservaQueNaoFoiGravadaNaoAvisaNinguem() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        MvcResult canal = abrir(RESERVAS + "/eventos", token);
        colocar("/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade", token, "{\"disponivel\":false}")
                .andExpect(status().isOk());

        // Produto indisponível: o servidor recusa (422) e nada foi gravado.
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva("11977778888", ids[1]))
                .andExpect(status().isUnprocessableContent());

        silencio();
        assertThat(quantas(canal, AVISO_DE_RESERVA)).isZero();
    }

    @Test
    void feiranteSemTokenOuComTokenDeDiretoriaNaoAbreOCanal() throws Exception {
        mvc.perform(get(RESERVAS + "/eventos").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(RESERVAS + "/eventos").accept(MediaType.TEXT_EVENT_STREAM)
                .header("Authorization", "Bearer " + tokenDiretoria())).andExpect(status().isForbidden());
    }

    @Test
    void clienteVeAConfirmacaoNaHoraERepetirNaoAvisaDeNovo() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids, "11977778888");
        String codigo = jdbc.queryForObject("SELECT trim(codigo) FROM reserva WHERE id = ?", String.class, id);
        MvcResult canal = abrir("/api/v1/public/reservas/" + codigo + "/eventos", null);

        postar(RESERVAS + "/" + id + "/confirmacao", token, "").andExpect(status().isOk());
        assertThat(esperar(() -> quantas(canal, AVISO_DE_RESERVA) == 1)).isTrue();

        postar(RESERVAS + "/" + id + "/confirmacao", token, "").andExpect(status().isOk());
        silencio();
        assertThat(quantas(canal, AVISO_DE_RESERVA)).isEqualTo(1);

        postar(RESERVAS + "/" + id + "/conclusao", token, "").andExpect(status().isOk());
        assertThat(esperar(() -> quantas(canal, AVISO_DE_RESERVA) == 2)).isTrue();
        assertThat(conteudo(canal)).doesNotContain("Joana", "11977778888", "Tomate");
    }

    @Test
    void clienteDeOutraReservaNaoRecebeAvisoDaReservaAlheia() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long primeira = novaReserva(ids, "11977778888");
        long segunda = novaReserva(ids, "11966665555");
        String codigoDaSegunda = jdbc.queryForObject("SELECT trim(codigo) FROM reserva WHERE id = ?", String.class,
                segunda);
        MvcResult canal = abrir("/api/v1/public/reservas/" + codigoDaSegunda + "/eventos", null);

        postar(RESERVAS + "/" + primeira + "/recusa", token, "").andExpect(status().isOk());

        silencio();
        assertThat(quantas(canal, AVISO_DE_RESERVA)).isZero();
    }

    @Test
    void clienteVeOPagamentoMarcadoNaHora() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        long id = novaReserva(ids, "11977778888");
        postar(RESERVAS + "/" + id + "/confirmacao", token, "").andExpect(status().isOk());
        String codigo = jdbc.queryForObject("SELECT trim(codigo) FROM reserva WHERE id = ?", String.class, id);
        MvcResult canal = abrir("/api/v1/public/reservas/" + codigo + "/eventos", null);

        postar(RESERVAS + "/" + id + "/pagamento", token, "").andExpect(status().isOk());

        assertThat(esperar(() -> quantas(canal, AVISO_DE_RESERVA) == 1)).isTrue();
    }

    @Test
    void expiracaoAvisaFeiranteECliente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long id = novaReserva(ids, "11977778888");
        String codigo = jdbc.queryForObject("SELECT trim(codigo) FROM reserva WHERE id = ?", String.class, id);
        MvcResult doFeirante = abrir(RESERVAS + "/eventos", tokenFeirante("11987654321", "483915"));
        MvcResult doCliente = abrir("/api/v1/public/reservas/" + codigo + "/eventos", null);

        jdbc.update("UPDATE reserva SET fechamento_em = now() - interval '1 minute' WHERE id = ?", id);
        ciclo.expirar();

        assertThat(esperar(() -> quantas(doFeirante, AVISO_DE_RESERVA) == 1)).isTrue();
        assertThat(esperar(() -> quantas(doCliente, AVISO_DE_RESERVA) == 1)).isTrue();
    }

    @Test
    void canalDeCodigoQueNaoExisteDa404() throws Exception {
        mvc.perform(get("/api/v1/public/reservas/AAAAAAAA/eventos").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/public/reservas/errado/eventos").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isNotFound());
        assertThat(canais.total()).isZero();
    }

    @Test
    void vitrineVeOProdutoFicarIndisponivelEDisponivelSemRepeticao() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);
        String url = "/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade";

        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk());
        assertThat(esperar(() -> quantas(canal, AVISO_DE_DISPONIBILIDADE) == 1)).isTrue();
        assertThat(conteudo(canal)).contains("\"bancaId\":" + ids[0]);
        assertThat(canal.getResponse().getHeader("ETag")).isNull();
        assertThat(canal.getResponse().getHeader("Cache-Control")).contains("no-store");

        // O mesmo valor de novo não mudou nada: sem aviso.
        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk());
        silencio();
        assertThat(quantas(canal, AVISO_DE_DISPONIBILIDADE)).isEqualTo(1);
    }

    @Test
    void variasMudancasSeguidasDaMesmaBancaViramDoisAvisos() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);
        String tomate = "/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade";
        String alface = "/api/v1/feirante/produtos/" + ids[2] + "/disponibilidade";

        colocar(tomate, token, "{\"disponivel\":false}").andExpect(status().isOk());
        colocar(alface, token, "{\"disponivel\":false}").andExpect(status().isOk());
        colocar(tomate, token, "{\"disponivel\":true}").andExpect(status().isOk());
        colocar(alface, token, "{\"disponivel\":true}").andExpect(status().isOk());

        // O primeiro sai na hora; os três seguintes viram um só no fim da janela.
        assertThat(esperar(() -> quantas(canal, AVISO_DE_DISPONIBILIDADE) == 2)).isTrue();
        Thread.sleep(1_500);
        assertThat(quantas(canal, AVISO_DE_DISPONIBILIDADE)).isEqualTo(2);
    }

    @Test
    void vitrineRecusaOSextoCanalDoMesmoIp() throws Exception {
        for (int i = 0; i < 5; i++) {
            abrir("/api/v1/public/vitrine/eventos", null);
        }
        mvc.perform(get("/api/v1/public/vitrine/eventos").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(status().isServiceUnavailable());
        // Outro IP segue normalmente.
        mvc.perform(get("/api/v1/public/vitrine/eventos").accept(MediaType.TEXT_EVENT_STREAM)
                .with(r -> {
                    r.setRemoteAddr("203.0.113.9");
                    return r;
                })).andExpect(request().asyncStarted());
    }

    /** O cadastro do teste também avisa a vitrine; espera as janelas de junção (1 s cada, encadeadas) fecharem para contar só o que o teste faz. */
    private static void janelaFechada() throws InterruptedException {
        Thread.sleep(2_300);
    }

    /** Espera o canal receber mais um aviso da vitrine além dos {@code antes} que já tinha. */
    private boolean chegouMaisUm(MvcResult canal, int antes) throws InterruptedException {
        return esperar(() -> quantas(canal, AVISO_DE_DISPONIBILIDADE) > antes);
    }

    @Test
    void vitrineAvisaPrecoProdutoNovoRemovidoEDadosDaBancaComSoOIdDaBanca() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);
        long hortifruti = categoria("Hortifrúti");
        int n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // Preço.
        colocar("/api/v1/feirante/produtos/" + ids[1], token, "{\"nome\":\"Tomate\",\"categoriaId\":" + hortifruti
                + ",\"preco\":9.00,\"unidade\":\"KG\"}").andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // Produto novo.
        long couve = cadastrarProduto(token, "Couve", hortifruti);
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // Produto removido.
        apagar("/api/v1/feirante/produtos/" + couve, token).andExpect(status().isNoContent());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // Nome e descrição da banca.
        colocar("/api/v1/feirante/banca", token, "{\"nome\":\"Banca da Maria\",\"descricao\":\"Tudo fresquinho\"}")
                .andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();

        String lido = conteudo(canal);
        assertThat(lido).contains("\"bancaId\":" + ids[0]);
        assertThat(lido).doesNotContain("Tomate", "Couve", "Maria", "fresquinho", "9.00", "11987654321");
    }

    @Test
    void vitrineNaoAvisaQuandoAMudancaFalhaOuNaoAcontece() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);

        // Preço sem unidade é recusado: nada foi gravado, então ninguém é avisado.
        colocar("/api/v1/feirante/produtos/" + ids[1], token, "{\"nome\":\"Tomate\",\"categoriaId\":"
                + categoria("Hortifrúti") + ",\"preco\":9.00}").andExpect(status().isBadRequest());
        // Produto de outra banca não é meu.
        colocar("/api/v1/feirante/produtos/999999", token, "{\"nome\":\"X\",\"categoriaId\":"
                + categoria("Hortifrúti") + "}").andExpect(status().isNotFound());

        silencio();
        assertThat(quantas(canal, AVISO_DE_DISPONIBILIDADE)).isZero();
    }

    @Test
    void vitrineAvisaTodasAsTelasQuandoABancaSaiOuOsDiasMudam() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long associado = Long.parseLong(lerCampo(
                buscar("/api/v1/admin/associados?page=0&size=10", tokenDiretoria()), "$.content[0].id"));
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);
        int n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // A Diretoria suspende: a banca sai da vitrine.
        mudarStatus(associado, "suspenso").andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        // Mudar os dias da feira.
        definirFeiraTodoDia("08:00", "12:00");
        assertThat(chegouMaisUm(canal, n)).isTrue();

        // Sem bancaId: vale para todas as telas.
        assertThat(conteudo(canal)).containsPattern("event:vitrine-mudou\\R+data: ?\\{\\}");
        assertThat(ids[0]).isPositive();
    }

    @Test
    void vitrineAvisaQuandoOBoxMudaDeDonoOuDePosicao() throws Exception {
        bancaComDoisProdutos("11987654321");
        String diretoria = tokenDiretoria();
        long associado = Long.parseLong(lerCampo(
                buscar("/api/v1/admin/associados?page=0&size=10", diretoria), "$.content[0].id"));
        long setor = criarSetor(diretoria, "Hortifrúti", 1);
        long box = criarBox(diretoria, "2", setor);
        janelaFechada();
        MvcResult canal = abrir("/api/v1/public/vitrine/eventos", null);
        int n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        vincular(diretoria, box, associado).andExpect(status().isCreated());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantas(canal, AVISO_DE_DISPONIBILIDADE);

        colocar("/api/v1/admin/boxes/" + box + "/posicao", diretoria, "{\"latitude\":-15.8,\"longitude\":-48.1}")
                .andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
    }
}
