package br.org.associacaofeirantes.auth.api;

/**
 * Pix da banca: o feirante confirma com o próprio PIN antes de cadastrar, trocar ou tirar a chave Pix, que recebe
 * dinheiro de clientes. Um celular desbloqueado com a sessão aberta não basta para desviar os pagamentos.
 * PIN errado conta para o bloqueio, como no login e na troca de PIN.
 */
public interface ConfirmacaoDoPin {

    /**
     * Confere o PIN do usuário FEIRANTE. Recusa com 401 {@code CREDENCIAIS_INVALIDAS} ("PIN incorreto.") ou com 423
     * {@code CONTA_BLOQUEADA}. A falha é gravada mesmo que quem chamou desfaça a própria transação.
     */
    void confirmar(long usuarioId, String pin);
}
