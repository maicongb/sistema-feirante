package br.org.associacaofeirantes.shared.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import br.org.associacaofeirantes.shared.aovivo.CanaisAoVivo;
import br.org.associacaofeirantes.shared.aovivo.Topicos;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.TestPropertySource;

/**
 * Aviso de reserva nova no celular do feirante: só aparelhos de serviços de push conhecidos, só o feirante dono da
 * banca recebe, com o app fechado, e o texto nunca leva dado do cliente. Um enviador falso toma o lugar do verdadeiro.
 */
@TestPropertySource(properties = {
        // O par de chaves do aparelho do exemplo da RFC 8291 serve de par VAPID de teste.
        "feira.push.chave-publica=BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        "feira.push.chave-privada=q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
        "feira.push.contato=mailto:teste@exemplo.org"
})
class AvisoNoCelularIT extends IntegracaoBase {

    static final String URL = "/api/v1/feirante/push";
    static final String P256DH = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    static final String AUTH = "BTBZMqHH6r4Tts7J_aSIgg";

    /** Guarda o que seria enviado e devolve o resultado combinado no teste. */
    static class EnviadorFalso implements EnviadorDePush {
        final List<String> enderecos = new CopyOnWriteArrayList<>();
        final List<String> mensagens = new CopyOnWriteArrayList<>();
        volatile Resultado resultado = Resultado.ENVIADO;
        volatile boolean estourar;

        @Override
        public Resultado enviar(InscricaoDePush inscricao, byte[] mensagem) {
            enderecos.add(inscricao.endpoint());
            mensagens.add(new String(mensagem, StandardCharsets.UTF_8));
            if (estourar) {
                throw new IllegalStateException("serviço de push fora do ar");
            }
            return resultado;
        }

        void limpar() {
            enderecos.clear();
            mensagens.clear();
            resultado = Resultado.ENVIADO;
            estourar = false;
        }
    }

    @TestConfiguration
    static class Falsos {
        @Bean
        @Primary
        EnviadorFalso enviadorFalso() {
            return new EnviadorFalso();
        }
    }

    @Autowired
    private EnviadorFalso enviador;
    @Autowired
    private CanaisAoVivo canais;
    @Autowired
    private EnvioDePush envio;

    @BeforeEach
    void zerar() {
        enviador.limpar();
        envio.esquecerJanelas();
    }

    @AfterEach
    void fechar() {
        canais.fecharTodos();
    }

    private static String endereco(String final_) {
        return "https://fcm.googleapis.com/fcm/send/" + final_;
    }

    private static String corpo(String endpoint) {
        return "{\"endpoint\":\"" + endpoint + "\",\"chaves\":{\"p256dh\":\"" + P256DH + "\",\"auth\":\"" + AUTH + "\"}}";
    }

    private static boolean esperar(BooleanSupplier condicao, long ms) throws InterruptedException {
        long limite = System.currentTimeMillis() + ms;
        while (!condicao.getAsBoolean() && System.currentTimeMillis() < limite) {
            Thread.sleep(25);
        }
        return condicao.getAsBoolean();
    }

    private void novaReserva(long[] ids, String telefoneDoCliente) throws Exception {
        reservar(ids[0], UUID.randomUUID().toString(), corpoDeReserva(telefoneDoCliente, ids[1]))
                .andExpect(status().isCreated());
    }

    @Test
    void chavePublicaSoComOAvisoLigadoESoParaFeirante() throws Exception {
        bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");

        buscar(URL + "/chave", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.chavePublica").value(P256DH));
        buscar(URL + "/chave", null).andExpect(status().isUnauthorized());
        buscar(URL + "/chave", tokenDiretoria()).andExpect(status().isForbidden());
    }

    @Test
    void recusaAparelhoQueNaoEDeUmServicoDePushConhecido() throws Exception {
        bancaComDoisProdutos("11987654321");
        String token = tokenFeirante("11987654321", "483915");

        for (String ruim : List.of("http://fcm.googleapis.com/fcm/send/x", "https://evil.example.com/push",
                "https://169.254.169.254/latest/meta-data", "https://localhost/x", "https://fcm.googleapis.com.evil.com/x",
                "https://user@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "ftp://fcm.googleapis.com/x")) {
            colocar(URL + "/inscricao", token, corpo(ruim)).andExpect(status().isBadRequest());
        }
        // Chaves que não são de um aparelho.
        colocar(URL + "/inscricao", token, "{\"endpoint\":\"" + endereco("x") + "\",\"chaves\":{\"p256dh\":\"abc\",\"auth\":\""
                + AUTH + "\"}}").andExpect(status().isBadRequest());
        colocar(URL + "/inscricao", token, "{\"endpoint\":\"" + endereco("x") + "\",\"chaves\":{\"p256dh\":\"" + P256DH
                + "\",\"auth\":\"curto\"}}").andExpect(status().isBadRequest());
        colocar(URL + "/inscricao", token, "{}").andExpect(status().isBadRequest());
        colocar(URL + "/inscricao", null, corpo(endereco("x"))).andExpect(status().isUnauthorized());
        colocar(URL + "/inscricao", tokenDiretoria(), corpo(endereco("x"))).andExpect(status().isForbidden());
        assertThat(contar("inscricao_push")).isZero();

        for (String bom : List.of("https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x",
                "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x")) {
            colocar(URL + "/inscricao", token, corpo(bom)).andExpect(status().isNoContent());
        }
        assertThat(contar("inscricao_push")).isEqualTo(4);
    }

    @Test
    void inscreverDeNovoNaoDuplicaOAparelhoPassaParaAContaNovaESoOMaisRecenteDosCincoFica() throws Exception {
        long[] a = bancaComDoisProdutos("11987654321");
        cadastrar("Joao", "11955554444", "483915");
        String maria = tokenFeirante("11987654321", "483915");
        String joao = tokenFeirante("11955554444", "483915");

        colocar(URL + "/inscricao", maria, corpo(endereco("celular-1"))).andExpect(status().isNoContent());
        colocar(URL + "/inscricao", maria, corpo(endereco("celular-1"))).andExpect(status().isNoContent());
        assertThat(contar("inscricao_push")).isEqualTo(1);

        // O celular emprestado: quem entra depois fica com o aparelho.
        colocar(URL + "/inscricao", joao, corpo(endereco("celular-1"))).andExpect(status().isNoContent());
        assertThat(contar("inscricao_push")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT associado_id FROM inscricao_push", Long.class))
                .isEqualTo(jdbc.queryForObject("SELECT id FROM associado WHERE nome = 'Joao'", Long.class));

        for (int i = 1; i <= 6; i++) {
            colocar(URL + "/inscricao", maria, corpo(endereco("maria-" + i))).andExpect(status().isNoContent());
            Thread.sleep(5);
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM inscricao_push WHERE associado_id = (SELECT id FROM"
                + " associado WHERE nome = 'Maria')", Long.class)).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM inscricao_push WHERE endpoint LIKE '%maria-1'",
                Long.class)).isZero();
        assertThat(a[0]).isPositive();
    }

    @Test
    void removerApagaSoOAparelhoDoProprioFeirante() throws Exception {
        bancaComDoisProdutos("11987654321");
        cadastrar("Joao", "11955554444", "483915");
        String maria = tokenFeirante("11987654321", "483915");
        String joao = tokenFeirante("11955554444", "483915");
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());

        postar(URL + "/inscricao/remocao", joao, "{\"endpoint\":\"" + endereco("maria") + "\"}")
                .andExpect(status().isNoContent());
        assertThat(contar("inscricao_push")).isEqualTo(1);
        postar(URL + "/inscricao/remocao", maria, "{\"endpoint\":\"" + endereco("maria") + "\"}")
                .andExpect(status().isNoContent());
        assertThat(contar("inscricao_push")).isZero();
    }

    @Test
    void reservaNovaAvisaSoOFeiranteDonoComOAppFechadoESemDadoDoCliente() throws Exception {
        long[] minha = bancaComDoisProdutos("11987654321");
        String maria = tokenFeirante("11987654321", "483915");
        cadastrar("Joao", "11955554444", "483915");
        String joao = tokenFeirante("11955554444", "483915");
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());
        colocar(URL + "/inscricao", joao, corpo(endereco("joao"))).andExpect(status().isNoContent());

        novaReserva(minha, "11977778888");

        assertThat(esperar(() -> enviador.enderecos.size() == 1, 3_000)).isTrue();
        assertThat(enviador.enderecos).containsExactly(endereco("maria"));
        String mensagem = enviador.mensagens.getFirst();
        assertThat(mensagem).contains("\"title\":\"Reserva nova\"", "navigateLastFocusedOrOpen", "\"url\":\"/reservas\"");
        assertThat(mensagem).doesNotContain("Joana", "11977778888", "Tomate", "Bem madurinho", "Banca");
    }

    @Test
    void comOAppAbertoNaoMandaPushPoisATelaTocaOSom() throws Exception {
        long[] minha = bancaComDoisProdutos("11987654321");
        String maria = tokenFeirante("11987654321", "483915");
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());
        long associado = jdbc.queryForObject("SELECT id FROM associado WHERE nome = 'Maria'", Long.class);
        canais.abrirSubstituindo(Topicos.feirante(associado), 5);

        novaReserva(minha, "11977778888");

        Thread.sleep(700);
        assertThat(enviador.enderecos).isEmpty();
    }

    @Test
    void reservasEmSequenciaViramUmaNotificacaoSoNoFimDaJanela() throws Exception {
        long[] minha = bancaComDoisProdutos("11987654321");
        String maria = tokenFeirante("11987654321", "483915");
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());

        novaReserva(minha, "11977770001");
        assertThat(esperar(() -> enviador.mensagens.size() == 1, 3_000)).isTrue();
        novaReserva(minha, "11977770002");
        novaReserva(minha, "11977770003");
        Thread.sleep(500);
        assertThat(enviador.mensagens).hasSize(1);

        assertThat(esperar(() -> enviador.mensagens.size() == 2, 12_000)).isTrue();
        assertThat(enviador.mensagens.get(1)).contains("\"title\":\"2 reservas novas\"");
    }

    @Test
    void aparelhoQueSumiuSaiDaListaEFalhaDoServicoDePushNuncaDerrubaAReserva() throws Exception {
        long[] minha = bancaComDoisProdutos("11987654321");
        String maria = tokenFeirante("11987654321", "483915");
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());

        enviador.resultado = EnviadorDePush.Resultado.FALHOU;
        novaReserva(minha, "11977770001");
        assertThat(esperar(() -> enviador.mensagens.size() == 1, 3_000)).isTrue();
        assertThat(contar("inscricao_push")).isEqualTo(1);

        // Serviço de push fora do ar (exceção): a reserva já foi gravada e o cliente recebeu 201.
        envio.esquecerJanelas();
        enviador.estourar = true;
        novaReserva(minha, "11977770002");
        assertThat(contar("reserva")).isEqualTo(2);

        envio.esquecerJanelas();
        enviador.estourar = false;
        enviador.resultado = EnviadorDePush.Resultado.EXPIRADA;
        novaReserva(minha, "11977770003");
        assertThat(esperar(() -> contar("inscricao_push") == 0, 3_000)).isTrue();
    }

    @Test
    void testeMandaParaOsProprioAparelhosEPedeEsperaEntreDoisTestes() throws Exception {
        bancaComDoisProdutos("11987654321");
        String maria = tokenFeirante("11987654321", "483915");

        postar(URL + "/teste", maria, "{}").andExpect(status().isUnprocessableContent());
        colocar(URL + "/inscricao", maria, corpo(endereco("maria"))).andExpect(status().isNoContent());
        postar(URL + "/teste", maria, "{}").andExpect(status().isOk()).andExpect(jsonPath("$.aparelhos").value(1));
        assertThat(esperar(() -> enviador.mensagens.size() == 1, 3_000)).isTrue();
        assertThat(enviador.mensagens.getFirst()).contains("Aviso de teste");
        postar(URL + "/teste", maria, "{}").andExpect(status().isTooManyRequests());
    }
}
