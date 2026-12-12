package br.org.associacaofeirantes.comunicado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** Critérios 1 a 5 da F2-S10: o painel de leitura de um comunicado interno, só para a Diretoria. */
class PainelDeLeituraIT extends ComunicadoBase {

    private static final String PIN = "483915";
    private static final String TEL_BIA = "11911112222";
    private static final String TEL_CARLOS = "11933334444";

    private ResultActions painel(long id) throws Exception {
        return buscar(ADMIN + "/" + id + "/leitura", tokenDiretoria());
    }

    private void ler(long id, String telefone) throws Exception {
        postar(FEIRANTE + "/" + id + "/leitura", tokenFeirante(telefone, PIN), "").andExpect(status().isNoContent());
    }

    @Test
    void contaComoAComunicadoLeituraEListaQuemNaoLeuEmOrdemAlfabetica() throws Exception {
        long carlos = cadastrar("carlos Lima", TEL_CARLOS, PIN);
        long ana = cadastrar("Ana Souza", TEL, PIN);
        cadastrar("Bia Rocha", TEL_BIA, PIN);
        long id = publicar("Reunião", "INTERNO");
        long outro = publicar("Outro aviso", "INTERNO");
        ler(id, TEL_BIA);
        ler(id, TEL_BIA); // repetir não duplica
        ler(outro, TEL); // leitura de outro comunicado não conta

        String json = painel(id).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.comunicadoId").value(id))
                .andExpect(jsonPath("$.titulo").value("Reunião"))
                .andExpect(jsonPath("$.situacao").value("VIGENTE"))
                .andExpect(jsonPath("$.lidos").value(1))
                .andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.naoLeram.length()").value(2))
                .andExpect(jsonPath("$.naoLeram[0].associadoId").value(ana))
                .andExpect(jsonPath("$.naoLeram[0].nome").value("Ana Souza"))
                .andExpect(jsonPath("$.naoLeram[0].telefone").value("+55" + TEL))
                .andExpect(jsonPath("$.naoLeram[1].associadoId").value(carlos))
                .andExpect(jsonPath("$.naoLeram[1].telefone").value("+55" + TEL_CARLOS))
                .andReturn().getResponse().getContentAsString();
        assertThat(leiturasNoBanco(id)).isEqualTo(1);

        // Pronto 1: a contagem é a da tabela; só os campos do contrato (seção 5).
        Map<String, Object> corpo = JsonPath.read(json, "$");
        assertThat(corpo).containsOnlyKeys("comunicadoId", "titulo", "situacao", "lidos", "total", "naoLeram");
        List<Map<String, Object>> itens = JsonPath.read(json, "$.naoLeram");
        assertThat(itens).allSatisfy(i -> assertThat(i).containsOnlyKeys("associadoId", "nome", "telefone"));
        assertThat(((Number) corpo.get("lidos")).longValue()).isEqualTo(leiturasNoBanco(id));

        ler(id, TEL);
        ler(id, TEL_CARLOS);
        painel(id).andExpect(jsonPath("$.lidos").value(3)).andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.naoLeram.length()").value(0));
        assertThat(leiturasNoBanco(id)).isEqualTo(3);
    }

    @Test
    void suspensoEQuemChegouDepoisDaPublicacaoContam() throws Exception {
        long ana = cadastrar("Ana Souza", TEL, PIN);
        long id = publicar("Reunião", "INTERNO");
        mudarStatus(ana, "suspenso").andExpect(status().isOk());
        long bia = cadastrar("Bia Rocha", TEL_BIA, PIN);

        painel(id).andExpect(jsonPath("$.lidos").value(0)).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.naoLeram[0].associadoId").value(ana))
                .andExpect(jsonPath("$.naoLeram[1].associadoId").value(bia));

        ler(id, TEL); // o suspenso também abre (S8)
        painel(id).andExpect(jsonPath("$.lidos").value(1)).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.naoLeram.length()").value(1))
                .andExpect(jsonPath("$.naoLeram[0].associadoId").value(bia));
    }

    @Test
    void vencidoERetiradoAbremComASituacaoPublicoEInexistenteNao() throws Exception {
        cadastrar("Ana Souza", TEL, PIN);
        long retirado = publicar("Retirado", "INTERNO");
        ler(retirado, TEL);
        retirar(retirado).andExpect(status().isNoContent());
        long vencido = publicar("Vence hoje", "INTERNO", hoje());
        long publico = publicar("Para todos", "PUBLICO");
        relogio.avancar(Duration.ofDays(1));

        painel(retirado).andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("RETIRADO"))
                .andExpect(jsonPath("$.lidos").value(1)).andExpect(jsonPath("$.naoLeram.length()").value(0));
        painel(vencido).andExpect(status().isOk()).andExpect(jsonPath("$.situacao").value("VENCIDO"))
                .andExpect(jsonPath("$.lidos").value(0)).andExpect(jsonPath("$.naoLeram.length()").value(1));
        painel(publico).andExpect(status().isConflict())
                .andExpect(jsonPath("$.codigo").value("COMUNICADO_PUBLICO"));
        painel(999999).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.codigo").value("COMUNICADO_NAO_ENCONTRADO"));
    }

    @Test
    void soADiretoriaVeOPainel() throws Exception {
        cadastrar("Ana Souza", TEL, PIN);
        long id = publicar("Reunião", "INTERNO");
        String url = ADMIN + "/" + id + "/leitura";
        buscar(url, tokenFeirante(TEL, PIN)).andExpect(status().isForbidden());
        buscar(url, null).andExpect(status().isUnauthorized());
        // O que o feirante recebe não mudou: só a marca "lido" dele, sem contagem nem lista.
        buscar(FEIRANTE, tokenFeirante(TEL, PIN)).andExpect(jsonPath("$[0].leituras").doesNotExist())
                .andExpect(jsonPath("$[0].naoLeram").doesNotExist());
    }

    @Test
    void comNinguemCadastradoOTotalEZero() throws Exception {
        long id = publicar("Reunião", "INTERNO");
        painel(id).andExpect(jsonPath("$.lidos").value(0)).andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.naoLeram.length()").value(0));
    }
}
