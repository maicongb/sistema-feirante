package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Os outros aparelhos do mesmo feirante (Produtos e Minha banca) recebem um aviso, sem dado, quando um aparelho muda
 * algo. Cada teste abre o canal, muda pela API de verdade e lê o que o canal escreveu.
 */
class AparelhosDoFeiranteIT extends IntegracaoBase {

    private static final String CANAL = "/api/v1/feirante/banca/eventos";
    private static final String AVISO = "event:banca-do-feirante-mudou";
    private static final String TELEFONE = "11987654321";

    @Autowired
    private CanaisAoVivo canais;

    @AfterEach
    void fecharOsCanais() {
        canais.fecharTodos();
    }

    private MvcResult abrir(String token) throws Exception {
        MockHttpServletRequestBuilder pedido = get(CANAL).accept(MediaType.TEXT_EVENT_STREAM);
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

    private static int quantos(MvcResult canal) {
        String texto = conteudo(canal);
        int total = 0;
        for (int i = texto.indexOf(AVISO); i >= 0; i = texto.indexOf(AVISO, i + 1)) {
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

    /** O primeiro aviso sai na hora; os seguintes esperam a janela de junção. */
    private static void janelaFechada() throws InterruptedException {
        Thread.sleep(2_300);
    }

    private boolean chegouMaisUm(MvcResult canal, int antes) throws InterruptedException {
        return esperar(() -> quantos(canal) > antes);
    }

    @Test
    void semTokenOuComTokenDeDiretoriaNaoAbreOCanal() throws Exception {
        mvc.perform(get(CANAL).accept(MediaType.TEXT_EVENT_STREAM)).andExpect(status().isUnauthorized());
        mvc.perform(get(CANAL).accept(MediaType.TEXT_EVENT_STREAM).header("Authorization", "Bearer " + tokenDiretoria()))
                .andExpect(status().isForbidden());
    }

    @Test
    void outroAparelhoVeAIndisponibilidadeESemRepeticaoQuandoNadaMuda() throws Exception {
        long[] ids = bancaComDoisProdutos(TELEFONE);
        String token = tokenFeirante(TELEFONE, "483915");
        janelaFechada();
        MvcResult canal = abrir(token);
        String url = "/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade";

        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk());
        assertThat(esperar(() -> quantos(canal) == 1)).isTrue();
        assertThat(conteudo(canal)).contains("event:banca-do-feirante-mudou\ndata: {}");
        assertThat(canal.getResponse().getHeader("Cache-Control")).contains("no-store");

        colocar(url, token, "{\"disponivel\":false}").andExpect(status().isOk());
        Thread.sleep(500);
        assertThat(quantos(canal)).isEqualTo(1);
    }

    @Test
    void produtoNovoAlteradoRemovidoBancaPixEFotoAvisamOsAparelhos() throws Exception {
        long[] ids = bancaComDoisProdutos(TELEFONE);
        String token = tokenFeirante(TELEFONE, "483915");
        janelaFechada();
        MvcResult canal = abrir(token);
        long hortifruti = categoria("Hortifrúti");
        int n = quantos(canal);

        colocar("/api/v1/feirante/produtos/" + ids[1], token, "{\"nome\":\"Tomate\",\"categoriaId\":" + hortifruti
                + ",\"preco\":9.00,\"unidade\":\"KG\"}").andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantos(canal);

        long couve = cadastrarProduto(token, "Couve", hortifruti);
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantos(canal);

        apagar("/api/v1/feirante/produtos/" + couve, token).andExpect(status().isNoContent());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantos(canal);

        colocar("/api/v1/feirante/banca", token, "{\"nome\":\"Banca da Maria\",\"descricao\":\"Tudo fresquinho\"}")
                .andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantos(canal);

        // O Pix não aparece na vitrine, mas aparece em Minha banca dos outros aparelhos.
        colocar("/api/v1/feirante/banca/pix", token, json("chave", "529.982.247-25", "titular", "Maria da Silva",
                "cidade", "Brasilia", "pin", "483915")).andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();
        n = quantos(canal);
        postar("/api/v1/feirante/banca/pix/remocao", token, json("pin", "483915")).andExpect(status().isOk());
        assertThat(chegouMaisUm(canal, n)).isTrue();

        String lido = conteudo(canal);
        assertThat(lido).doesNotContain("Tomate", "Couve", "Maria", "fresquinho", "9.00", "529.982", TELEFONE);
    }

    @Test
    void feiranteDeOutraBancaNaoRecebeEMudancaQueFalhaNaoAvisa() throws Exception {
        long[] minha = bancaComDoisProdutos(TELEFONE);
        bancaComDoisProdutos("11955554444");
        String meuToken = tokenFeirante(TELEFONE, "483915");
        janelaFechada();
        MvcResult doOutro = abrir(tokenFeirante("11955554444", "483915"));
        MvcResult meuCanal = abrir(meuToken);

        // Um erro de validação não grava nada: ninguém é avisado.
        colocar("/api/v1/feirante/banca", meuToken, "{\"nome\":\"\"}").andExpect(status().isBadRequest());
        Thread.sleep(500);
        assertThat(quantos(meuCanal)).isZero();

        colocar("/api/v1/feirante/produtos/" + minha[1] + "/disponibilidade", meuToken, "{\"disponivel\":false}")
                .andExpect(status().isOk());
        assertThat(esperar(() -> quantos(meuCanal) == 1)).isTrue();
        Thread.sleep(500);
        assertThat(quantos(doOutro)).isZero();
    }

    @Test
    void variosToquesSeguidosViramPoucosAvisos() throws Exception {
        long[] ids = bancaComDoisProdutos(TELEFONE);
        String token = tokenFeirante(TELEFONE, "483915");
        janelaFechada();
        MvcResult canal = abrir(token);
        String url = "/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade";

        for (int i = 0; i < 6; i++) {
            colocar(url, token, "{\"disponivel\":" + (i % 2 == 1) + "}").andExpect(status().isOk());
        }
        assertThat(esperar(() -> quantos(canal) >= 1)).isTrue();
        janelaFechada();
        assertThat(quantos(canal)).isLessThanOrEqualTo(2);
    }
}
