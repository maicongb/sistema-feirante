package br.org.associacaofeirantes.shared.erro;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

/** SEG-12: nada da mensagem de uma exceção chega ao log; o tipo, a causa e o lugar do erro chegam. */
@ExtendWith(OutputCaptureExtension.class)
class ResumoDeExcecaoTest {

    private static final String TELEFONE = "61987654321";
    private static final String NOME = "Maria Feirante da Silva";

    @Test
    void guardaTiposELugarSemNenhumaMensagem() {
        SQLException banco = new SQLException("Key (telefone)=(" + TELEFONE + ") already exists.", "23505");
        RuntimeException e = new IllegalStateException("falhou para " + NOME, banco);

        String resumo = ResumoDeExcecao.de(e);

        assertThat(resumo).contains("java.lang.IllegalStateException", "java.sql.SQLException", "SQLState 23505",
                "ResumoDeExcecaoTest.guardaTiposELugarSemNenhumaMensagem");
        assertThat(resumo).doesNotContain(TELEFONE, NOME, "already exists", "falhou para");
    }

    @Test
    void cadeiaCircularNaoTravaELimitaAsCausas() {
        RuntimeException a = new RuntimeException("a");
        RuntimeException b = new RuntimeException("b", a);
        a.initCause(b);
        assertThat(ResumoDeExcecao.de(a).split(" <- ")).hasSize(2);

        Throwable longa = new RuntimeException("raiz");
        for (int i = 0; i < 20; i++) {
            longa = new RuntimeException("nível " + i, longa);
        }
        assertThat(ResumoDeExcecao.de(longa).split(" <- ")).hasSize(ResumoDeExcecao.MAX_CAUSAS);
        assertThat(ResumoDeExcecao.de(null)).isEqualTo("(sem exceção)");
    }

    @Test
    void erroInesperadoVaiParaOLogSemDadoPessoalEComReferencia(CapturedOutput saida) {
        TratadorDeErros tratador = new TratadorDeErros();

        ResponseEntity<ProblemDetail> resposta = tratador.inesperado(
                new IllegalArgumentException("telefone " + TELEFONE + " de " + NOME));

        assertThat(resposta.getStatusCode().value()).isEqualTo(500);
        Object referencia = resposta.getBody().getProperties().get("referencia");
        assertThat(referencia).isInstanceOf(String.class);
        assertThat((String) referencia).hasSize(8);
        assertThat(saida.getAll()).contains("referência " + referencia, "java.lang.IllegalArgumentException")
                .doesNotContain(TELEFONE, NOME);
        assertThat(resposta.getBody().getDetail()).doesNotContain(TELEFONE, NOME);
    }

    @Test
    void violacaoDeIntegridadeNaoRepeteOValorNoLog(CapturedOutput saida) {
        TratadorDeErros tratador = new TratadorDeErros();

        tratador.integridade(new DataIntegrityViolationException("duplicate key: telefone=" + TELEFONE,
                new SQLException("Detail: Key (telefone)=(" + TELEFONE + ") already exists.", "23505")));

        assertThat(saida.getAll()).contains("DataIntegrityViolationException", "SQLState 23505")
                .doesNotContain(TELEFONE);
    }
}
