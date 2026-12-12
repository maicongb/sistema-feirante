package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** F2-S3 (US-43, US-44): foto do produto e da banca, do envio do feirante à entrega pública da vitrine. */
class FotoIT extends IntegracaoBase {

    private static final String PRODUTOS = "/api/v1/feirante/produtos/";
    private static final String FOTO_DA_BANCA = "/api/v1/feirante/banca/foto";
    private static final String IMAGENS = "/api/v1/public/imagens/";

    private long associadoMaria;
    private String maria;
    private long tomate;
    private long bancaId;

    private void mariaComTomate() throws Exception {
        associadoMaria = cadastrar("Maria", "11987654321", "483915");
        maria = tokenFeirante("11987654321", "483915");
        tomate = cadastrarProduto(maria, "Tomate", categoria("Hortifrúti"));
        bancaId = Long.parseLong(lerCampo(buscar("/api/v1/feirante/banca", maria), "$.id"));
    }

    @Test
    void colocaTrocaERemoveAFotoDoProduto() throws Exception {
        mariaComTomate();
        String primeira = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(2000, 1500))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(tomate))
                .andExpect(jsonPath("$.nome").value("Tomate")), "$.fotoId");
        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT finalidade FROM arquivo", String.class)).isEqualTo("FOTO_PRODUTO");

        byte[] servida = buscar(IMAGENS + primeira, null).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "public, max-age=86400"))
                .andExpect(header().exists("ETag"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(servida.length).isLessThan(300 * 1024);
        assertThat(new String(servida, StandardCharsets.ISO_8859_1)).doesNotContain("Exif", "GPS");
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(servida)).getWidth()).isEqualTo(1280);
        byte[] miniatura = buscar(IMAGENS + primeira + "/miniatura", null).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(miniatura)).getWidth()).isEqualTo(320);
        buscar(PRODUTOS + tomate + "/foto", maria).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "no-store"));

        String segunda = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(800, 600))
                .andExpect(status().isOk()), "$.fotoId");
        assertThat(segunda).isNotEqualTo(primeira);
        assertThat(contar("arquivo")).as("a troca apaga a foto antiga").isEqualTo(1);
        buscar(IMAGENS + primeira, null).andExpect(status().isNotFound());
        buscar("/api/v1/feirante/produtos", maria).andExpect(jsonPath("$[0].fotoId").value(segunda));

        apagar(PRODUTOS + tomate + "/foto", maria).andExpect(status().isOk())
                .andExpect(jsonPath("$.fotoId").doesNotExist());
        assertThat(contar("arquivo")).isZero();
        buscar(IMAGENS + segunda, null).andExpect(status().isNotFound());
        buscar(PRODUTOS + tomate + "/foto", maria).andExpect(status().isNotFound());
        apagar(PRODUTOS + tomate + "/foto", maria).andExpect(status().isOk());
    }

    @Test
    void fotoDaBancaAparecePublicaEnquantoABancaEstaNaVitrine() throws Exception {
        mariaComTomate();
        String fotoDaBanca = lerCampo(enviar(FOTO_DA_BANCA, maria, foto(1600, 900)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(bancaId))
                .andExpect(jsonPath("$.visivelNaVitrine").value(true)), "$.fotoId");
        String fotoDoTomate = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(600, 600)), "$.fotoId");
        buscar("/api/v1/feirante/banca", maria).andExpect(jsonPath("$.fotoId").value(fotoDaBanca));

        buscar("/api/v1/public/bancas/" + bancaId, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.fotoId").value(fotoDaBanca))
                .andExpect(jsonPath("$.produtos[0].fotoId").value(fotoDoTomate));
        buscar("/api/v1/public/bancas", null).andExpect(jsonPath("$.content[0].fotoId").value(fotoDaBanca));
        buscar("/api/v1/public/produtos", null).andExpect(jsonPath("$.content[0].fotoId").value(fotoDoTomate));
        buscar(IMAGENS + fotoDaBanca, null).andExpect(status().isOk());
        buscar(IMAGENS + fotoDoTomate + "/miniatura", null).andExpect(status().isOk());

        // Banca fora da vitrine (RN-STA-05): as fotos somem do endereço público, e o feirante ainda vê as dele.
        mudarStatus(associadoMaria, "suspenso").andExpect(status().isOk());
        buscar(IMAGENS + fotoDaBanca, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Foto não encontrada."))
                .andExpect(header().string("Cache-Control", "no-store"));
        buscar(IMAGENS + fotoDoTomate + "/miniatura", null).andExpect(status().isNotFound());
        buscar(FOTO_DA_BANCA, maria).andExpect(status().isOk());

        mudarStatus(associadoMaria, "ativo").andExpect(status().isOk());
        buscar(IMAGENS + fotoDaBanca, null).andExpect(status().isOk());

        apagar(FOTO_DA_BANCA, maria).andExpect(status().isOk()).andExpect(jsonPath("$.fotoId").doesNotExist());
        buscar(IMAGENS + fotoDaBanca, null).andExpect(status().isNotFound());
        assertThat(contar("arquivo")).isEqualTo(1);
    }

    @Test
    void removerOProdutoApagaAFotoDele() throws Exception {
        mariaComTomate();
        String fotoId = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(300, 200)), "$.fotoId");
        apagar(PRODUTOS + tomate, maria).andExpect(status().isNoContent());
        assertThat(contar("arquivo")).isZero();
        buscar(IMAGENS + fotoId, null).andExpect(status().isNotFound());
        enviar(PRODUTOS + tomate + "/foto", maria, foto(300, 200)).andExpect(status().isNotFound());
    }

    @Test
    void recusaOQueNaoEFotoEOQuePassaDoLimiteSemMexerNaFotoAtual() throws Exception {
        mariaComTomate();
        String atual = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(300, 200)), "$.fotoId");

        enviar(PRODUTOS + tomate + "/foto", maria, "não sou uma foto".getBytes(StandardCharsets.UTF_8))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("FOTO_INVALIDA"))
                .andExpect(jsonPath("$.detail").value("Esse arquivo não é uma foto. Escolha uma foto JPG ou PNG."));
        byte[] gif = imagem(new BufferedImage(20, 20, BufferedImage.TYPE_INT_RGB), "gif");
        enviar(FOTO_DA_BANCA, maria, gif).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("FOTO_INVALIDA"));
        enviar(PRODUTOS + tomate + "/foto", maria, new byte[0]).andExpect(status().isBadRequest());

        byte[] grandeDemais = new byte[1_048_577];
        grandeDemais[0] = (byte) 0xFF;
        grandeDemais[1] = (byte) 0xD8;
        grandeDemais[2] = (byte) 0xFF;
        enviar(PRODUTOS + tomate + "/foto", maria, grandeDemais).andExpect(status().is(413))
                .andExpect(jsonPath("$.codigo").value("FOTO_GRANDE_DEMAIS"));

        assertThat(contar("arquivo")).isEqualTo(1);
        buscar("/api/v1/feirante/produtos", maria).andExpect(jsonPath("$[0].fotoId").value(atual));
        buscar("/api/v1/feirante/banca", maria).andExpect(jsonPath("$.fotoId").doesNotExist());
    }

    @Test
    void feiranteNaoMexeNaFotoDeProdutoDeOutraBanca() throws Exception {
        mariaComTomate();
        String fotoDaMaria = lerCampo(enviar(PRODUTOS + tomate + "/foto", maria, foto(300, 200)), "$.fotoId");
        cadastrar("João", "11911112222", "483915");
        String joao = tokenFeirante("11911112222", "483915");

        enviar(PRODUTOS + tomate + "/foto", joao, foto(300, 200)).andExpect(status().isNotFound());
        apagar(PRODUTOS + tomate + "/foto", joao).andExpect(status().isNotFound());
        buscar(PRODUTOS + tomate + "/foto", joao).andExpect(status().isNotFound());

        assertThat(contar("arquivo")).isEqualTo(1);
        buscar("/api/v1/feirante/produtos", maria).andExpect(jsonPath("$[0].fotoId").value(fotoDaMaria));
    }

    @Test
    void acessoAsRotasDeFoto() throws Exception {
        mariaComTomate();
        enviar(FOTO_DA_BANCA, null, foto(100, 100)).andExpect(status().isUnauthorized());
        enviar(FOTO_DA_BANCA, tokenDiretoria(), foto(100, 100)).andExpect(status().isForbidden());
        buscar(IMAGENS + "nao-e-um-id", null).andExpect(status().isNotFound());
        buscar(IMAGENS + UUID.randomUUID(), null).andExpect(status().isNotFound());
        buscar(IMAGENS + UUID.randomUUID() + "/miniatura", null).andExpect(status().isNotFound());
        assertThat(contar("arquivo")).isZero();
    }

    private ResultActions enviar(String url, String token, byte[] corpo) throws Exception {
        var pedido = put(url).contentType(MediaType.IMAGE_JPEG).content(corpo);
        if (token != null) {
            pedido.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(pedido);
    }

    /** JPEG com um bloco EXIF de localização, como sai da câmera do celular. */
    private static byte[] foto(int largura, int altura) throws IOException {
        BufferedImage imagem = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = imagem.createGraphics();
        g.setPaint(new java.awt.GradientPaint(0, 0, Color.RED, largura, altura, Color.GREEN));
        g.fillRect(0, 0, largura, altura);
        g.dispose();
        byte[] jpeg = imagem(imagem, "jpeg");
        byte[] exif = "Exif\0\0MM\0*GPSLatitude=-15.7939".getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        saida.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0, (byte) (exif.length + 2)});
        saida.writeBytes(exif);
        saida.write(jpeg, 2, jpeg.length - 2);
        return saida.toByteArray();
    }

    private static byte[] imagem(BufferedImage imagem, String formato) throws IOException {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        ImageIO.write(imagem, formato, saida);
        return saida.toByteArray();
    }
}
