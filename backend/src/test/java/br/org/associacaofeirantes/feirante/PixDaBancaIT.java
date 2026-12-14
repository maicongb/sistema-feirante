package br.org.associacaofeirantes.feirante;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import br.org.associacaofeirantes.IntegracaoBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Pix da banca (docs/pix-da-banca.md): o feirante cadastra, troca e tira a chave Pix com o próprio PIN. PIN errado
 * conta para o bloqueio mesmo com a gravação desfeita; a auditoria guarda as chaves mascaradas.
 */
class PixDaBancaIT extends IntegracaoBase {

    private static final String BANCA = "/api/v1/feirante/banca";
    private static final String PIX = BANCA + "/pix";
    private static final String TEL = "11987654321";
    private static final String PIN = "483915";
    private static final String CPF = "529.982.247-25";
    private static final String ALEATORIA = "123E4567-E89B-12D3-A456-426614174000";

    private String entrar() throws Exception {
        cadastrar("Maria", TEL, PIN);
        return tokenFeirante(TEL, PIN);
    }

    private ResultActions definir(String token, String chave, String titular, String pin) throws Exception {
        return definir(token, chave, titular, "Brasília", pin);
    }

    private ResultActions definir(String token, String chave, String titular, String cidade, String pin)
            throws Exception {
        return colocar(PIX, token, json("chave", chave, "titular", titular, "cidade", cidade, "pin", pin));
    }

    private List<Map<String, Object>> auditoria() {
        return jdbc.queryForList("SELECT acao, detalhe::text AS detalhe FROM auditoria WHERE entidade = 'banca'"
                + " ORDER BY id");
    }

    @Test
    void cadastraTrocaETiraAChaveComOPin() throws Exception {
        String token = entrar();
        buscar(BANCA, token).andExpect(jsonPath("$.pix").doesNotExist())
                .andExpect(jsonPath("$.pixAlteradoEm").doesNotExist());

        definir(token, CPF, "  Maria   da Silva ", PIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix.chave").value("52998224725"))
                .andExpect(jsonPath("$.pix.tipo").value("CPF"))
                .andExpect(jsonPath("$.pix.titular").value("Maria da Silva"))
                .andExpect(jsonPath("$.pix.cidade").value("Brasília"))
                .andExpect(jsonPath("$.pixAlteradoEm").exists())
                .andExpect(jsonPath("$.pin").doesNotExist());
        buscar(BANCA, token).andExpect(jsonPath("$.pix.chave").value("52998224725"));

        definir(token, ALEATORIA, "Maria da Silva", PIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix.chave").value(ALEATORIA.toLowerCase()))
                .andExpect(jsonPath("$.pix.tipo").value("ALEATORIA"));

        postar(PIX + "/remocao", token, json("pin", PIN)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix").doesNotExist())
                .andExpect(jsonPath("$.pixAlteradoEm").exists());

        List<Map<String, Object>> linhas = auditoria();
        assertThat(linhas).extracting(l -> l.get("acao"))
                .containsExactly("PIX_DA_BANCA_DEFINIDO", "PIX_DA_BANCA_DEFINIDO", "PIX_DA_BANCA_REMOVIDO");
        String detalhes = linhas.toString();
        assertThat(detalhes).contains("529******25").contains("123" + "*".repeat(31) + "00")
                .doesNotContain("52998224725").doesNotContain("426614174000").doesNotContain(PIN);
    }

    @Test
    void salvarOMesmoPixNaoMudaNadaNemAuditaDeNovo() throws Exception {
        String token = entrar();
        definir(token, CPF, "Maria", PIN).andExpect(status().isOk());
        String alteradoEm = lerCampo(buscar(BANCA, token), "$.pixAlteradoEm");
        relogio.avancar(java.time.Duration.ofMinutes(5));
        definir(token, "52998224725", "Maria", PIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.pixAlteradoEm").value(alteradoEm));
        assertThat(auditoria()).hasSize(1);
        definir(token, CPF, "Maria", "Ceilândia", PIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix.cidade").value("Ceilândia"));
        assertThat(auditoria()).hasSize(2);
        assertThat(auditoria().get(1).get("detalhe").toString()).contains("\"chaveMudou\": false");
    }

    @Test
    void semPinOuComPinErradoNadaMuda() throws Exception {
        String token = entrar();
        definir(token, CPF, "Maria", "").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.pin").value("Digite seu PIN para confirmar."));
        definir(token, CPF, "Maria", "111222").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.codigo").value("CREDENCIAIS_INVALIDAS"))
                .andExpect(jsonPath("$.detail").value("PIN incorreto."));
        postar(PIX + "/remocao", token, json("pin", "111222")).andExpect(status().isUnauthorized());
        buscar(BANCA, token).andExpect(jsonPath("$.pix").doesNotExist());
        assertThat(auditoria()).isEmpty();
        // As duas falhas ficaram gravadas, apesar de a gravação do Pix ter sido desfeita.
        assertThat(jdbc.queryForObject("SELECT tentativas_falhas FROM usuario WHERE login = '+5511987654321'",
                Integer.class)).isEqualTo(2);
    }

    @Test
    void cincoPinsErradosBloqueiamComoNoLogin() throws Exception {
        String token = entrar();
        for (int i = 0; i < 5; i++) {
            definir(token, CPF, "Maria", "111222").andExpect(status().isUnauthorized());
        }
        definir(token, CPF, "Maria", PIN).andExpect(status().isLocked())
                .andExpect(jsonPath("$.codigo").value("CONTA_BLOQUEADA"));
        // SEG-05: com a conta travada, o login responde como erro comum, sem dizer que travou.
        assertThat(jdbc.queryForObject("SELECT bloqueado_ate IS NOT NULL FROM usuario WHERE login = '+5511987654321'",
                Boolean.class)).isTrue();
        tentarLoginFeirante(TEL, PIN).andExpect(status().isUnauthorized());
        buscar(BANCA, token).andExpect(jsonPath("$.pix").doesNotExist());
    }

    @Test
    void chaveOuTitularInvalidosNaoGastamTentativa() throws Exception {
        String token = entrar();
        definir(token, "(11) 98765-4321", "Maria", "111222").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.chave").exists());
        definir(token, "123.456.789-00", "Maria", "111222").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.chave").exists());
        definir(token, CPF, "", PIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.titular").value("Informe o nome que aparece no app do banco."));
        definir(token, CPF, "Maria @ Banca", PIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.titular").exists());
        definir(token, CPF, "Maria Aparecida dos Santos Silva", PIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.titular").value("Use até 25 letras. Pode abreviar o sobrenome."));
        definir(token, CPF, "Maria", "", PIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.cidade").value("Informe a cidade da sua conta. Ex.: Brasilia."));
        definir(token, CPF, "Maria", "Santo Antônio do Descoberto", PIN).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.cidade").value("Use até 15 letras. Ex.: Brasilia ou Ceilandia."));
        assertThat(jdbc.queryForObject("SELECT tentativas_falhas FROM usuario WHERE login = '+5511987654321'",
                Integer.class)).isZero();
        definir(token, "+55 (11) 98765-4321", "Maria Conceição", PIN).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix.chave").value("+5511987654321"))
                .andExpect(jsonPath("$.pix.tipo").value("TELEFONE"))
                .andExpect(jsonPath("$.pix.titular").value("Maria Conceição"));
    }

    @Test
    void salvarABancaNaoMexeNoPixEDiretoriaNaoEntra() throws Exception {
        String token = entrar();
        definir(token, CPF, "Maria", PIN).andExpect(status().isOk());
        colocar(BANCA, token, json("nome", "Banca da Maria")).andExpect(status().isOk())
                .andExpect(jsonPath("$.pix.chave").value("52998224725"));
        colocar(PIX, tokenDiretoria(), json("chave", CPF, "titular", "Maria", "cidade", "Brasilia", "pin", PIN))
                .andExpect(status().isForbidden());
    }
}
