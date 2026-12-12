package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * F2-S6 (US-47, DF-10, RN-ARQ-03, 04 e 08): a Diretoria anexa um PDF ao comunicado, e baixa quem pode ler o comunicado
 * agora. Interno não vai para o visitante; retirado ou vencido não vai para ninguém. Sempre como download.
 */
class DocumentoDoComunicadoIT extends ComunicadoBase {

    private static String documento(long id) {
        return ADMIN + "/" + id + "/documento";
    }

    @Test
    void diretoriaAnexaTrocaERemoveEQuemPodeLerBaixa() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String diretoria = tokenDiretoria();
        String feirante = tokenFeirante(TEL, "483915");
        long id = publicar("Ata da assembleia", "INTERNO");
        buscar(ADMIN, diretoria).andExpect(jsonPath("$.content[0].documentoTamanhoBytes").doesNotExist());
        buscar(documento(id), diretoria).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Documento não encontrado."));

        byte[] primeiro = pdf("ata de março", 0);
        enviar(id, diretoria, primeiro).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.titulo").value("Ata da assembleia"))
                .andExpect(jsonPath("$.documentoTamanhoBytes").value(primeiro.length));
        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT finalidade || ' ' || tipo_conteudo FROM arquivo", String.class))
                .isEqualTo("DOCUMENTO_MURAL application/pdf");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM arquivo WHERE miniatura IS NULL", Long.class))
                .isEqualTo(1);
        buscar(ADMIN, diretoria).andExpect(jsonPath("$.content[0].documentoTamanhoBytes").value(primeiro.length));
        buscar(FEIRANTE, feirante).andExpect(jsonPath("$[0].documentoTamanhoBytes").value(primeiro.length));

        // A Diretoria e o feirante baixam o mesmo arquivo, sempre como download.
        assertThat(baixado(buscar(documento(id), diretoria), id)).isEqualTo(primeiro);
        assertThat(baixado(buscar(FEIRANTE + "/" + id + "/documento", feirante), id)).isEqualTo(primeiro);
        // Interno: o visitante não baixa (critério 1), nem vê o documento na lista.
        buscar(PUBLICO + "/" + id + "/documento", null).andExpect(status().isNotFound())
                .andExpect(header().string("Cache-Control", Matchers.containsString("no-store")));
        // Baixar não marca como lido (C-5).
        assertThat(leiturasNoBanco(id)).isZero();

        byte[] segundo = pdf("ata de abril", 3000);
        enviar(id, diretoria, segundo).andExpect(status().isOk())
                .andExpect(jsonPath("$.documentoTamanhoBytes").value(segundo.length));
        assertThat(contar("arquivo")).as("a troca apaga o antigo").isEqualTo(1);
        assertThat(baixado(buscar(FEIRANTE + "/" + id + "/documento", feirante), id)).isEqualTo(segundo);

        apagar(documento(id), diretoria).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.documentoTamanhoBytes").doesNotExist());
        assertThat(contar("arquivo")).isZero();
        buscar(FEIRANTE + "/" + id + "/documento", feirante).andExpect(status().isNotFound());
        apagar(documento(id), diretoria).andExpect(status().isOk());

        // Auditoria (C-7): quem anexou, trocou e tirou, sem nada do arquivo; tirar sem documento não registra.
        List<String> acoes = jdbc.queryForList("SELECT acao FROM auditoria WHERE entidade = 'comunicado'"
                + " AND acao LIKE 'DOCUMENTO_%' ORDER BY id", String.class);
        assertThat(acoes).containsExactly("DOCUMENTO_ANEXADO", "DOCUMENTO_ANEXADO", "DOCUMENTO_REMOVIDO");
        List<String> detalhes = jdbc.queryForList("SELECT detalhe::text FROM auditoria WHERE acao LIKE 'DOCUMENTO_%'"
                + " ORDER BY id", String.class);
        assertThat(detalhes.get(0)).contains("\"troca\": false");
        assertThat(detalhes.get(1)).contains("\"troca\": true");
    }

    @Test
    void publicoVigenteOVisitanteBaixaComCabecalhosDeDownload() throws Exception {
        String diretoria = tokenDiretoria();
        long id = publicar("Regulamento da feira", "PUBLICO");
        byte[] regulamento = pdf("regulamento", 0);
        enviar(id, diretoria, regulamento).andExpect(status().isOk());

        buscar(PUBLICO, null).andExpect(jsonPath("$[0].documentoTamanhoBytes").value(regulamento.length));
        ResultActions resposta = buscar(PUBLICO + "/" + id + "/documento", null).andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Content-Security-Policy", Matchers.containsString("sandbox")))
                .andExpect(header().doesNotExist("ETag"));
        assertThat(baixado(resposta, id)).isEqualTo(regulamento);

        // De público para interno: some da vitrine na hora (RN-ARQ-04).
        colocar(ADMIN + "/" + id, diretoria, corpo("Regulamento da feira", "Texto", "INTERNO", null))
                .andExpect(status().isOk()).andExpect(jsonPath("$.documentoTamanhoBytes").value(regulamento.length));
        buscar(PUBLICO + "/" + id + "/documento", null).andExpect(status().isNotFound());
        buscar(PUBLICO + "/999999/documento", null).andExpect(status().isNotFound());
    }

    @Test
    void retirarApagaODocumentoNaHoraEVencidoNinguemBaixa() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String diretoria = tokenDiretoria();
        String feirante = tokenFeirante(TEL, "483915");
        long retirado = publicar("Aviso público", "PUBLICO");
        long vencido = publicar("Ata antiga", "INTERNO", hoje());
        enviar(retirado, diretoria, pdf("aviso", 0)).andExpect(status().isOk());
        enviar(vencido, diretoria, pdf("ata", 0)).andExpect(status().isOk());
        assertThat(contar("arquivo")).isEqualTo(2);

        // Critério 2: retirar tira o documento na hora, do banco também (C-3).
        retirar(retirado).andExpect(status().isNoContent());
        assertThat(contar("arquivo")).isEqualTo(1);
        buscar(PUBLICO + "/" + retirado + "/documento", null).andExpect(status().isNotFound());
        buscar(FEIRANTE + "/" + retirado + "/documento", feirante).andExpect(status().isNotFound());
        buscar(documento(retirado), diretoria).andExpect(status().isNotFound());
        enviar(retirado, diretoria, pdf("de novo", 0)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("COMUNICADO_RETIRADO"));
        assertThat(contar("arquivo")).isEqualTo(1);

        // Vencido: o arquivo fica, mas ninguém baixa, nem a Diretoria (C-4).
        relogio.avancar(Duration.ofDays(1));
        // Um dia depois as sessões de antes já acabaram: entra de novo.
        diretoria = tokenDiretoria();
        feirante = tokenFeirante(TEL, "483915");
        buscar(FEIRANTE + "/" + vencido + "/documento", feirante).andExpect(status().isNotFound());
        buscar(documento(vencido), diretoria).andExpect(status().isNotFound());
        buscar(ADMIN + "?situacao=VENCIDO", diretoria)
                .andExpect(jsonPath("$.content[0].documentoTamanhoBytes").exists());
        assertThat(contar("arquivo")).isEqualTo(1);
    }

    @Test
    void recusaOQueNaoEPdfEOQuePassaDe5MbSemMexerNoAtual() throws Exception {
        String diretoria = tokenDiretoria();
        long id = publicar("Ata", "INTERNO");
        byte[] atual = pdf("ata", 0);
        enviar(id, diretoria, atual).andExpect(status().isOk());

        enviar(id, diretoria, "não sou um PDF".getBytes(StandardCharsets.UTF_8)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DOCUMENTO_INVALIDO"))
                .andExpect(jsonPath("$.detail").value("Esse arquivo não é um PDF. Escolha um arquivo PDF."));
        // Uma foto com o nome trocado para .pdf continua não sendo PDF (critério 3).
        enviar(id, diretoria, new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 16})
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.codigo").value("DOCUMENTO_INVALIDO"));
        byte[] cortado = Arrays.copyOf(atual, atual.length - 10);
        enviar(id, diretoria, cortado).andExpect(status().isBadRequest());
        enviar(id, diretoria, new byte[0]).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.codigo").value("DOCUMENTO_INVALIDO"));
        enviar(id, diretoria, pdf("grande", 5_242_881 - pdf("grande", 0).length)).andExpect(status().is(413))
                .andExpect(jsonPath("$.codigo").value("DOCUMENTO_GRANDE_DEMAIS"));
        byte[] noLimite = pdf("no limite", 5_242_880 - pdf("no limite", 0).length);
        assertThat(noLimite).hasSize(5_242_880);

        assertThat(contar("arquivo")).isEqualTo(1);
        assertThat(baixado(buscar(documento(id), diretoria), id)).isEqualTo(atual);
        enviar(id, diretoria, noLimite).andExpect(status().isOk())
                .andExpect(jsonPath("$.documentoTamanhoBytes").value(5_242_880));
    }

    @Test
    void soADiretoriaMexeEQuemNaoEntrouNaoBaixaInterno() throws Exception {
        cadastrar("Maria", TEL, "483915");
        String diretoria = tokenDiretoria();
        String feirante = tokenFeirante(TEL, "483915");
        long id = publicar("Ata", "INTERNO");
        enviar(id, diretoria, pdf("ata", 0)).andExpect(status().isOk());

        enviar(id, feirante, pdf("outra", 0)).andExpect(status().isForbidden());
        apagar(documento(id), feirante).andExpect(status().isForbidden());
        buscar(documento(id), feirante).andExpect(status().isForbidden());
        enviar(id, null, pdf("outra", 0)).andExpect(status().isUnauthorized());
        buscar(FEIRANTE + "/" + id + "/documento", null).andExpect(status().isUnauthorized());
        buscar(FEIRANTE + "/" + id + "/documento", diretoria).andExpect(status().isForbidden());

        enviar(999_999, diretoria, pdf("x", 0)).andExpect(status().isNotFound());
        apagar(documento(999_999), diretoria).andExpect(status().isNotFound());
        buscar(FEIRANTE + "/999999/documento", feirante).andExpect(status().isNotFound());
        assertThat(contar("arquivo")).isEqualTo(1);
    }

    private ResultActions enviar(long comunicadoId, String token, byte[] corpo) throws Exception {
        var pedido = put(documento(comunicadoId)).contentType(MediaType.APPLICATION_PDF).content(corpo);
        if (token != null) {
            pedido.header("Authorization", "Bearer " + token);
        }
        return mvc.perform(pedido);
    }

    /** Confere os cabeçalhos de download (DF-10) e devolve o arquivo. */
    private static byte[] baixado(ResultActions resposta, long id) throws Exception {
        return resposta.andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition",
                        "attachment; filename=\"comunicado-" + id + ".pdf\""))
                .andExpect(header().string("Cache-Control", Matchers.containsString("no-store")))
                .andExpect(header().string("Content-Security-Policy", Matchers.containsString("sandbox")))
                .andReturn().getResponse().getContentAsByteArray();
    }

    /** Um PDF pequeno e válido, com {@code enchimento} bytes de conteúdo a mais antes do fim. */
    static byte[] pdf(String texto, int enchimento) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        saida.writeBytes(("%PDF-1.4\n% " + texto + "\n1 0 obj\n<< /Type /Catalog >>\nendobj\n")
                .getBytes(StandardCharsets.ISO_8859_1));
        if (enchimento > 0) {
            byte[] meio = new byte[enchimento];
            Arrays.fill(meio, (byte) ' ');
            saida.writeBytes(meio);
        }
        saida.writeBytes("trailer\n<< /Root 1 0 R >>\n%%EOF\n".getBytes(StandardCharsets.ISO_8859_1));
        return saida.toByteArray();
    }
}
