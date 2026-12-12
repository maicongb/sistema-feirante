package br.org.associacaofeirantes.arquivo.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Random;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

/** F2-S3, critérios 1 e 2: a foto regravada não leva metadados, cabe nos tamanhos e o que não é foto fica de fora. */
class RegravadorDeImagemTest {

    @Test
    void fotoGrandeComLocalizacaoSaiReduzidaESemMetadados() throws IOException {
        byte[] original = comExif(jpeg(ruido(4000, 3000), "jpeg"));
        assertThat(new String(original, StandardCharsets.ISO_8859_1)).contains("Exif", "GPS");

        RegravadorDeImagem.Regravada foto = RegravadorDeImagem.regravar(original).orElseThrow();

        BufferedImage grande = ler(foto.grande());
        BufferedImage miniatura = ler(foto.miniatura());
        assertThat(grande.getWidth()).isEqualTo(1280);
        assertThat(grande.getHeight()).isEqualTo(960);
        assertThat(miniatura.getWidth()).isEqualTo(320);
        assertThat(miniatura.getHeight()).isEqualTo(240);
        assertThat(foto.grande().length).isLessThanOrEqualTo(RegravadorDeImagem.BYTES_MAXIMOS_DA_GRANDE);
        for (byte[] regravada : new byte[][] {foto.grande(), foto.miniatura()}) {
            String texto = new String(regravada, StandardCharsets.ISO_8859_1);
            assertThat(texto).doesNotContain("Exif", "GPS");
        }
    }

    @Test
    void fotoEmPeMantemAProporcao() throws IOException {
        RegravadorDeImagem.Regravada foto = RegravadorDeImagem.regravar(jpeg(ruido(900, 1600), "jpeg"))
                .orElseThrow();
        assertThat(ler(foto.grande()).getHeight()).isEqualTo(1280);
        assertThat(ler(foto.grande()).getWidth()).isEqualTo(720);
        assertThat(ler(foto.miniatura()).getHeight()).isEqualTo(320);
    }

    @Test
    void fotoPequenaNaoAumenta() throws IOException {
        RegravadorDeImagem.Regravada foto = RegravadorDeImagem.regravar(jpeg(ruido(100, 50), "jpeg"))
                .orElseThrow();
        assertThat(ler(foto.grande()).getWidth()).isEqualTo(100);
        assertThat(ler(foto.miniatura()).getWidth()).isEqualTo(100);
    }

    @Test
    void pngComTransparenciaViraJpegComFundoBranco() throws IOException {
        byte[] png = jpeg(new BufferedImage(200, 100, BufferedImage.TYPE_INT_ARGB), "png");
        RegravadorDeImagem.Regravada foto = RegravadorDeImagem.regravar(png).orElseThrow();
        assertThat(RegravadorDeImagem.formato(foto.grande())).contains("jpeg");
        BufferedImage grande = ler(foto.grande());
        int rgb = grande.getRGB(10, 10) & 0xFFFFFF;
        assertThat((rgb >> 16) & 0xFF).isGreaterThan(245);
        assertThat(rgb & 0xFF).isGreaterThan(245);
    }

    @Test
    void recusaOQueNaoEFoto() throws IOException {
        assertThat(RegravadorDeImagem.regravar("isto não é uma foto".getBytes(StandardCharsets.UTF_8))).isEmpty();
        assertThat(RegravadorDeImagem.regravar(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3, 4, 5}))
                .as("começo de JPEG seguido de lixo").isEmpty();
        assertThat(RegravadorDeImagem.regravar(jpeg(new BufferedImage(10, 10, BufferedImage.TYPE_INT_RGB), "gif")))
                .as("GIF").isEmpty();
        byte[] png = jpeg(new BufferedImage(50, 50, BufferedImage.TYPE_INT_RGB), "png");
        assertThat(RegravadorDeImagem.regravar(Arrays.copyOf(png, 40))).as("PNG cortado").isEmpty();
        assertThat(RegravadorDeImagem.regravar("%PDF-1.7\n".getBytes(StandardCharsets.US_ASCII))).as("PDF").isEmpty();
        assertThat(RegravadorDeImagem.regravar(new byte[0])).isEmpty();
    }

    @Test
    void recusaDimensaoAbsurdaAntesDeAbrirAImagem() throws IOException {
        byte[] larga = jpeg(new BufferedImage(RegravadorDeImagem.LADO_MAXIMO_DO_ORIGINAL + 1, 10,
                BufferedImage.TYPE_INT_RGB), "png");
        assertThat(RegravadorDeImagem.regravar(larga)).isEmpty();
    }

    private static BufferedImage ruido(int largura, int altura) {
        BufferedImage imagem = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Random sorteio = new Random(7);
        for (int y = 0; y < altura; y++) {
            for (int x = 0; x < largura; x++) {
                imagem.setRGB(x, y, sorteio.nextInt());
            }
        }
        return imagem;
    }

    private static byte[] jpeg(BufferedImage imagem, String formato) throws IOException {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        assertThat(ImageIO.write(imagem, formato, saida)).isTrue();
        return saida.toByteArray();
    }

    /** Põe um bloco EXIF (APP1) com uma "localização" logo depois do início do JPEG, como a câmera do celular. */
    static byte[] comExif(byte[] jpeg) {
        byte[] exif = "Exif\0\0MM\0*GPSLatitude=-15.7939;GPSLongitude=-47.8828".getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        saida.write(0xFF);
        saida.write(0xD8);
        saida.write(0xFF);
        saida.write(0xE1);
        int tamanho = exif.length + 2;
        saida.write(tamanho >> 8);
        saida.write(tamanho & 0xFF);
        saida.writeBytes(exif);
        saida.write(jpeg, 2, jpeg.length - 2);
        return saida.toByteArray();
    }

    private static BufferedImage ler(byte[] bytes) throws IOException {
        return ImageIO.read(new ByteArrayInputStream(bytes));
    }
}
