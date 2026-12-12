package br.org.associacaofeirantes.arquivo.service;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Iterator;
import java.util.Locale;
import java.util.Optional;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;

/**
 * Regrava a foto no servidor (F2-S3, ADR-16). Só abre JPEG e PNG, reconhecidos pelos primeiros bytes; confere as
 * dimensões antes de decodificar (imagem que explode a memória); desenha em RGB sobre fundo branco e grava um
 * JPEG novo. O JPEG novo não leva nenhum metadado do original (localização, aparelho, data).
 */
final class RegravadorDeImagem {

    static final int LADO_GRANDE = 1280;
    static final int LADO_MINIATURA = 320;
    static final int LADO_MAXIMO_DO_ORIGINAL = 6000;
    static final long PIXELS_MAXIMOS_DO_ORIGINAL = 24_000_000L;
    /** A grande fica com até 300 KB, como o aparelho manda (critério 1 da F2-S3), baixando a qualidade aos poucos. */
    static final int BYTES_MAXIMOS_DA_GRANDE = 300 * 1024;
    private static final float[] QUALIDADES_DA_GRANDE = {0.82f, 0.72f, 0.62f, 0.52f, 0.42f};
    private static final float QUALIDADE_MINIATURA = 0.75f;

    static {
        ImageIO.setUseCache(false);
    }

    private RegravadorDeImagem() {
    }

    record Regravada(byte[] grande, byte[] miniatura) {
    }

    /** Vazio quando não é uma foto que dê para usar; a mensagem fica com quem chamou. */
    static Optional<Regravada> regravar(byte[] original) {
        Optional<String> formato = formato(original);
        if (formato.isEmpty()) {
            return Optional.empty();
        }
        try {
            BufferedImage imagem = ler(original, formato.get());
            if (imagem == null) {
                return Optional.empty();
            }
            return Optional.of(new Regravada(
                    grande(reduzir(imagem, LADO_GRANDE)),
                    jpeg(reduzir(imagem, LADO_MINIATURA), QUALIDADE_MINIATURA)));
        } catch (IOException | RuntimeException e) {
            return Optional.empty();
        }
    }

    /** {@code jpeg} ou {@code png} pela assinatura do conteúdo, nunca pelo nome nem pelo tipo informado. */
    static Optional<String> formato(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return Optional.of("jpeg");
        }
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
        if (b.length >= png.length) {
            for (int i = 0; i < png.length; i++) {
                if (b[i] != png[i]) {
                    return Optional.empty();
                }
            }
            return Optional.of("png");
        }
        return Optional.empty();
    }

    private static BufferedImage ler(byte[] original, String formato) throws IOException {
        try (ImageInputStream entrada = ImageIO.createImageInputStream(new ByteArrayInputStream(original))) {
            Iterator<ImageReader> leitores = ImageIO.getImageReaders(entrada);
            while (leitores.hasNext()) {
                ImageReader leitor = leitores.next();
                if (!leitor.getFormatName().toLowerCase(Locale.ROOT).contains(formato)) {
                    continue;
                }
                try {
                    leitor.setInput(entrada, true, true);
                    long largura = leitor.getWidth(0);
                    long altura = leitor.getHeight(0);
                    if (largura < 1 || altura < 1 || largura > LADO_MAXIMO_DO_ORIGINAL
                            || altura > LADO_MAXIMO_DO_ORIGINAL || largura * altura > PIXELS_MAXIMOS_DO_ORIGINAL) {
                        return null;
                    }
                    return leitor.read(0);
                } finally {
                    leitor.dispose();
                }
            }
            return null;
        }
    }

    /** Reduz até o lado maior caber em {@code lado}, em passos de metade para não serrilhar; nunca aumenta. */
    static BufferedImage reduzir(BufferedImage origem, int lado) {
        int maior = Math.max(origem.getWidth(), origem.getHeight());
        double escala = maior > lado ? (double) lado / maior : 1.0;
        int largura = Math.max(1, (int) Math.round(origem.getWidth() * escala));
        int altura = Math.max(1, (int) Math.round(origem.getHeight() * escala));
        BufferedImage atual = origem;
        int w = origem.getWidth();
        int h = origem.getHeight();
        while (w / 2 >= largura && h / 2 >= altura) {
            w /= 2;
            h /= 2;
            atual = desenhar(atual, w, h);
        }
        return desenhar(atual, largura, altura);
    }

    /** Sempre devolve RGB sobre fundo branco: transparência do PNG vira branco, e o JPEG não aceita alfa. */
    private static BufferedImage desenhar(BufferedImage origem, int largura, int altura) {
        BufferedImage destino = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = destino.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, largura, altura);
            g.drawImage(origem, 0, 0, largura, altura, null);
        } finally {
            g.dispose();
        }
        return destino;
    }

    private static byte[] grande(BufferedImage imagem) throws IOException {
        byte[] resultado = null;
        for (float qualidade : QUALIDADES_DA_GRANDE) {
            resultado = jpeg(imagem, qualidade);
            if (resultado.length <= BYTES_MAXIMOS_DA_GRANDE) {
                break;
            }
        }
        return resultado;
    }

    private static byte[] jpeg(BufferedImage imagem, float qualidade) throws IOException {
        ImageWriter escritor = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (ImageOutputStream destino = ImageIO.createImageOutputStream(saida)) {
            ImageWriteParam parametros = escritor.getDefaultWriteParam();
            parametros.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            parametros.setCompressionQuality(qualidade);
            escritor.setOutput(destino);
            escritor.write(null, new IIOImage(imagem, null, null), parametros);
        } finally {
            escritor.dispose();
        }
        return saida.toByteArray();
    }
}
