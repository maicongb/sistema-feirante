package br.org.associacaofeirantes.auth;

import br.org.associacaofeirantes.IntegracaoBase;
import org.springframework.test.web.servlet.ResultActions;

/** Ajudas das contas da Diretoria (F2-S1). */
abstract class ContasBase extends IntegracaoBase {

    protected static final String CONTAS = "/api/v1/admin/contas";

    record ContaNova(long id, String email, String senha) {
    }

    protected ResultActions entrar(String email, String senha) throws Exception {
        return postar("/api/v1/auth/diretoria/login", null, json("email", email, "senha", senha));
    }

    protected String token(String email, String senha) throws Exception {
        return lerCampo(entrar(email, senha), "$.accessToken");
    }

    /** Cria pela conta inicial com senha gerada pelo servidor. */
    protected ContaNova criarConta(String nome, String email) throws Exception {
        ResultActions r = postar(CONTAS, tokenDiretoria(), json("nome", nome, "email", email));
        return new ContaNova(Long.parseLong(lerCampo(r, "$.id")), email, lerCampo(r, "$.senhaGerada"));
    }

    /** Cria e já troca a senha, para a conta ficar pronta para usar /admin. Devolve o token já sem pendência. */
    protected String contaPronta(String nome, String email, String senhaFinal) throws Exception {
        ContaNova c = criarConta(nome, email);
        colocar("/api/v1/auth/senha", token(email, c.senha()),
                json("senhaAtual", c.senha(), "senhaNova", senhaFinal));
        return token(email, senhaFinal);
    }

    protected long idDaInicial() {
        Long id = jdbc.queryForObject("SELECT id FROM usuario WHERE login = ?", Long.class, EMAIL_DIRETORIA);
        return id == null ? 0 : id;
    }

    protected ResultActions definirAtiva(String token, long id, boolean ativa) throws Exception {
        return colocar(CONTAS + "/" + id + "/ativa", token, "{\"ativa\":" + ativa + "}");
    }

    protected long contarAuditoria(String acao, long entidadeId) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM auditoria WHERE entidade = 'usuario' AND acao = ?"
                + " AND entidade_id = ?", Long.class, acao, entidadeId);
        return n == null ? 0 : n;
    }
}
