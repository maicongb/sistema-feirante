package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.reserva.service.CicloDeVidaDaReserva;
import br.org.associacaofeirantes.shared.util.PixCopiaECola;
import com.jayway.jsonpath.JsonPath;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Pix da banca (docs/pix-da-banca.md): o cliente vê a chave Pix só na reserva confirmada e ainda não paga; o feirante
 * marca que recebeu (ou desfaz) e o cliente vê "pagamento recebido".
 */
class PagamentoDaReservaIT extends IntegracaoBase {

    private static final String PUBLICO = "/api/v1/public/reservas/";
    private static final String FEIRANTE = "/api/v1/feirante/reservas/";
    private static final String TEL = "11987654321";
    private static final String PIN = "483915";

    @Autowired
    private CicloDeVidaDaReserva ciclo;

    private record Criada(long id, String codigo) {
    }

    private Criada novaReserva(long[] ids, String telefone) throws Exception {
        ResultActions r = reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva(telefone, ids[1]))
                .andExpect(status().isCreated());
        String codigo = lerCampo(r, "$.codigo");
        return new Criada(jdbc.queryForObject("SELECT id FROM reserva WHERE codigo = ?", Long.class, codigo), codigo);
    }

    private void cadastrarPix(String token) throws Exception {
        colocar("/api/v1/feirante/banca/pix", token, json("chave", "529.982.247-25", "titular", "Maria da Silva",
                "cidade", "Brasília", "pin", PIN)).andExpect(status().isOk());
    }

    private ResultActions consultar(String codigo) throws Exception {
        return buscar(PUBLICO + codigo, null).andExpect(status().isOk());
    }

    @Test
    void clienteVeOPixSoDepoisDeConfirmadaEAteOFeiranteMarcarPaga() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        String token = tokenFeirante(TEL, PIN);
        cadastrarPix(token);
        Criada reserva = novaReserva(ids, "11977778888");

        consultar(reserva.codigo()).andExpect(jsonPath("$.estado").value("PENDENTE"))
                .andExpect(jsonPath("$.pix").doesNotExist())
                .andExpect(jsonPath("$.pagamentoRecebido").value(false));
        postar(FEIRANTE + reserva.id() + "/pagamento", token, "").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Só dá para marcar como paga uma reserva confirmada."));

        postar(FEIRANTE + reserva.id() + "/confirmacao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.pagoEm").doesNotExist());
        String corpo = consultar(reserva.codigo()).andExpect(jsonPath("$.pix.chave").value("52998224725"))
                .andExpect(jsonPath("$.pix.tipo").value("CPF"))
                .andExpect(jsonPath("$.pix.titular").value("Maria da Silva"))
                .andExpect(jsonPath("$.pagamentoRecebido").value(false))
                .andReturn().getResponse().getContentAsString();
        Map<String, Object> pix = JsonPath.read(corpo, "$.pix");
        assertThat(pix.keySet()).containsExactlyInAnyOrder("chave", "tipo", "titular");

        String pagoEm = lerCampo(postar(FEIRANTE + reserva.id() + "/pagamento", token, "")
                .andExpect(status().isOk()), "$.pagoEm");
        consultar(reserva.codigo()).andExpect(jsonPath("$.pix").doesNotExist())
                .andExpect(jsonPath("$.pagamentoRecebido").value(true));

        relogio.avancar(Duration.ofMinutes(10));
        postar(FEIRANTE + reserva.id() + "/pagamento", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.pagoEm").value(pagoEm));

        apagar(FEIRANTE + reserva.id() + "/pagamento", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagoEm").doesNotExist());
        consultar(reserva.codigo()).andExpect(jsonPath("$.pix.chave").value("52998224725"))
                .andExpect(jsonPath("$.pagamentoRecebido").value(false));
    }

    @Test
    void feirantePoeOValorComDescontoEOClienteCopiaOPixComValor() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        String token = tokenFeirante(TEL, PIN);
        cadastrarPix(token);
        Criada reserva = novaReserva(ids, "11977778888");
        String valor = FEIRANTE + reserva.id() + "/valor";

        colocar(valor, token, json("valor", "45.50")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Só dá para pôr o valor do Pix numa reserva confirmada."));
        postar(FEIRANTE + reserva.id() + "/confirmacao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").doesNotExist());

        colocar(valor, token, "{\"valor\": 0}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valor").value("Informe um valor maior que zero."));
        colocar(valor, token, "{\"valor\": 45.505}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valor").value("Use no máximo 2 casas depois da vírgula."));
        colocar(valor, token, "{\"valor\": 4550000}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.valor").value("Valor alto demais. Confira a vírgula."));

        colocar(valor, token, "{\"valor\": 45.5}").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").value(45.50));
        String codigo = lerCampo(consultar(reserva.codigo()).andExpect(jsonPath("$.pix.valor").value(45.50)),
                "$.pix.copiaECola");
        assertThat(codigo).isEqualTo(PixCopiaECola.gerar("52998224725", "Maria da Silva", "Brasília",
                new BigDecimal("45.50"), "RES" + reserva.codigo()));
        assertThat(codigo).contains("0111" + "52998224725", "540545.50", "5914Maria da Silva", "6008Brasilia",
                "RES" + reserva.codigo());

        // Desconto depois de combinar com o cliente: o código muda junto.
        colocar(valor, token, "{\"valor\": 40}").andExpect(status().isOk());
        assertThat(lerCampo(consultar(reserva.codigo()), "$.pix.copiaECola")).contains("540540.00");

        // Tirar o valor: o cliente volta a ver só a chave.
        colocar(valor, token, "{\"valor\": null}").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").doesNotExist());
        consultar(reserva.codigo()).andExpect(jsonPath("$.pix.chave").value("52998224725"))
                .andExpect(jsonPath("$.pix.valor").doesNotExist())
                .andExpect(jsonPath("$.pix.copiaECola").doesNotExist());

        colocar(valor, token, "{\"valor\": 40}").andExpect(status().isOk());
        postar(FEIRANTE + reserva.id() + "/pagamento", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").value(40.00));
        colocar(valor, token, "{\"valor\": 35}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("RESERVA_JA_PAGA"));
    }

    @Test
    void semChaveCadastradaOClienteNaoVePix() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        String token = tokenFeirante(TEL, PIN);
        Criada reserva = novaReserva(ids, "11977778888");
        postar(FEIRANTE + reserva.id() + "/confirmacao", token, "").andExpect(status().isOk());
        consultar(reserva.codigo()).andExpect(jsonPath("$.pix").doesNotExist());
        // Sem chave, o feirante ainda pode marcar que recebeu (por exemplo, Pix combinado pelo WhatsApp).
        postar(FEIRANTE + reserva.id() + "/pagamento", token, "").andExpect(status().isOk());
        consultar(reserva.codigo()).andExpect(jsonPath("$.pagamentoRecebido").value(true));
    }

    @Test
    void pagaContinuaDepoisDeRetiradaOuEncerradaERetiradaNaoMostraPix() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        String token = tokenFeirante(TEL, PIN);
        cadastrarPix(token);
        Criada retirada = novaReserva(ids, "11977770001");
        Criada encerrada = novaReserva(ids, "11977770002");
        postar(FEIRANTE + retirada.id() + "/confirmacao", token, "").andExpect(status().isOk());
        postar(FEIRANTE + retirada.id() + "/pagamento", token, "").andExpect(status().isOk());
        postar(FEIRANTE + retirada.id() + "/conclusao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.pagoEm").exists());
        consultar(retirada.codigo()).andExpect(jsonPath("$.estado").value("CONCLUIDA"))
                .andExpect(jsonPath("$.pix").doesNotExist())
                .andExpect(jsonPath("$.pagamentoRecebido").value(true));

        postar(FEIRANTE + encerrada.id() + "/confirmacao", token, "").andExpect(status().isOk());
        relogio.avancar(Duration.ofHours(25));
        ciclo.expirar();
        consultar(encerrada.codigo()).andExpect(jsonPath("$.estado").value("ENCERRADA"))
                .andExpect(jsonPath("$.pix").doesNotExist());
        postar(FEIRANTE + encerrada.id() + "/pagamento", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.pagoEm").exists());
    }

    @Test
    void reservaDeOutraBancaRespondeNaoEncontrada() throws Exception {
        long[] ids = bancaComDoisProdutos(TEL);
        Criada reserva = novaReserva(ids, "11977778888");
        postar(FEIRANTE + reserva.id() + "/confirmacao", tokenFeirante(TEL, PIN), "").andExpect(status().isOk());
        cadastrar("Outra", "11966665555", PIN);
        String outro = tokenFeirante("11966665555", PIN);
        postar(FEIRANTE + reserva.id() + "/pagamento", outro, "").andExpect(status().isNotFound());
        apagar(FEIRANTE + reserva.id() + "/pagamento", outro).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT pago_em FROM reserva WHERE id = ?", java.sql.Timestamp.class,
                reserva.id())).isNull();
    }
}
