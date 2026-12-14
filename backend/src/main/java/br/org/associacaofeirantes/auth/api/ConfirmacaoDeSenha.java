package br.org.associacaofeirantes.auth.api;

/**
 * SEG-02: confirma a senha de quem já está logado antes de uma mudança sensível (chave Pix, recebedor, WhatsApp).
 * Senha errada conta para o bloqueio da conta, como na troca de senha, mesmo que a mudança seja desfeita.
 */
public interface ConfirmacaoDeSenha {

    /**
     * Lança erro de validação no {@code campo} quando a senha está vazia ou errada, e 423 quando a conta está
     * bloqueada por erros seguidos. Grava a falha numa transação própria.
     */
    void confirmar(long usuarioId, String senha, String campo);
}
