package br.org.associacaofeirantes.cobranca;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;

/** Apoio das suítes da cobrança: configuração, associados com boxes e datas na hora da feira. */
public abstract class CobrancaBase extends IntegracaoBase {

    protected static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
    protected static final String ADMIN = "/api/v1/admin";

    protected static LocalDate hoje() {
        return LocalDate.now(FUSO);
    }

    protected static String competenciaAtual() {
        return YearMonth.now(FUSO).toString();
    }

    protected void configurar(String valorPadrao, int diaVencimento) throws Exception {
        colocar(ADMIN + "/configuracao", tokenDiretoria(),
                "{\"senhaAtual\":\"senha-de-teste-1234\",\"valorPadraoBox\":" + valorPadrao + ",\"diaVencimento\":" + diaVencimento + "}")
                .andExpect(status().isOk());
    }

    /** Cadastra o associado e vincula um box novo para cada número. Devolve o id do associado. */
    protected long associadoComBoxes(String nome, String telefone, String... numerosDeBox) throws Exception {
        String token = tokenDiretoria();
        long associado = cadastrar(nome, telefone, "483915");
        if (numerosDeBox.length > 0) {
            long setor = criarSetor(token, "Setor " + telefone, 0);
            for (String numero : numerosDeBox) {
                vincular(token, criarBox(token, numero, setor), associado).andExpect(status().isCreated());
            }
        }
        return associado;
    }

    protected long idDoBox(String numero) {
        return jdbc.queryForObject("SELECT id FROM box WHERE numero = ?", Long.class, numero);
    }

    protected void definirValorDoBox(String numero, String valorOuNull) throws Exception {
        colocar(ADMIN + "/boxes/" + idDoBox(numero) + "/valor", tokenDiretoria(),
                "{\"valorIndividual\":" + valorOuNull + "}").andExpect(status().isOk());
    }

    protected org.springframework.test.web.servlet.ResultActions gerar(String competencia) throws Exception {
        return postar(ADMIN + "/mensalidades/geracao", tokenDiretoria(), json("competencia", competencia));
    }

    protected long lancamentoDe(long associadoId) {
        return jdbc.queryForObject("SELECT id FROM lancamento WHERE associado_id = ? ORDER BY id LIMIT 1",
                Long.class, associadoId);
    }

    protected long avulsa(long associadoId, String valor, LocalDate vencimento) throws Exception {
        return Long.parseLong(lerCampo(postar(ADMIN + "/lancamentos", tokenDiretoria(),
                "{\"associadoId\":" + associadoId + ",\"descricao\":\"Taxa de limpeza\",\"valor\":" + valor
                        + ",\"vencimento\":\"" + vencimento + "\"}").andExpect(status().isCreated()), "$.id"));
    }

    protected org.springframework.test.web.servlet.ResultActions baixar(long id, String data, String forma)
            throws Exception {
        return postar(ADMIN + "/lancamentos/" + id + "/baixa", tokenDiretoria(),
                "{\"dataPagamento\":\"" + data + "\",\"forma\":\"" + forma + "\",\"observacao\":\"Recibo 12\"}");
    }
}
