package br.org.associacaofeirantes.auth.api;

/** Interface pública do módulo auth para quem cria e redefine o acesso do feirante. */
public interface GestaoDeAcessoFeirante {

    /** Cria o usuário FEIRANTE com troca de PIN pendente. {@code pinGerado} só vem quando o sistema gerou. */
    AcessoCriado criarAcesso(String telefoneE164, String pinInicial);

    /** Redefine o PIN, derruba sessões, zera bloqueio e exige troca. Devolve o PIN só se foi gerado. */
    String redefinirPin(long usuarioId, String pinNovo);

    record AcessoCriado(long usuarioId, String pinGerado) {
    }
}
