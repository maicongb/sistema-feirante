package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Etapa 2 do Pix da banca (docs/pix-da-banca.md seção 11): o produto tem preço em número e unidade, o cliente pede
 * a quantidade em número e o sistema soma. Ao confirmar, a soma vira o valor do Pix, que o feirante ainda troca.
 */
class PrecoEQuantidadeIT extends IntegracaoBase {

    private static final String PRODUTOS = "/api/v1/feirante/produtos";
    private static final String FEIRANTE = "/api/v1/feirante/reservas/";
    private static final String TEL = "11987654321";
    private static final String PIN = "483915";

    private String token;
    private long banca;

    private long produto(String nome, String preco, String unidade) throws Exception {
        String corpo = "{\"nome\":\"" + nome + "\",\"categoriaId\":" + categoria("Hortifrúti")
                + (preco == null ? "" : ",\"preco\":" + preco + ",\"unidade\":\"" + unidade + "\"") + "}";
        return Long.parseLong(lerCampo(postar(PRODUTOS, token, corpo).andExpect(status().isCreated()), "$.id"));
    }

    private void prepararBanca() throws Exception {
        abrirFeiraTodoDia();
        cadastrar("Maria", TEL, PIN);
        token = tokenFeirante(TEL, PIN);
        // A banca nasce com o primeiro produto.
        produto("Couve", null, null);
        banca = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));
    }

    private static String item(long produto, String quantidade, String numero) {
        return "{\"produtoId\":" + produto + ",\"quantidade\":\"" + quantidade + "\""
                + (numero == null ? "" : ",\"quantidadeNumero\":" + numero) + "}";
    }

    private ResultActions reservarItens(String... itens) throws Exception {
        String corpo = "{\"clienteNome\":\"Joana Souza\",\"clienteTelefone\":\"11977778888\","
                + "\"retiradaHorario\":\"09:30\",\"itens\":[" + String.join(",", itens) + "]}";
        return reservar(banca, UUID.randomUUID().toString(), corpo);
    }

    private long idDe(ResultActions r) throws Exception {
        return jdbc.queryForObject("SELECT id FROM reserva WHERE codigo = ?", Long.class, lerCampo(r, "$.codigo"));
    }

    @Test
    void feirantePoePrecoEmNumeroComUnidadeEAVitrineMostra() throws Exception {
        prepararBanca();
        long tomate = produto("Tomate", "8.5", "KG");
        buscar(PRODUTOS, token).andExpect(jsonPath("$[?(@.id == " + tomate + ")].preco").value(8.50))
                .andExpect(jsonPath("$[?(@.id == " + tomate + ")].unidade").value("KG"));
        buscar("/api/v1/public/bancas/" + banca, null)
                .andExpect(jsonPath("$.produtos[?(@.id == " + tomate + ")].preco").value(8.50))
                .andExpect(jsonPath("$.produtos[?(@.id == " + tomate + ")].unidade").value("KG"));

        String base = "{\"nome\":\"Alface\",\"categoriaId\":" + categoria("Hortifrúti");
        postar(PRODUTOS, token, base + ",\"preco\":3}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.unidade").value("Escolha a unidade do preço."));
        postar(PRODUTOS, token, base + ",\"preco\":3,\"unidade\":\"CAIXA\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.unidade").value("Escolha uma unidade da lista."));
        postar(PRODUTOS, token, base + ",\"preco\":0,\"unidade\":\"MACO\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.preco").value("Informe um preço maior que zero."));
        postar(PRODUTOS, token, base + ",\"preco\":3.555,\"unidade\":\"MACO\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.preco").value("Use no máximo 2 casas depois da vírgula."));
        postar(PRODUTOS, token, base + ",\"preco\":35000,\"unidade\":\"MACO\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.preco").value("Preço alto demais. Confira a vírgula."));

        // Sem preço, a unidade que a tela mandou é ignorada.
        postar(PRODUTOS, token, base + ",\"unidade\":\"MACO\"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.preco").doesNotExist()).andExpect(jsonPath("$.unidade").doesNotExist());

        // Tirar o preço depois volta ao texto livre.
        colocar(PRODUTOS + "/" + tomate, token, "{\"nome\":\"Tomate\",\"categoriaId\":" + categoria("Hortifrúti")
                + ",\"precoInfo\":\"Preço na banca\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.preco").doesNotExist()).andExpect(jsonPath("$.precoInfo").value("Preço na banca"));
    }

    @Test
    void reservaSomaOsItensComPrecoEConfirmarPoeASomaNoPix() throws Exception {
        prepararBanca();
        long tomate = produto("Tomate", "8.50", "KG");
        long alface = produto("Alface", "3", "MACO");

        ResultActions r = reservarItens(item(tomate, "1,5", "1.5"), item(alface, "2", "2"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[0].quantidade").value("1,5 kg"))
                .andExpect(jsonPath("$.itens[0].precoUnitario").value(8.50))
                .andExpect(jsonPath("$.itens[0].unidade").value("KG"))
                .andExpect(jsonPath("$.itens[0].subtotal").value(12.75))
                .andExpect(jsonPath("$.itens[1].quantidade").value("2 maços"))
                .andExpect(jsonPath("$.itens[1].subtotal").value(6.00))
                .andExpect(jsonPath("$.somaDosItens").value(18.75))
                .andExpect(jsonPath("$.itensSemPreco").value(0));
        long id = idDe(r);
        String codigo = lerCampo(r, "$.codigo");

        // Trocar o preço depois não muda a reserva: ela guarda o preço da hora do pedido.
        colocar(PRODUTOS + "/" + tomate, token, "{\"nome\":\"Tomate\",\"categoriaId\":" + categoria("Hortifrúti")
                + ",\"preco\":20,\"unidade\":\"KG\"}").andExpect(status().isOk());

        buscar(FEIRANTE + id, token).andExpect(jsonPath("$.somaDosItens").value(18.75))
                .andExpect(jsonPath("$.valorPix").doesNotExist());
        postar(FEIRANTE + id + "/confirmacao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").value(18.75));

        // O feirante dá desconto; repetir a confirmação não volta a soma.
        colocar(FEIRANTE + id + "/valor", token, "{\"valor\": 18}").andExpect(status().isOk());
        postar(FEIRANTE + id + "/confirmacao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").value(18.00));

        buscar("/api/v1/public/reservas/" + codigo, null)
                .andExpect(jsonPath("$.itens[0].subtotal").value(12.75))
                .andExpect(jsonPath("$.somaDosItens").value(18.75))
                .andExpect(jsonPath("$.itensSemPreco").value(0));
    }

    @Test
    void itemSemPrecoDeixaOTotalComOFeirante() throws Exception {
        prepararBanca();
        long tomate = produto("Tomate", "8.50", "KG");
        long ovos = produto("Ovos caipira", null, null);

        ResultActions r = reservarItens(item(tomate, "2", "2"), item(ovos, "1 cartela", null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[1].quantidade").value("1 cartela"))
                .andExpect(jsonPath("$.itens[1].subtotal").doesNotExist())
                .andExpect(jsonPath("$.somaDosItens").value(17.00))
                .andExpect(jsonPath("$.itensSemPreco").value(1));
        long id = idDe(r);
        postar(FEIRANTE + id + "/confirmacao", token, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.valorPix").doesNotExist())
                .andExpect(jsonPath("$.somaDosItens").value(17.00))
                .andExpect(jsonPath("$.itensSemPreco").value(1));

        // Produto com preço pedido só em texto (aparelho com a tela antiga): fica fora da soma, sem erro.
        reservarItens(item(tomate, "2 kg", null)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[0].quantidade").value("2 kg"))
                .andExpect(jsonPath("$.somaDosItens").doesNotExist())
                .andExpect(jsonPath("$.itensSemPreco").value(1));
        // Número num produto sem preço é ignorado: vale o texto.
        reservarItens(item(ovos, "2 cartelas", "2")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[0].quantidade").value("2 cartelas"))
                .andExpect(jsonPath("$.itensSemPreco").value(1));
    }

    @Test
    void quantidadeRespeitaAUnidade() throws Exception {
        prepararBanca();
        long tomate = produto("Tomate", "8.50", "KG");
        long alface = produto("Alface", "3", "MACO");

        reservarItens(item(alface, "1,5", "1.5")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").value("Alface: Use um número inteiro de maços."));
        reservarItens(item(tomate, "0", "0")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").value("Tomate: Informe uma quantidade maior que zero."));
        reservarItens(item(tomate, "1500", "1500")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").value("Tomate: Quantidade alta demais. Confira a vírgula."));
        reservarItens(item(tomate, "0,2505", "0.2505")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").value("Tomate: Use no máximo 3 casas depois da vírgula."));
        reservarItens(item(tomate, "0,25", "0.250")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.itens[0].quantidade").value("0,25 kg"))
                .andExpect(jsonPath("$.itens[0].subtotal").value(2.13));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reserva", Long.class)).isEqualTo(1);
    }

    @Test
    void reenviarComOutraQuantidadeEmNumeroEOutroPedido() throws Exception {
        prepararBanca();
        long tomate = produto("Tomate", "8.50", "KG");
        String chave = UUID.randomUUID().toString();
        String corpo = "{\"clienteNome\":\"Joana Souza\",\"clienteTelefone\":\"11977778888\","
                + "\"retiradaHorario\":\"09:30\",\"itens\":[" + item(tomate, "1", "1") + "]}";
        reservar(banca, chave, corpo).andExpect(status().isCreated());
        reservar(banca, chave, corpo).andExpect(status().isCreated())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Idempotent-Replayed", "true"));
        reservar(banca, chave, corpo.replace("\"quantidadeNumero\":1", "\"quantidadeNumero\":2")).andExpect(
                status().isConflict()).andExpect(jsonPath("$.codigo").value("IDEMPOTENCY_KEY_REUSADA"));
    }
}
