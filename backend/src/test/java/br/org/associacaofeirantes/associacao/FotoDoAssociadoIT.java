package br.org.associacaofeirantes.associacao;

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
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** F2-S5 (US-07, DF-8): a Diretoria põe a foto do associado, e só ele a vê, na carteirinha. Nunca é pública. */
class FotoDoAssociadoIT extends IntegracaoBase {

    private static final String ASSOCIADOS = "/api/v1/admin/associados/";
    private static final String CARTEIRINHA = "/api/v1/feirante/carteirinha";
    private static final String FOTO_DA_CARTEIRINHA = CARTEIRINHA + "/foto";
    private static final String IMAGENS = "/api/v1/public/imagens/";

    @Test
    void diretoriaColocaTrocaERemoveEOFeiranteVeNaCarteirinha() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        String diretoria = tokenDiretoria();
        String feirante = tokenFeirante("11987654321", "483915");
        buscar(ASSOCIADOS + maria, diretoria).andExpect(jsonPath("$.fotoId").doesNotExist());
        buscar(CARTEIRINHA, feirante).andExpect(jsonPath("$.fotoId").doesNotExist());
        buscar(FOTO_DA_CARTEIRINHA, feirante).andExpect(status().isNotFound());

        String primeira = lerCampo(enviar(maria, diretoria, foto(1200, 1600)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(maria))
                .andExpect(jsonPath("$.nome").value("Maria")), "$.fotoId");
        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT finalidade FROM arquivo", String.class)).isEqualTo("FOTO_ASSOCIADO");
        buscar(ASSOCIADOS + maria, diretoria).andExpect(jsonPath("$.fotoId").value(primeira));

        byte[] naFicha = buscar(ASSOCIADOS + maria + "/foto", diretoria).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(ImageIO.read(new ByteArrayInputStream(naFicha)).getHeight()).as("a miniatura (C-2)")
                .isEqualTo(320);
        assertThat(new String(naFicha, StandardCharsets.ISO_8859_1)).doesNotContain("Exif", "GPS");

        buscar(CARTEIRINHA, feirante).andExpect(status().isOk()).andExpect(jsonPath("$.fotoId").value(primeira));
        byte[] naCarteirinha = buscar(FOTO_DA_CARTEIRINHA, feirante).andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_JPEG))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(naCarteirinha).isEqualTo(naFicha);

        // Nunca pública (DF-8): o endereço da vitrine não serve a foto do associado.
        buscar(IMAGENS + primeira, null).andExpect(status().isNotFound());
        buscar(IMAGENS + primeira + "/miniatura", null).andExpect(status().isNotFound());

        String segunda = lerCampo(enviar(maria, diretoria, foto(600, 800)).andExpect(status().isOk()), "$.fotoId");
        assertThat(segunda).isNotEqualTo(primeira);
        assertThat(contar("arquivo")).as("a troca apaga a foto antiga").isEqualTo(1);
        buscar(CARTEIRINHA, feirante).andExpect(jsonPath("$.fotoId").value(segunda));

        apagar(ASSOCIADOS + maria + "/foto", diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(maria))
                .andExpect(jsonPath("$.fotoId").doesNotExist());
        assertThat(contar("arquivo")).isZero();
        buscar(CARTEIRINHA, feirante).andExpect(jsonPath("$.fotoId").doesNotExist());
        buscar(FOTO_DA_CARTEIRINHA, feirante).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Foto não encontrada."));
        buscar(ASSOCIADOS + maria + "/foto", diretoria).andExpect(status().isNotFound());
        apagar(ASSOCIADOS + maria + "/foto", diretoria).andExpect(status().isOk());

        // Auditoria (C-4): quem pôs, trocou e tirou, sem nada da imagem; tirar sem foto não registra.
        List<String> acoes = jdbc.queryForList("SELECT acao FROM auditoria WHERE entidade = 'associado'"
                + " AND acao LIKE 'FOTO_%' ORDER BY id", String.class);
        assertThat(acoes).containsExactly("FOTO_COLOCADA", "FOTO_COLOCADA", "FOTO_REMOVIDA");
        List<String> detalhes = jdbc.queryForList("SELECT detalhe::text FROM auditoria WHERE acao LIKE 'FOTO_%'"
                + " ORDER BY id", String.class);
        assertThat(detalhes.get(0)).contains("\"troca\": false");
        assertThat(detalhes.get(1)).contains("\"troca\": true");
        assertThat(String.join(" ", detalhes)).doesNotContain(primeira, segunda);
    }

    @Test
    void cadaFeiranteVeSoAPropriaFotoESoADiretoriaMexe() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        cadastrar("José", "11987654322", "483915");
        String diretoria = tokenDiretoria();
        String tokenMaria = tokenFeirante("11987654321", "483915");
        String tokenJose = tokenFeirante("11987654322", "483915");
        enviar(maria, diretoria, foto(300, 400)).andExpect(status().isOk());

        buscar(FOTO_DA_CARTEIRINHA, tokenJose).andExpect(status().isNotFound());
        buscar(FOTO_DA_CARTEIRINHA + "?associadoId=" + maria, tokenJose).andExpect(status().isNotFound());
        buscar(FOTO_DA_CARTEIRINHA, null).andExpect(status().isUnauthorized());
        buscar(FOTO_DA_CARTEIRINHA, diretoria).andExpect(status().isForbidden());

        enviar(maria, tokenMaria, foto(300, 400)).andExpect(status().isForbidden());
        apagar(ASSOCIADOS + maria + "/foto", tokenMaria).andExpect(status().isForbidden());
        buscar(ASSOCIADOS + maria + "/foto", tokenMaria).andExpect(status().isForbidden());
        enviar(maria, null, foto(300, 400)).andExpect(status().isUnauthorized());

        enviar(999_999, diretoria, foto(300, 400)).andExpect(status().isNotFound());
        apagar(ASSOCIADOS + 999_999 + "/foto", diretoria).andExpect(status().isNotFound());
        buscar(ASSOCIADOS + 999_999 + "/foto", diretoria).andExpect(status().isNotFound());

        assertThat(contar("arquivo")).isEqualTo(1);
        buscar(FOTO_DA_CARTEIRINHA, tokenMaria).andExpect(status().isOk());
    }

    @Test
    void recusaOQueNaoEFotoEOQuePassaDoLimiteSemMexerNaFotoAtual() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        String diretoria = tokenDiretoria();
        String atual = lerCampo(enviar(maria, diretoria, foto(300, 400)), "$.fotoId");

        enviar(maria, diretoria, "não sou uma foto".getBytes(StandardCharsets.UTF_8))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("FOTO_INVALIDA"));
        enviar(maria, diretoria, new byte[0]).andExpect(status().isBadRequest());
        byte[] grandeDemais = new byte[1_048_577];
        grandeDemais[0] = (byte) 0xFF;
        grandeDemais[1] = (byte) 0xD8;
        grandeDemais[2] = (byte) 0xFF;
        enviar(maria, diretoria, grandeDemais).andExpect(status().is(413))
                .andExpect(jsonPath("$.codigo").value("FOTO_GRANDE_DEMAIS"));

        assertThat(contar("arquivo")).isEqualTo(1);
        buscar(ASSOCIADOS + maria, diretoria).andExpect(jsonPath("$.fotoId").value(atual));
    }

    /** C-7: a foto é para identificar na feira; suspenso ou inadimplente, a carteirinha continua com ela. */
    @Test
    void suspensoContinuaVendoAFoto() throws Exception {
        long maria = cadastrar("Maria", "11987654321", "483915");
        String feirante = tokenFeirante("11987654321", "483915");
        String fotoId = lerCampo(enviar(maria, tokenDiretoria(), foto(300, 400)), "$.fotoId");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());

        buscar(CARTEIRINHA, feirante).andExpect(jsonPath("$.status").value("suspenso"))
                .andExpect(jsonPath("$.fotoId").value(fotoId));
        buscar(FOTO_DA_CARTEIRINHA, feirante).andExpect(status().isOk());
        buscar(IMAGENS + fotoId, null).andExpect(status().isNotFound());
    }

    private ResultActions enviar(long associadoId, String token, byte[] corpo) throws Exception {
        var pedido = put(ASSOCIADOS + associadoId + "/foto").contentType(MediaType.IMAGE_JPEG).content(corpo);
        if (token != null) {
            pedido.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(pedido);
    }

    /** JPEG em retrato com um bloco EXIF de localização, como sai da câmera do celular. */
    private static byte[] foto(int largura, int altura) throws IOException {
        BufferedImage imagem = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = imagem.createGraphics();
        g.setPaint(new java.awt.GradientPaint(0, 0, Color.BLUE, largura, altura, Color.YELLOW));
        g.fillRect(0, 0, largura, altura);
        g.dispose();
        ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
        ImageIO.write(imagem, "jpeg", jpeg);
        byte[] semExif = jpeg.toByteArray();
        byte[] exif = "Exif\0\0MM\0*GPSLatitude=-15.7939".getBytes(StandardCharsets.ISO_8859_1);
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        saida.writeBytes(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE1, 0, (byte) (exif.length + 2)});
        saida.writeBytes(exif);
        saida.write(semExif, 2, semExif.length - 2);
        return saida.toByteArray();
    }
}
