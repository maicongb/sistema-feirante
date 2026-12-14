package br.org.associacaofeirantes.auth.api;

/** Interface pública do módulo auth para quem cria e redefine o acesso do feirante. */
public interface GestaoDeAcessoFeirante {

    /** Cria o usuário FEIRANTE com troca de PIN pendente. {@code pinGerado} só vem quando o sistema gerou. */
    AcessoCriado criarAcesso(String telefoneE164, String pinInicial);

    /** Redefine o PIN, derruba sessões, zera bloqueio e exige troca. Devolve o PIN só se foi gerado. */
    String redefinirPin(long usuarioId, String pinNovo);

    /**
     * O login do feirante é o telefone: quando a Diretoria corrige o telefone, o login acompanha.
     * PIN e sessões continuam valendo. Recusa com TELEFONE_JA_CADASTRADO se outro usuário já usa o número.
     */
    void alterarTelefone(long usuarioId, String telefoneE164);

    /**
     * SEG-04: o feirante saiu ou foi afastado da associação. O login passa a falhar e o token aberto deixa de valer
     * na próxima requisição (a versão do token sobe). Desligar quem já está desligado não muda nada.
     */
    void desligarAcesso(long usuarioId);

    /** SEG-04: volta a entrar com o mesmo PIN, sem bloqueio herdado. Tokens de antes do desligamento não voltam. */
    void religarAcesso(long usuarioId);

    boolean acessoAtivo(long usuarioId);

    record AcessoCriado(long usuarioId, String pinGerado) {
    }
}
