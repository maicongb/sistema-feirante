package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.cobranca.service.ApagarComprovantes;
import br.org.associacaofeirantes.cobranca.service.RotinasDeCobranca;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

/**
 * F2-S4, critérios 8 e 9 (DF-9, RN-ARQ-06): o comprovante some 90 dias depois da baixa ou do cancelamento; o
 * lançamento e a baixa ficam. O lote dos testes é 2, então cinco comprovantes passam por três lotes. As rotinas ficam
 * ligadas aqui só para provar a partida; a de inadimplência não tem o que fazer nestes cenários.
 */
@TestPropertySource(properties = "feira.rotinas.habilitadas=true")
class ApagarComprovantesIT extends CobrancaBase {

    private static final String TEL = "11987654321";
    private static final Duration PRAZO = Duration.ofDays(90);

    @Autowired
    private ApagarComprovantes rotina;

    @Autowired
    private RotinasDeCobranca rotinas;

    private long maria;

    private long comComprovante(String valor) throws Exception {
        long id = avulsa(maria, valor, hoje().plusDays(3));
        mvc.perform(put("/api/v1/feirante/lancamentos/" + id + "/comprovante")
                .header("Authorization", "Bearer " + tokenFeirante(TEL, "483915"))
                .contentType(MediaType.IMAGE_JPEG).content(ComprovanteIT.print(300, 600)))
                .andExpect(status().isOk());
        return id;
    }

    private boolean temComprovante(long id) {
        return jdbc.queryForObject("SELECT comprovante_arquivo_id IS NOT NULL FROM lancamento WHERE id = ?",
                Boolean.class, id);
    }

    @Test
    void apagaDepoisDoPrazoEmVariosLotesEMantemABaixa() throws Exception {
        maria = associadoComBoxes("Maria Silva", TEL, "12");
        long[] pagos = new long[4];
        for (int i = 0; i < pagos.length; i++) {
            pagos[i] = comComprovante("1" + i);
            baixar(pagos[i], hoje().toString(), "PIX").andExpect(status().isOk());
        }
        long cancelado = comComprovante("50");
        postar(ADMIN + "/lancamentos/" + cancelado + "/cancelamento", tokenDiretoria(), "{}")
                .andExpect(status().isOk());
        long emAberto = comComprovante("60");
        assertThat(contar("arquivo")).isEqualTo(6);

        relogio.avancar(PRAZO.minusMinutes(1));
        assertThat(rotina.executar()).as("antes do prazo nada some").isZero();
        assertThat(contar("arquivo")).isEqualTo(6);

        relogio.avancar(Duration.ofMinutes(2));
        assertThat(rotina.executar()).isEqualTo(5);

        assertThat(contar("arquivo")).as("só o do lançamento em aberto fica").isEqualTo(1);
        assertThat(temComprovante(emAberto)).isTrue();
        for (long id : pagos) {
            assertThat(temComprovante(id)).isFalse();
            var linha = jdbc.queryForMap("SELECT estado, pago_em, forma_pagamento, comprovante_apagar_em"
                    + " FROM lancamento WHERE id = ?", id);
            assertThat(linha.get("estado")).isEqualTo("PAGO");
            assertThat(linha.get("pago_em")).isNotNull();
            assertThat(linha.get("forma_pagamento")).isEqualTo("PIX");
            assertThat(linha.get("comprovante_apagar_em")).isNull();
        }
        assertThat(temComprovante(cancelado)).isFalse();
        buscar(ADMIN + "/lancamentos/" + pagos[0] + "/comprovante", tokenDiretoria())
                .andExpect(status().isNotFound());

        assertThat(rotina.executar()).as("repetir não faz nada").isZero();
        relogio.avancar(Duration.ofDays(400));
        assertThat(rotina.executar()).as("em aberto nunca some").isZero();
        assertThat(temComprovante(emAberto)).isTrue();
    }

    @Test
    void estornoAntesDoPrazoSalvaOComprovante() throws Exception {
        maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = comComprovante("10");
        baixar(id, hoje().toString(), "PIX").andExpect(status().isOk());
        postar(ADMIN + "/lancamentos/" + id + "/estorno", tokenDiretoria(), "{}").andExpect(status().isOk());

        relogio.avancar(PRAZO.plusDays(1));
        assertThat(rotina.executar()).isZero();
        assertThat(temComprovante(id)).isTrue();
    }

    @Test
    void aPartidaApagaOQueVenceuComOSistemaParado() throws Exception {
        maria = associadoComBoxes("Maria Silva", TEL, "12");
        long id = comComprovante("10");
        baixar(id, hoje().toString(), "PIX").andExpect(status().isOk());
        relogio.avancar(PRAZO.plusDays(10));

        rotinas.aoIniciar();

        assertThat(temComprovante(id)).isFalse();
        assertThat(contar("arquivo")).isZero();
    }
}
