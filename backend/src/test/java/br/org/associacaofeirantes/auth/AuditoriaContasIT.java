package br.org.associacaofeirantes.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

/** F2-S1, critério 14: cada ação grava autor e data, só com ids; nenhuma senha vai para o log. */
@ExtendWith(OutputCaptureExtension.class)
class AuditoriaContasIT extends ContasBase {

    @Test
    void cadaAcaoGravaUmaLinhaSemSenhaEmailOuNome(CapturedOutput saida) throws Exception {
        String tokenA = tokenDiretoria();
        long idA = idDaInicial();
        var r = postar(CONTAS, tokenA, json("nome", "Bruna Lima", "email", "bruna@teste.local"));
        long idB = Long.parseLong(lerCampo(r, "$.id"));
        String gerada = lerCampo(r, "$.senhaGerada");
        colocar("/api/v1/auth/senha", token("bruna@teste.local", gerada),
                json("senhaAtual", gerada, "senhaNova", "senha da bruna 1"));
        definirAtiva(tokenA, idB, false);
        definirAtiva(tokenA, idB, true);
        String redefinida = lerCampo(postar(CONTAS + "/" + idB + "/senha", tokenA, "{}"), "$.senhaGerada");

        List<Map<String, Object>> linhas = jdbc.queryForList(
                "SELECT entidade_id, acao, usuario_id, detalhe::text AS detalhe, criado_em FROM auditoria"
                        + " WHERE entidade = 'usuario' ORDER BY id");
        assertThat(linhas).extracting(l -> l.get("acao")).containsExactly("CONTA_CRIADA", "SENHA_TROCADA",
                "CONTA_DESATIVADA", "CONTA_REATIVADA", "SENHA_REDEFINIDA");
        assertThat(linhas).extracting(l -> ((Number) l.get("usuario_id")).longValue())
                .containsExactly(idA, idB, idA, idA, idA);
        assertThat(linhas).allSatisfy(l -> {
            assertThat(((Number) l.get("entidade_id")).longValue()).isEqualTo(idB);
            assertThat(l.get("criado_em")).isNotNull();
            assertThat(l.get("detalhe")).isEqualTo("{}");
        });
        assertThat(saida.getAll()).doesNotContain(gerada, "senha da bruna 1", redefinida, SENHA_DIRETORIA);
    }
}
