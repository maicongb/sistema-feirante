package br.org.associacaofeirantes.cobranca;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;

import br.org.associacaofeirantes.associacao.api.SituacaoDoAssociado.Efeito;
import br.org.associacaofeirantes.associacao.domain.Associado;
import br.org.associacaofeirantes.associacao.repository.AssociadoRepository;
import br.org.associacaofeirantes.cobranca.service.ReavaliacaoDeInadimplencia;
import br.org.associacaofeirantes.cobranca.service.RotinaDeInadimplencia;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Critérios 5 a 9, 11 e 12 da S7: a rotina diária. */
class RotinaDeInadimplenciaIT extends InadimplenciaBase {

    @Autowired
    private RotinaDeInadimplencia rotina;
    @Autowired
    private AssociadoRepository associados;
    @MockitoSpyBean
    private ReavaliacaoDeInadimplencia reavaliacao;

    @Test
    void marcaInadimplenteGravaDesdeEUmaLinhaDeHistoricoDoSistema() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        lancamentoSemGatilho(maria, hoje().minusDays(2));
        lancamentoSemGatilho(jose, hoje().plusDays(3));

        var resumo = rotina.executar();

        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(desdeDe(maria)).isEqualTo(hoje().minusDays(5));
        assertThat(visivelDe(maria)).isTrue();
        assertThat(historicoDoSistema(maria)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT usuario_id FROM associado_status_hist WHERE associado_id = ?",
                Long.class, maria)).isNull();
        assertThat(statusDe(jose)).isEqualTo("ativo");
        assertThat(historicoDoSistema(jose)).isZero();
        assertThat(resumo.verificados()).isEqualTo(2);
        assertThat(resumo.de(Efeito.FICOU_INADIMPLENTE)).isEqualTo(1);
    }

    @Test
    void rodarDuasVezesNaoMudaNadaNaSegunda() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        rotina.executar();
        int versao = versaoDe(maria);

        var segunda = rotina.executar();

        assertThat(historicoDoSistema(maria)).isEqualTo(1);
        assertThat(versaoDe(maria)).isEqualTo(versao);
        assertThat(segunda.de(Efeito.NENHUM)).isEqualTo(1);
    }

    @Test
    void escondeABancaQuandoAToleranciaEsgotaSoComOTempoSemCriarHistorico() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        rotina.executar();
        assertThat(visivelDe(maria)).isTrue();
        // O último dia visível é o vencimento + 15, ou seja, daqui a 10 dias.
        relogio.avancar(Duration.ofDays(10));
        rotina.executar();
        assertThat(visivelDe(maria)).isTrue();
        relogio.avancar(Duration.ofDays(1));

        var resumo = rotina.executar();

        assertThat(visivelDe(maria)).isFalse();
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(historicoDoSistema(maria)).isEqualTo(1);
        assertThat(resumo.de(Efeito.MUDOU_VISIBILIDADE)).isEqualTo(1);
    }

    @Test
    void viradaDoDiaEmBrasiliaMarcaSoApos00h() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        LocalDate vencimento = LocalDate.of(2031, 3, 10);
        lancamentoSemGatilho(maria, vencimento);
        // 23:59:30 de 10/03 em Brasília (02:59:30 UTC de 11/03): ainda não venceu.
        irPara(Instant.parse("2031-03-11T02:59:30Z"));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("ativo");
        // 00:00:30 de 11/03 em Brasília (03:00:30 UTC): venceu.
        irPara(Instant.parse("2031-03-11T03:00:30Z"));
        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(desdeDe(maria)).isEqualTo(vencimento);
    }

    @Test
    void nuncaAlteraSuspenso() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        mudarStatus(maria, "suspenso").andExpect(status().isOk());
        lancamentoSemGatilho(maria, hoje().minusDays(60));

        rotina.executar();

        assertThat(statusDe(maria)).isEqualTo("suspenso");
        assertThat(visivelDe(maria)).isFalse();
        assertThat(desdeDe(maria)).isNull();
        assertThat(historicoDoSistema(maria)).isZero();
    }

    @Test
    void voltaAAtivoQuandoNaoHaMaisVencido() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long id = lancamentoSemGatilho(maria, hoje().minusDays(5));
        rotina.executar();
        jdbc.update("UPDATE lancamento SET estado = 'CANCELADO' WHERE id = ?", id);

        rotina.executar();

        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(desdeDe(maria)).isNull();
        assertThat(historicoDoSistema(maria)).isEqualTo(2);
    }

    /** Critério 11: a falha de um associado não interrompe os demais, e a execução seguinte conserta. */
    @Test
    void falhaEmUmAssociadoNaoInterrompeOsDemais() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        long jose = cadastrar("José", "11987654322", "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        lancamentoSemGatilho(jose, hoje().minusDays(5));
        doThrow(new IllegalStateException("falha de teste")).when(reavaliacao).reavaliarComEfeito(maria);

        var resumo = rotina.executar();

        assertThat(resumo.falhas()).isEqualTo(1);
        assertThat(statusDe(maria)).isEqualTo("ativo");
        assertThat(statusDe(jose)).isEqualTo("inadimplente");
        org.mockito.Mockito.reset(reavaliacao);

        rotina.executar();
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
    }

    /** Critério 12: a rotina incrementa a versão, então uma edição lida antes e salva depois recebe conflito. */
    @Test
    void rotinaIncrementaAVersaoEUmaEdicaoAntigaNaoSobrescreve() throws Exception {
        long maria = cadastrar("Maria", TEL, "483915");
        lancamentoSemGatilho(maria, hoje().minusDays(5));
        Associado lidoAntes = associados.findById(maria).orElseThrow();
        int versao = versaoDe(maria);

        rotina.executar();

        assertThat(versaoDe(maria)).isEqualTo(versao + 1);
        lidoAntes.editar("Maria Editada", lidoAntes.telefone(), relogio.instant());
        assertThrows(OptimisticLockingFailureException.class, () -> associados.saveAndFlush(lidoAntes));
        assertThat(statusDe(maria)).isEqualTo("inadimplente");
        assertThat(jdbc.queryForObject("SELECT nome FROM associado WHERE id = ?", String.class, maria))
                .isEqualTo("Maria");
    }

    private void irPara(Instant alvo) {
        relogio.zerar();
        relogio.avancar(Duration.between(Instant.now(), alvo));
    }
}
