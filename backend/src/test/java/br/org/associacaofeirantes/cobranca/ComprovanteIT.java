package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** F2-S4 (US-45, US-46): o print do pagamento, do envio do feirante à conferência da Diretoria (critérios 1 a 7). */
class ComprovanteIT extends CobrancaBase {

    private static final String TEL = "11987654321";
    private static final String IMAGENS = "/api/v1/public/imagens/";

    private static String comprovante(long id) {
        return "/api/v1/feirante/lancamentos/" + id + "/comprovante";
    }

    private static String daDiretoria(long id) {
        return ADMIN + "/lancamentos/" + id + "/comprovante";
    }

    private long maria;
    private String token;

    private long umaTaxaDaMaria() throws Exception {
        maria = associadoComBoxes("Maria Silva", TEL, "12");
        token = tokenFeirante(TEL, "483915");
        return avulsa(maria, "120", hoje().plusDays(3));
    }

    private String comprovanteIdDe(long id) {
        return jdbc.queryForObject("SELECT comprovante_arquivo_id::text FROM lancamento WHERE id = ?", String.class,
                id);
    }

    private Instant apagarEmDe(long id) {
        Timestamp t = jdbc.queryForObject("SELECT comprovante_apagar_em FROM lancamento WHERE id = ?",
                Timestamp.class, id);
        return t == null ? null : t.toInstant();
    }

    @Test
    void enviarGuardaSemMiniaturaNemMetadadosEMarcaPagamentoInformado() throws Exception {
        long id = umaTaxaDaMaria();

        String arquivo = lerCampo(enviar(comprovante(id), token, print(2000, 1500)).andExpect(status().isOk())
                .andExpect(jsonPath("$.comprovanteId").exists())
                .andExpect(jsonPath("$.informadoEm").exists()), "$.comprovanteId");

        assertThat(comprovanteIdDe(id)).isEqualTo(arquivo);
        assertThat(jdbc.queryForObject("SELECT estado FROM lancamento WHERE id = ?", String.class, id))
                .isEqualTo("EM_ABERTO");
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em IS NOT NULL FROM lancamento WHERE id = ?",
                Boolean.class, id)).isTrue();
        assertThat(apagarEmDe(id)).isNull();
        assertThat(jdbc.queryForObject("SELECT finalidade FROM arquivo", String.class)).isEqualTo("COMPROVANTE");
        assertThat(jdbc.queryForObject("SELECT miniatura IS NULL FROM arquivo", Boolean.class)).isTrue();

        byte[] servido = buscar(comprovante(id), token).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(servido, StandardCharsets.ISO_8859_1)).doesNotContain("Exif", "GPS");
        assertThat(ImageIO.read(new ByteArrayInputStream(servido)).getWidth()).isEqualTo(1280);
        buscar("/api/v1/feirante/lancamentos", token).andExpect(jsonPath("$[0].comprovanteId").value(arquivo));
    }

    @Test
    void trocarApagaOAntigoERemoverMantemOInforme() throws Exception {
        long id = umaTaxaDaMaria();
        postar("/api/v1/feirante/lancamentos/" + id + "/pagamento-informado", token, "{}")
                .andExpect(status().isOk());
        Timestamp informado = jdbc.queryForObject("SELECT pagamento_informado_em FROM lancamento WHERE id = ?",
                Timestamp.class, id);
        String primeiro = lerCampo(enviar(comprovante(id), token, print(400, 800)), "$.comprovanteId");

        relogio.avancar(Duration.ofHours(1));
        token = tokenFeirante(TEL, "483915");
        String segundo = lerCampo(enviar(comprovante(id), token, print(500, 900)).andExpect(status().isOk()),
                "$.comprovanteId");
        assertThat(segundo).isNotEqualTo(primeiro);
        assertThat(contar("arquivo")).as("a troca apaga o print antigo").isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em FROM lancamento WHERE id = ?",
                Timestamp.class, id)).as("o primeiro informe fica").isEqualTo(informado);

        apagar(comprovante(id), token).andExpect(status().isOk())
                .andExpect(jsonPath("$.comprovanteId").doesNotExist())
                .andExpect(jsonPath("$.informadoEm").exists());
        assertThat(contar("arquivo")).isZero();
        assertThat(comprovanteIdDe(id)).isNull();
        assertThat(jdbc.queryForObject("SELECT pagamento_informado_em FROM lancamento WHERE id = ?",
                Timestamp.class, id)).isEqualTo(informado);
        buscar(comprovante(id), token).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Comprovante não encontrado."));
        apagar(comprovante(id), token).andExpect(status().isOk());
    }

    @Test
    void recusaOQueNaoEImagemEOQuePassaDoLimiteSemMexerNoAtual() throws Exception {
        long id = umaTaxaDaMaria();
        String atual = lerCampo(enviar(comprovante(id), token, print(300, 600)), "$.comprovanteId");

        enviar(comprovante(id), token, "não sou um print".getBytes(StandardCharsets.UTF_8))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codigo").value("FOTO_INVALIDA"));
        byte[] grandeDemais = new byte[1_048_577];
        grandeDemais[0] = (byte) 0xFF;
        grandeDemais[1] = (byte) 0xD8;
        grandeDemais[2] = (byte) 0xFF;
        enviar(comprovante(id), token, grandeDemais).andExpect(status().is(413))
                .andExpect(jsonPath("$.codigo").value("FOTO_GRANDE_DEMAIS"));

        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(comprovanteIdDe(id)).isEqualTo(atual);
    }

    @Test
    void pagoECanceladoNaoAceitamEnviarNemRemover() throws Exception {
        long pago = umaTaxaDaMaria();
        long cancelado = avulsa(maria, "30", hoje().plusDays(5));
        String doPago = lerCampo(enviar(comprovante(pago), token, print(300, 600)), "$.comprovanteId");
        baixar(pago, hoje().toString(), "PIX").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + cancelado + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());

        enviar(comprovante(pago), token, print(300, 600)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("LANCAMENTO_JA_PAGO"))
                .andExpect(jsonPath("$.detail").value("Esta cobrança já foi paga. Não precisa enviar o comprovante."));
        enviar(comprovante(cancelado), token, print(300, 600)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail")
                        .value("Esta cobrança foi cancelada. Não precisa enviar o comprovante."));
        apagar(comprovante(pago), token).andExpect(status().isConflict()).andExpect(jsonPath("$.detail")
                .value("Esta cobrança já foi conferida. O comprovante não pode mais ser mudado."));
        apagar(comprovante(cancelado), token).andExpect(status().isConflict());

        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(comprovanteIdDe(pago)).isEqualTo(doPago);
        assertThat(comprovanteIdDe(cancelado)).isNull();
        buscar(comprovante(pago), token).andExpect(status().isOk());
    }

    @Test
    void soODonoEADiretoriaVeem() throws Exception {
        long id = umaTaxaDaMaria();
        String arquivo = lerCampo(enviar(comprovante(id), token, print(300, 600)), "$.comprovanteId");
        long jose = cadastrar("José", "11987654322", "483915");
        String doJose = tokenFeirante("11987654322", "483915");
        long doOutro = avulsa(jose, "10", hoje().plusDays(3));

        enviar(comprovante(id), doJose, print(300, 600)).andExpect(status().isNotFound());
        apagar(comprovante(id), doJose).andExpect(status().isNotFound());
        buscar(comprovante(id), doJose).andExpect(status().isNotFound());
        enviar(comprovante(9999), token, print(300, 600)).andExpect(status().isNotFound());
        buscar(comprovante(doOutro), token).andExpect(status().isNotFound());

        enviar(comprovante(id), null, print(300, 600)).andExpect(status().isUnauthorized());
        buscar(comprovante(id), null).andExpect(status().isUnauthorized());
        buscar(daDiretoria(id), null).andExpect(status().isUnauthorized());
        enviar(comprovante(id), tokenDiretoria(), print(300, 600)).andExpect(status().isForbidden());
        buscar(comprovante(id), tokenDiretoria()).andExpect(status().isForbidden());
        buscar(daDiretoria(id), token).andExpect(status().isForbidden());

        buscar(IMAGENS + arquivo, null).andExpect(status().isNotFound());
        buscar(IMAGENS + arquivo + "/miniatura", null).andExpect(status().isNotFound());

        assertThat(comprovanteIdDe(id)).isEqualTo(arquivo);
        assertThat(comprovanteIdDe(doOutro)).isNull();
    }

    @Test
    void diretoriaVeOComprovanteEALista() throws Exception {
        long id = umaTaxaDaMaria();
        long semPrint = avulsa(maria, "30", hoje().plusDays(5));
        String arquivo = lerCampo(enviar(comprovante(id), token, print(300, 600)), "$.comprovanteId");

        buscar(daDiretoria(id), tokenDiretoria()).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "no-store"));
        buscar(daDiretoria(semPrint), tokenDiretoria()).andExpect(status().isNotFound());
        buscar(daDiretoria(9999), tokenDiretoria()).andExpect(status().isNotFound());
        buscar(ADMIN + "/lancamentos?associadoId=" + maria, tokenDiretoria()).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == " + id + ")].comprovanteId").value(arquivo))
                .andExpect(jsonPath("$.content[?(@.id == " + semPrint + ")].comprovanteId").isEmpty());
        buscar(ADMIN + "/lancamentos?pagamentoInformado=true", tokenDiretoria())
                .andExpect(jsonPath("$.content[0].id").value(id));
    }

    @Test
    void baixaECancelamentoMarcamOPrazoEEstornoLimpa() throws Exception {
        long id = umaTaxaDaMaria();
        long cancelado = avulsa(maria, "30", hoje().plusDays(5));
        long semPrint = avulsa(maria, "40", hoje().plusDays(5));
        enviar(comprovante(id), token, print(300, 600)).andExpect(status().isOk());
        enviar(comprovante(cancelado), token, print(300, 600)).andExpect(status().isOk());

        baixar(id, hoje().toString(), "PIX").andExpect(status().isOk())
                .andExpect(jsonPath("$.comprovanteId").exists());
        Instant esperado = relogio.instant().plus(Duration.ofDays(90));
        assertThat(apagarEmDe(id)).isCloseTo(esperado, within(1, ChronoUnit.MINUTES));
        postar(ADMIN + "/lancamentos/" + cancelado + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        assertThat(apagarEmDe(cancelado)).isCloseTo(esperado, within(1, ChronoUnit.MINUTES));
        baixar(semPrint, hoje().toString(), "DINHEIRO").andExpect(status().isOk());
        assertThat(apagarEmDe(semPrint)).as("sem comprovante não há prazo").isNull();

        postar(ADMIN + "/lancamentos/" + id + "/estorno", tokenDiretoria(), "{\"motivo\":\"Pix devolvido\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EM_ABERTO"))
                .andExpect(jsonPath("$.comprovanteId").exists());
        assertThat(apagarEmDe(id)).isNull();
        assertThat(comprovanteIdDe(id)).isNotNull();
        apagar(comprovante(id), token).andExpect(status().isOk());
        assertThat(comprovanteIdDe(id)).isNull();
    }

    private ResultActions enviar(String url, String tokenDe, byte[] corpo) throws Exception {
        var pedido = put(url).contentType(MediaType.IMAGE_JPEG).content(corpo);
        if (tokenDe != null) {
            pedido.header("Authorization", "Bearer " + tokenDe);
        }
        return mvc.perform(pedido);
    }

    /** Print de tela em JPEG com um bloco EXIF de localização, como sai de alguns celulares. */
    static byte[] print(int largura, int altura) throws IOException {
        BufferedImage imagem = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = imagem.createGraphics();
        g.setPaint(new java.awt.GradientPaint(0, 0, Color.WHITE, largura, altura, Color.BLUE));
        g.fillRect(0, 0, largura, altura);
        g.dispose();
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        ImageIO.write(imagem, "jpeg", jpeg);
        byte[] bytes = jpeg.toByteArray();
        byte[] exif = "Exif\0\0MM\0*GPSLatitude=-15.7939".getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        saida.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0, (byte) (exif.length + 2)});
        saida.writeBytes(exif);
        saida.write(bytes, 2, bytes.length - 2);
        return saida.toByteArray();
    }
}
