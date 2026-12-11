package br.org.associacaofeirantes.reserva;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.Test;

/** US-30 e US-31: reserva sem cadastro, idempotente, com os bloqueios do plano da S4. */
class ReservaCriacaoIT extends IntegracaoBase {

    private static final String TEL = "11977778888";

    private static String chave() {
        return UUID.randomUUID().toString();
    }

    @Test
    void reservaSemCadastroDevolveCodigoEGravaPendente() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], chave(), corpoDeReserva("(11) 97777-8888", ids[1], ids[2]))
                .andExpect(status().isCreated())
                .andExpect(header().doesNotExist("Idempotent-Replayed"))
                .andExpect(jsonPath("$.codigo").value(org.hamcrest.Matchers.matchesPattern("[A-HJ-NP-Z2-9]{8}")))
                .andExpect(jsonPath("$.estado").value("PENDENTE"))
                .andExpect(jsonPath("$.retiradaHorario").value("09:30"))
                .andExpect(jsonPath("$.itens.length()").value(2))
                .andExpect(jsonPath("$.itens[0].nome").value("Tomate"))
                // O cliente não recebe de volta o próprio nome e telefone.
                .andExpect(jsonPath("$.clienteNome").doesNotExist())
                .andExpect(jsonPath("$.clienteTelefone").doesNotExist());
        assertThat(contar("reserva")).isEqualTo(1);
        assertThat(contar("reserva_item")).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT cliente_telefone FROM reserva", String.class))
                .isEqualTo("+5511977778888");
    }

    @Test
    void reenvioComAMesmaChaveDevolveAMesmaReservaSemDuplicar() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String chave = chave();
        String corpo = corpoDeReserva(TEL, ids[1]);
        String codigo = lerCampo(reservar(ids[0], chave, corpo).andExpect(status().isCreated()), "$.codigo");
        reservar(ids[0], chave, corpo).andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "true"))
                .andExpect(jsonPath("$.codigo").value(codigo));
        assertThat(contar("reserva")).isEqualTo(1);
    }

    @Test
    void mesmaChaveComCorpoDiferenteDa409() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String chave = chave();
        reservar(ids[0], chave, corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated());
        reservar(ids[0], chave, corpoDeReserva(TEL, ids[1], ids[2])).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("IDEMPOTENCY_KEY_REUSADA"));
        assertThat(contar("reserva")).isEqualTo(1);
    }

    @Test
    void duasRequisicoesSimultaneasComAMesmaChaveCriamUmaSoReserva() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String chave = chave();
        String corpo = corpoDeReserva(TEL, ids[1]);
        ExecutorService pool = Executors.newFixedThreadPool(4);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Integer>> resultados = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            resultados.add(pool.submit(() -> {
                largada.await();
                return reservar(ids[0], chave, corpo).andReturn().getResponse().getStatus();
            }));
        }
        largada.countDown();
        for (Future<Integer> f : resultados) {
            assertThat(f.get()).isEqualTo(201);
        }
        pool.shutdown();
        assertThat(contar("reserva")).isEqualTo(1);
    }

    @Test
    void quartaReservaPendenteDoMesmoTelefoneNaMesmaBancaERecusada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        for (int i = 0; i < 3; i++) {
            reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated());
        }
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("LIMITE_RESERVAS_PENDENTES"));
        // Outro telefone na mesma banca passa.
        reservar(ids[0], chave(), corpoDeReserva("11966665555", ids[1])).andExpect(status().isCreated());
        assertThat(contar("reserva")).isEqualTo(4);
    }

    @Test
    void reenvioDaTerceiraReservaNaoBateNoLimite() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated());
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated());
        String chave = chave();
        reservar(ids[0], chave, corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated());
        // Já são 3 pendentes: o reenvio da última devolve a mesma reserva em vez de recusar.
        reservar(ids[0], chave, corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated())
                .andExpect(header().string("Idempotent-Replayed", "true"));
        assertThat(contar("reserva")).isEqualTo(3);
    }

    @Test
    void limiteDePendentesNaoFuraComRequisicoesSimultaneas() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        ExecutorService pool = Executors.newFixedThreadPool(6);
        CountDownLatch largada = new CountDownLatch(1);
        List<Future<Integer>> resultados = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            resultados.add(pool.submit(() -> {
                largada.await();
                return reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andReturn().getResponse().getStatus();
            }));
        }
        largada.countDown();
        int criadas = 0;
        for (Future<Integer> f : resultados) {
            if (f.get() == 201) {
                criadas++;
            }
        }
        pool.shutdown();
        assertThat(criadas).isEqualTo(3);
        assertThat(contar("reserva")).isEqualTo(3);
    }

    @Test
    void outroTelefoneOuOutraBancaTemLimiteProprio() throws Exception {
        long[] a = bancaComDoisProdutos("11987654321");
        cadastrar("Joao", "11911112222", "483915");
        String tokenJoao = tokenFeirante("11911112222", "483915");
        long produtoJoao = cadastrarProduto(tokenJoao, "Banana", categoria("Hortifrúti"));
        long bancaJoao = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", tokenJoao), "$.id"));
        for (int i = 0; i < 3; i++) {
            reservar(a[0], chave(), corpoDeReserva(TEL, a[1])).andExpect(status().isCreated());
        }
        reservar(bancaJoao, chave(), corpoDeReserva(TEL, produtoJoao)).andExpect(status().isCreated());
    }

    @Test
    void bancaSuspensaResponde422EInexistenteResponde404() throws Exception {
        long associado = cadastrar("Maria", "11987654321", "483915");
        long[] ids = bancaComDoisProdutosDoAssociadoExistente("11987654321");
        mudarStatus(associado, "suspenso").andExpect(status().isOk());
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("RESERVA_BLOQUEADA"));
        reservar(99999, chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isNotFound());
        assertThat(contar("reserva")).isZero();
    }

    private long[] bancaComDoisProdutosDoAssociadoExistente(String telefone) throws Exception {
        abrirFeiraTodoDia();
        String token = tokenFeirante(telefone, "483915");
        long tomate = cadastrarProduto(token, "Tomate", categoria("Hortifrúti"));
        long alface = cadastrarProduto(token, "Alface", categoria("Hortifrúti"));
        long bancaId = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", token), "$.id"));
        return new long[] {bancaId, tomate, alface};
    }

    @Test
    void semDiaDeFeiraEHorarioForaDoFuncionamentoSaoRecusados() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        colocar("/api/v1/admin/feira/dias", tokenDiretoria(), "[]");
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("SEM_DIA_DE_FEIRA"));

        definirFeiraTodoDia("10:00", "14:00");
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("HORARIO_FORA_DO_FUNCIONAMENTO"))
                .andExpect(jsonPath("$.abertura").value("10:00"))
                .andExpect(jsonPath("$.fechamento").value("14:00"));
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1]).replace("09:30", "11:00"))
                .andExpect(status().isCreated());
    }

    @Test
    void produtoIndisponivelOuDeOutraBancaERecusado() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        cadastrar("Joao", "11911112222", "483915");
        long produtoDeOutro = cadastrarProduto(tokenFeirante("11911112222", "483915"), "Banana",
                categoria("Hortifrúti"));
        String token = tokenFeirante("11987654321", "483915");
        colocar("/api/v1/feirante/produtos/" + ids[2] + "/disponibilidade", token, "{\"disponivel\":false}");

        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[2])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("PRODUTO_INDISPONIVEL"));
        reservar(ids[0], chave(), corpoDeReserva(TEL, produtoDeOutro)).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("PRODUTO_INDISPONIVEL"));

        colocar("/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade", token, "{\"disponivel\":false}");
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.codigo").value("PRODUTO_INDISPONIVEL"));
        assertThat(contar("reserva")).isZero();
    }

    @Test
    void validaCamposEChave() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], chave(), corpoDeReserva("123", ids[1])).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.clienteTelefone").exists());
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1]).replace("09:30", "9h")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.retiradaHorario").exists());
        reservar(ids[0], chave(), corpoDeReserva(TEL)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").exists());
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1], ids[1])).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").exists());
        reservar(ids[0], "nao-e-uuid", corpoDeReserva(TEL, ids[1])).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos['Idempotency-Key']").exists());
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1]).replace("Joana Souza", "J"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.campos.clienteNome").exists());
        assertThat(contar("reserva")).isZero();
    }

    @Test
    void maisDeVinteItensERecusado() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        long[] muitos = new long[21];
        for (int i = 0; i < muitos.length; i++) {
            muitos[i] = ids[1] + i * 1000L;
        }
        reservar(ids[0], chave(), corpoDeReserva(TEL, muitos)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.itens").exists());
    }

    @Test
    void campoIscaResponde201SemGravarNada() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String corpo = corpoDeReserva(TEL, ids[1]);
        reservar(ids[0], chave(), corpo.substring(0, corpo.length() - 1) + ",\"contato\":\"robo@exemplo.com\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.codigo").exists());
        assertThat(contar("reserva")).isZero();
        assertThat(contar("reserva_item")).isZero();
    }

    /** US-31: sem dia de feira ou sem produto disponível, a página da banca não oferece "Reservar". */
    @Test
    void paginaDaBancaDizSeAceitaReserva() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        String url = "/api/v1/public/bancas/" + ids[0];
        buscar(url, null).andExpect(jsonPath("$.aceitaReserva").value(true));

        colocar("/api/v1/admin/feira/dias", tokenDiretoria(), "[]");
        buscar(url, null).andExpect(jsonPath("$.aceitaReserva").value(false));

        abrirFeiraTodoDia();
        String token = tokenFeirante("11987654321", "483915");
        colocar("/api/v1/feirante/produtos/" + ids[1] + "/disponibilidade", token, "{\"disponivel\":false}");
        buscar(url, null).andExpect(jsonPath("$.aceitaReserva").value(true));
        colocar("/api/v1/feirante/produtos/" + ids[2] + "/disponibilidade", token, "{\"disponivel\":false}");
        buscar(url, null).andExpect(jsonPath("$.aceitaReserva").value(false));
    }

    @Test
    void respostaTrazOWhatsappDaBancaSoQuandoHouver() throws Exception {
        long[] ids = bancaComDoisProdutos("11987654321");
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated())
                .andExpect(jsonPath("$.whatsappBanca").doesNotExist());
        String token = tokenFeirante("11987654321", "483915");
        colocar("/api/v1/feirante/banca", token, json("nome", "Banca da Maria", "whatsappComercial", "11988887777"));
        reservar(ids[0], chave(), corpoDeReserva(TEL, ids[1])).andExpect(status().isCreated())
                .andExpect(jsonPath("$.whatsappBanca").value("+5511988887777"));
    }
}
